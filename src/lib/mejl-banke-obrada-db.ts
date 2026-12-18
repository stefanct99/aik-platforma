// Mejlovi banke (Korak "Mejlovi banke 2") - DB sloj za STVARAN prijem: povezuje AI čitanje
// (mejl-banke-citanje.ts) sa klijentom/fakturom i upisuje BankEmail/BankEmailAttachment. Poziva se
// ISKLJUČIVO iz prijem-mejla-db.ts (grananje), za SVAKI mejl koji NIJE "vlasnik + bar jedan PDF prilog"
// (taj slučaj i dalje ide kroz resenje-citanje-db.ts, nepromenjeno).
//
// NE pravi Income red i NE šalje ništa banci/klijentu (zadatak) - samo čita i snima mejl za Korak
// "Mejlovi banke 3" (odobravanje/slanje), koji dolazi kasnije.
import { createHash } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";
import { normalizujNazivZaPoredjenje } from "./normalizacija-naziva";
import { izracunajUkupno } from "./invoice-status";
import { parsirajIznosRucnogUnosa } from "./porez-resenje";
import { izvuciMejlAdresu } from "./inbound-mail";
import { procitajMejlBanke, NAJVISE_PDF_PRILOGA_ZA_CITANJE } from "./mejl-banke-citanje";
import { prepoznajTipFajla } from "./file-type";
import { procitajKursIzOdgovora } from "./mejl-banke-citanje-kursa";
import { odrediProcitaneVrednosti } from "./mejl-banke-potvrda-kursa";
import { pokusajAutomatskoSlanje } from "./mejl-banke-auto-slanje-db";
import { izracunajFxProdajuAutomatski, izaberiAdresuZaSlanje } from "./mejl-banke-auto-slanje";
import type { FxMode } from "./mejl-banke-podesavanja";
import type { BankEmailKind, BankEmailStatus } from "./bank-emails";
import { upariOdgovorBanke, RECENICA_PREPOZNAO_ODGOVOR, recenicaUparen } from "./mejl-banke-odgovor-banke";
import {
  pronadjiKandidateZaUparivanje,
  pokusajVezivanjeOdgovora,
  ispraviNaTrebaPomoc,
} from "./mejl-banke-odgovor-banke-db";
import { izvuciPlanObrasca } from "./obrasci/plan-obrasca";
import { mapirajObrazac } from "./obrasci/mapa-obrasca";
import { PrismaSkladisteMapaObrasca } from "./obrasci/skladiste-mapa-db";

// Namerno NE uvozi TeloPrijemaMejla iz prijem-mejla-db.ts (koji uvozi OVU datoteku za obradiMejlBanke) -
// krug uvoza bi inače postojao samo zbog JEDNOG tipa. Pozivalac (prijem-mejla-db.ts) već seče priloge na
// NAJVISE_PRILOGA_PO_MEJLU PRE poziva ove funkcije. Oblik je OVDE ponovljen (ne uvezen) iz istog razloga -
// strukturno je identičan PrilogMejla. Korak 8b: attachments nosi i contentBase64 (ranije SAMO fileName) -
// bajtovi PRAVIH (byte-sniffed) PDF priloga se prosleđuju AI čitanju u memoriji, NIKAD se ne čuvaju u bazi
// (zadatak tačka 1 - BankEmailAttachment ima samo naziv/veličinu, provereno, nema drugog skladišta).
// mimeType/contentBase64 su OPCIONI (ne samo zbog PrilogMejla - zadatak ne traži da SVAKI pozivalac/test
// mora da nosi bajtove) - izostavljena/prazna vrednost se u izvuciPdfBajtove ispod jednostavno preskače,
// isto ponašanje kao pre Koraka 8b (čita se samo telo mejla).
export type UlazniMejlBanke = {
  from: string;
  subject: string;
  text?: string;
  messageId?: string;
  // Korak 9i-1: Reply-To SMTP zaglavlje, ako ga stvaran servis za prijem mejlova prosledi (opciono, isti
  // princip kao text/messageId - servis koji stvarno prima mejlove još ne postoji, ovo je polje na koje
  // će se on KASNIJE povezati). Koristi se kao DRUGI izvor adrese za slanje (posle role-specifične adrese
  // iz tela/PDF-a, pre nego što se odustane - videti izaberiAdresuZaSlanje u mejl-banke-auto-slanje.ts).
  replyToZaglavlje?: string;
  attachments: { fileName: string; mimeType?: string; contentBase64?: string }[];
};

// Korak 8b: izdvaja bajtove do NAJVISE_PDF_PRILOGA_ZA_CITANJE STVARNIH PDF priloga (byte-sniffing preko
// prepoznajTipFajla - isti princip kao oznaciPrilogeZaObradu u prijem-mejla-db.ts, nezavisno od toga šta
// mejl KLIJENT tvrdi da je mimeType). Prilog koji se ne prepozna kao PDF (ili nema sadržaj) se preskače -
// ide dalje samo kroz imenaPriloga/attachmentNames kao i do sada, ne i kroz AI čitanje.
// Ispravka posle prvog stvarnog testa 8b: bankin PDF datum ume da VEĆ ima tačku na kraju (format
// "07.12.2026." - svaki broj u datumu, uključujući godinu, praćen tačkom) - bez ovoga bi se dobila
// dvostruka tačka na kraju rečenice ("07.12.2026.."). Skida SVE tačke sa kraja pa dodaje TAČNO jednu.
// Korak 9i-1: SAMO za prikaz (dodatni_dokument/odgovor_na_prodaju - mejlovi koji NISU priliv i nemaju
// ulogu devizni/dinarski/prodaja) - uzima PRVU navedenu adresu bilo koje uloge, bez bezbednosne provere
// domena (ova dva kind-a ne idu kroz izaberiAdresuZaSlanje ni pre, ni posle ove izmene - ponašanje
// NEPROMENJENO, samo polje preimenovano iz tri na jedno zbog proširenja šeme čitanja).
function bilaKojaAdresaIzTeksta(r: { adresaZaDevizniPriliv: string | null; adresaZaDinarskiPriliv: string | null; adresaZaProdajuDeviza: string | null }): string | null {
  return r.adresaZaDevizniPriliv?.trim() || r.adresaZaDinarskiPriliv?.trim() || r.adresaZaProdajuDeviza?.trim() || null;
}

function recenicaDatumValute(sirovoDatumValute: string): string {
  const bezTacke = sirovoDatumValute.replace(/\.+$/, "");
  return `Datum valute: ${bezTacke}.`;
}

function izvuciPdfBajtove(attachments: UlazniMejlBanke["attachments"]): Buffer[] {
  const bajtoviPoPrilogu: Buffer[] = [];
  for (const prilog of attachments) {
    if (bajtoviPoPrilogu.length >= NAJVISE_PDF_PRILOGA_ZA_CITANJE) break;
    if (!prilog.contentBase64) continue;
    const bajtovi = Buffer.from(prilog.contentBase64, "base64");
    const prepoznat = prepoznajTipFajla(bajtovi);
    if (prepoznat.ok && prepoznat.tip === "pdf") {
      bajtoviPoPrilogu.push(bajtovi);
    }
  }
  return bajtoviPoPrilogu;
}

// Korak "Mejlovi banke 8h" - preduslov za popunjavanje PRAVOG obrasca banke (src/lib/obrasci/): dok ovo
// nije postojalo, sirovi bajtovi priloga su se koristili SAMO u memoriji za AI čitanje (iznad) i nikad se
// nisu čuvali (zadatak tačka 1 ranijeg koraka). Ovde se, PO PRILOGU (ne ograničeno na
// NAJVISE_PDF_PRILOGA_ZA_CITANJE - to ograničenje je o trošku AI poziva, ne o čuvanju), zadržava Buffer SAMO
// za priloge koji se byte-sniffing-om prepoznaju kao pravi PDF (null za sve ostalo) - isti princip
// prepoznavanja kao gore. Čuva se u BankEmailAttachment.bajtovi (bank-emails-prilog-db.ts), privatno uz
// mejl, brisano kaskadno zajedno sa njim.
function izvuciPdfBajtovePoPrilogu(attachments: UlazniMejlBanke["attachments"]): (Buffer | null)[] {
  return attachments.map((prilog) => {
    if (!prilog.contentBase64) return null;
    const bajtovi = Buffer.from(prilog.contentBase64, "base64");
    const prepoznat = prepoznajTipFajla(bajtovi);
    return prepoznat.ok && prepoznat.tip === "pdf" ? bajtovi : null;
  });
}

export type IshodMejlaBanke =
  | { ishod: "sacuvano"; bankEmailId: string; status: BankEmailStatus }
  | { ishod: "duplikat"; bankEmailId: string }
  | { ishod: "previse_mejlova" };

// Korak "Mejlovi banke 2", ispravka (korisnikov zahtev): ograničenje broja mejlova banke PO FIRMI na sat
// vremena - zaštita od "bombardovanja" (previše mejlova odjednom bi trošilo AI pozive bez kontrole).
// NEMA nove tabele/brojača (zadatak) - broji se direktno iz BankEmail.createdAt, KLIZEĆI prozor
// (poslednjih 60 minuta od "sada"), ne kalendarski sat - za razliku od dnevnog limita čitanja rešenja
// (resenje-citanje-db.ts, koji namerno koristi POČETAK kalendarskog dana) klizeći prozor je ovde tačniji
// za "na sat" zaštitu od naleta, jer sprečava da se iskoristi puni dupli limit odmah oko granice sata.
export const NAJVISE_MEJLOVA_BANKE_NA_SAT = 20;

async function brojMejlovaBankeUPoslednjemSatu(businessId: string): Promise<number> {
  const satUnazad = new Date(Date.now() - 60 * 60 * 1000);
  return prisma.bankEmail.count({ where: { businessId, createdAt: { gte: satUnazad } } });
}

function normalizujMejl(adresa: string): string {
  return adresa.trim().toLowerCase();
}

// "Ime <adresa@primer.rs>" -> "Ime" (bez navodnika ako ih ima). Gola adresa (bez "<...>") -> null (nema
// posebnog prikaznog imena, isti slučaj kao mejlovi koji stižu bez "display name").
function izvuciImeIzOd(poljeOd: string): string | null {
  const poklapanje = poljeOd.match(/^(.*)<[^>]+>\s*$/);
  if (!poklapanje) return null;
  const ime = poklapanje[1].trim().replace(/^"(.*)"$/, "$1").trim();
  return ime || null;
}

// normalizujNazivZaPoredjenje je premešten u normalizacija-naziva.ts (Korak 8e - ta čista funkcija je
// sada potrebna i iz klijentskog koda, videti komentar tamo); ovde se i dalje izvozi pod istim imenom.
export { normalizujNazivZaPoredjenje };

// Heš pošiljaoca+naslova+TELA (ne vremena, odstupanje od zadatka - videti izveštaj: "vreme" u ugovoru ne
// postoji danas, server bi morao da koristi "sada" u trenutku obrade, što bi webhook PONOVNI POKUŠAJ
// (isti mejl, drugi trenutak prijema) tretiralo kao DRUGI mejl - heš TELA je stabilan kroz ponovne
// pokušaje iste isporuke, dok dva STVARNO različita mejla banke o prilivu gotovo uvek imaju različit
// tekst tela). Message-ID (kad zahtev ga nosi) je i dalje PRVI izbor, isto kao u zadatku.
function dedupeKeyOd(telo: { from: string; subject: string; text?: string; messageId?: string }): string {
  if (telo.messageId && telo.messageId.trim()) {
    return `mid:${telo.messageId.trim()}`;
  }
  const osnova = `${normalizujMejl(izvuciMejlAdresu(telo.from))}|${telo.subject.trim().toLowerCase()}|${(telo.text ?? "").trim()}`;
  return `hash:${createHash("sha256").update(osnova).digest("hex")}`;
}

function sanitizujStaSamUradio(stavke: string[]): string[] {
  return stavke
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5);
}

async function pronadjiKlijenta(
  businessId: string,
  posiljaocPriliva: string | null,
): Promise<{ id: string; name: string } | null> {
  if (!posiljaocPriliva || !posiljaocPriliva.trim()) return null;
  const trazeni = normalizujNazivZaPoredjenje(posiljaocPriliva);
  const klijenti = await prisma.client.findMany({ where: { businessId }, select: { id: true, name: true } });
  const poklapanja = klijenti.filter((k) => normalizujNazivZaPoredjenje(k.name) === trazeni);
  // Nijedan ILI VIŠE OD JEDNOG poklapanja - ne biramo (zadatak: "bez izmišljanja kad je dvosmisleno").
  return poklapanja.length === 1 ? poklapanja[0] : null;
}

// "Čeka uplatu" = status "poslata" (src/lib/invoice-status.ts). Ukupan iznos fakture NIJE kolona u bazi -
// računa se preko IZRAČUNAJ istom funkcijom kao i svuda u projektu (izracunajUkupno), nikad se ne
// duplira ta logika. Veza sa fakturom je OPCIONA (zadatak) - nepronađena/dvosmislena faktura NE menja
// status mejla (klijent je već jasno pronađen, to je ono što odlučuje status).
async function pronadjiFakturu(
  businessId: string,
  clientId: string,
  amountPara: number,
  valuta: string,
): Promise<{ id: string; number: string } | null> {
  const fakture = await prisma.invoice.findMany({
    where: { businessId, clientId, status: "poslata" },
    select: { id: true, number: true, currency: true, items: { select: { qty: true, price: true } } },
  });
  const poklapanja = fakture.filter(
    (f) => f.currency.trim().toUpperCase() === valuta && izracunajUkupno(f.items) === amountPara,
  );
  return poklapanja.length === 1 ? { id: poklapanja[0].id, number: poklapanja[0].number } : null;
}

type PodaciZaCuvanje = {
  senderName: string;
  senderEmail: string;
  posiljaocNaziv: string | null;
  subject: string;
  body: string;
  kind: BankEmailKind;
  amount: number | null;
  currency: string | null;
  clientId: string | null;
  invoiceId: string | null;
  status: BankEmailStatus;
  replyTo: string;
  staSamUradio: string[];
  attachmentNames: string[];
  // Korak 8h - poravnato PO INDEKSU sa attachmentNames (null gde prilog nije pravi PDF) - videti
  // izvuciPdfBajtovePoPrilogu.
  bajtoviPoPrilogu?: (Buffer | null)[];
  dedupeKey: string;
  fxProdatoAmount: number | null;
  // Korak 8b, zadatak tačka 4: forenzička napomena BEZ ličnih podataka, upisana u istoriju SAMO kad su
  // telo mejla i PDF naveli različit iznos/valutu (r.neslaganjeIznosValuta). null u svakom drugom slučaju.
  napomenaForenzike?: string | null;
};

async function sacuvajMejlBanke(businessId: string, p: PodaciZaCuvanje): Promise<{ id: string; receivedAt: Date }> {
  const istorija = [{ label: "Mejl stigao", at: new Date().toISOString() }];
  if (p.napomenaForenzike) {
    istorija.push({ label: p.napomenaForenzike, at: new Date().toISOString() });
  }
  return prisma.bankEmail.create({
    data: {
      businessId,
      senderName: p.senderName,
      senderEmail: p.senderEmail,
      posiljaocNaziv: p.posiljaocNaziv,
      subject: p.subject,
      body: p.body,
      receivedAt: new Date(),
      kind: p.kind,
      amount: p.amount,
      currency: p.currency,
      clientId: p.clientId,
      invoiceId: p.invoiceId,
      status: p.status,
      replyTo: p.replyTo,
      staSamUradio: p.staSamUradio,
      istorija,
      dedupeKey: p.dedupeKey,
      fxProdatoAmount: p.fxProdatoAmount,
      attachments: p.attachmentNames.length
        ? {
            // new Uint8Array(...) (ne direktno Buffer) - isti razlog kao sacuvajPotpisFirme u potpis-db.ts:
            // Prisma 7 traži Uint8Array<ArrayBuffer>, Buffer je tipiziran kao Uint8Array<ArrayBufferLike>.
            create: p.attachmentNames.map((naziv, i) => {
              const bajtovi = p.bajtoviPoPrilogu?.[i] ?? null;
              return { naziv, bajtovi: bajtovi ? new Uint8Array(bajtovi) : null };
            }),
          }
        : undefined,
    },
    select: { id: true, receivedAt: true },
  });
}

// Obrađuje JEDAN primljen mejl koji NIJE "vlasnik + PDF rešenje" (prijem-mejla-db.ts odlučuje granu).
// NIKAD ne baca - AI pad/neispravan izlaz se čuva kao treba_pomoc (zadatak tačka 4: mejl se NIKAD tiho ne
// gubi), isto kao i svaki drugi ishod čitanja.
export async function obradiMejlBanke(
  // fxMode/fxSellPercent OPCIONI (Korak 7a) - podrazumevaju "proknjizi"/null kad pozivalac ne prosledi
  // (postojeći testovi i svaki budući poziv koji ne zanima prodaja deviza) - isto ponašanje kao DANAS
  // (fxProdatoAmount ostaje null). Stvaran poziv (prijem-mejla-db.ts) prosleđuje CEO Business red
  // (getBusinessByInboundAddress), gde ova polja već postoje - bez dodatnog upita ovde.
  // confirmedBankDomains OPCIONO (Korak 9i-1) - podrazumeva [] kad pozivalac ne prosledi (postojeći
  // testovi koji ne zanima potvrđen domen banke). Stvaran poziv i dalje prosleđuje CEO Business red, gde
  // ova kolona već postoji.
  biznis: { id: string; fxMode?: string; fxSellPercent?: number | null; confirmedBankDomains?: string[] },
  telo: UlazniMejlBanke,
): Promise<IshodMejlaBanke> {
  const posiljaocAdresa = normalizujMejl(izvuciMejlAdresu(telo.from));
  const posiljaocIme = izvuciImeIzOd(telo.from);
  // Broj priloga je VEĆ ograničen na NAJVISE_PRILOGA_PO_MEJLU od pozivaoca (prijem-mejla-db.ts, pre poziva
  // ove funkcije). SAMO imena idu u BankEmailAttachment (zadatak tačka 1 - sadržaj priloga se NE čuva u
  // bazi). Korak 8b: bajtovi STVARNIH PDF priloga (do NAJVISE_PDF_PRILOGA_ZA_CITANJE) idu AI čitanju u
  // memoriji, odvojeno od imenaPriloga ispod.
  const imenaPriloga = telo.attachments.map((p) => p.fileName);
  const pdfBajtovi = izvuciPdfBajtove(telo.attachments);
  const bajtoviPoPrilogu = izvuciPdfBajtovePoPrilogu(telo.attachments);

  // Zaštita (zadatak tačka 4): sprečavanje dupliranja istog mejla - provera PRE AI poziva (nema smisla
  // trošiti AI poziv na mejl koji se već jednom sačuvao, npr. webhook ponovni pokušaj isporuke).
  const dedupeKey = dedupeKeyOd(telo);
  const postojeci = await prisma.bankEmail.findFirst({ where: { businessId: biznis.id, dedupeKey } });
  if (postojeci) {
    return { ishod: "duplikat", bankEmailId: postojeci.id };
  }

  // Zaštita (korisnikov zahtev): najviše NAJVISE_MEJLOVA_BANKE_NA_SAT mejlova banke po firmi u poslednjem
  // satu - PRE AI poziva i PRE čuvanja (mejl se u tom slučaju ni ne snima, prijem-mejla-db.ts vraća
  // ok:false razlog "previse_mejlova"). Proverava se POSLE dedup provere iznad - ponovljena isporuka
  // (webhook retry) istog mejla i dalje treba da vrati "duplikat" (već prihvaćen ranije), ne da je
  // odbijena limitom.
  if ((await brojMejlovaBankeUPoslednjemSatu(biznis.id)) >= NAJVISE_MEJLOVA_BANKE_NA_SAT) {
    return { ishod: "previse_mejlova" };
  }

  const citanje = await procitajMejlBanke({
    subject: telo.subject,
    from: telo.from,
    body: telo.text ?? "",
    attachmentFileNames: imenaPriloga,
    pdfPrilozi: pdfBajtovi,
  });

  // AI poziv nije uspeo ILI je vratio neispravan oblik (zadatak tačka 4): mejl se I TADA snima, status
  // treba_pomoc, jasna poruka - NIKAD se ne gubi tiho.
  if (!citanje.ok) {
    const mejl = await sacuvajMejlBanke(biznis.id, {
      senderName: posiljaocIme ?? "Nepoznat pošiljalac",
      senderEmail: posiljaocAdresa,
      posiljaocNaziv: null,
      subject: telo.subject,
      body: telo.text ?? "",
      kind: "priliv",
      amount: null,
      currency: null,
      clientId: null,
      invoiceId: null,
      status: "treba_pomoc",
      replyTo: posiljaocAdresa,
      staSamUradio: ["Nisam uspeo da pročitam mejl."],
      attachmentNames: imenaPriloga,
      bajtoviPoPrilogu,
      dedupeKey,
      fxProdatoAmount: null,
    });
    return { ishod: "sacuvano", bankEmailId: mejl.id, status: "treba_pomoc" };
  }

  const r = citanje.rezultat;
  const senderName = r.banka ?? posiljaocIme ?? "Nepoznata banka";

  // Korak 8b, zadatak tačka 5 (idempotentnost preko oznake transakcije): DRUGA provera duplikata, POSLE
  // AI čitanja - kad je PDF naveo pouzdanu oznaku transakcije (REF/kod tipa FT...), ona je POUZDANIJI
  // ključ nego heš pošiljalac+naslov+telo iznad (dva mejla banke o ISTOJ transakciji mogu imati blago
  // različito telo, npr. ako banka doda red teksta - oznaka transakcije se ne menja). NE ZAMENJUJE proveru
  // iznad (ta i dalje hvata identičnu webhook ponovnu isporuku BEZ trošenja AI poziva) - nadograđuje je
  // (zadatak: "uz postojeći mehanizam"). Kad je oznaka pročitana, ONA (ne heš) postaje dedupeKey ovog reda
  // - sledeća isporuka ISTOG priliva (čak i ako se telo blago razlikuje) će AI ponovo pročitati istu oznaku
  // i ovde biti prepoznata kao duplikat, nikad se ne gubi ni jedan AI poziv u NOVI red.
  let dedupeKeyZaCuvanje = dedupeKey;
  if (r.oznakaTransakcije && r.oznakaTransakcije.trim()) {
    const kljucOznake = `oznaka:${createHash("sha256").update(r.oznakaTransakcije.trim().toLowerCase()).digest("hex")}`;
    const postojeciPoOznaci = await prisma.bankEmail.findFirst({
      where: { businessId: biznis.id, dedupeKey: kljucOznake },
    });
    if (postojeciPoOznaci) {
      return { ishod: "duplikat", bankEmailId: postojeciPoOznaci.id };
    }
    dedupeKeyZaCuvanje = kljucOznake;
  }

  // Tip "dodatni_dokument" je UVEK treba_pomoc (zadatak tačka 3) - nema pokušaja povezivanja sa klijentom/
  // fakturom (banka traži dokument, ne prijavljuje priliv - veza sa klijentom tu nema smisla u ovom koraku).
  if (r.tip === "dodatni_dokument") {
    const mejl = await sacuvajMejlBanke(biznis.id, {
      senderName,
      senderEmail: posiljaocAdresa,
      posiljaocNaziv: null,
      subject: telo.subject,
      body: telo.text ?? "",
      kind: "zahtev_dodatni_dokument",
      amount: null,
      currency: null,
      clientId: null,
      invoiceId: null,
      status: "treba_pomoc",
      replyTo: bilaKojaAdresaIzTeksta(r) || posiljaocAdresa,
      staSamUradio: sanitizujStaSamUradio(r.staSamUradio),
      attachmentNames: imenaPriloga,
      bajtoviPoPrilogu,
      dedupeKey: dedupeKeyZaCuvanje,
      fxProdatoAmount: null,
    });
    return { ishod: "sacuvano", bankEmailId: mejl.id, status: "treba_pomoc" };
  }

  // Korak 7b: odgovor banke na RANIJE poslat nalog za prodaju deviza - uparivanje je DETERMINISTIČKO
  // (upariOdgovorBanke, bez AI odluke), AI je samo klasifikovao TIP. REPLY mejl se čuva u SVAKOM slučaju
  // (nikad se tiho ne gubi): "ignorisano" (postojeći status, bez novog - zadatak) kad je upareno,
  // "treba_pomoc" kad nije (ide na postojeći ekran "Nepoznat tip" sa prilagođenim upozorenjem,
  // bank-emails.ts/odrediPrikazDetalja).
  if (r.tip === "odgovor_na_prodaju") {
    const kandidati = await pronadjiKandidateZaUparivanje(biznis.id);
    const uparivanje = upariOdgovorBanke(kandidati, posiljaocAdresa);
    const statusOdgovora: BankEmailStatus = uparivanje.ishod === "upareno" ? "ignorisano" : "treba_pomoc";

    // Korak 7c: AI (ODVOJEN od klasifikacije) čita kurs/dinare iz TELA odgovora - SAMO kad je odgovor
    // upareno (treba nam fxProdatoAmount UPAREEOG naloga za proveru doslednosti). Ako AI poziv padne ili
    // vrati nevaljan/nedosledan rezultat, tretira se ISTO kao "nije pročitano" (zadatak tačka 2) - mejl se
    // ne gubi, ishod uparivanja se ne menja, samo ostaju null vrednosti (stanje Mb15).
    let procitano: { kurs: number | null; dinari: number | null } = { kurs: null, dinari: null };
    if (uparivanje.ishod === "upareno") {
      const nalog = kandidati.find((k) => k.id === uparivanje.nalogId);
      const citanjeKursa = await procitajKursIzOdgovora({
        subject: telo.subject,
        from: posiljaocAdresa,
        body: telo.text ?? "",
      });
      if (citanjeKursa.ok && nalog?.fxProdatoAmount != null) {
        procitano = odrediProcitaneVrednosti({
          kursTekst: citanjeKursa.rezultat.kursTekst,
          dinariTekst: citanjeKursa.rezultat.dinariTekst,
          fxProdatoAmount: nalog.fxProdatoAmount,
        });
      }
    }

    const staSamUradioOdgovora = [
      ...sanitizujStaSamUradio(r.staSamUradio),
      RECENICA_PREPOZNAO_ODGOVOR,
      uparivanje.ishod === "upareno" ? recenicaUparen() : uparivanje.razlog,
    ];

    const mejlOdgovora = await sacuvajMejlBanke(biznis.id, {
      senderName,
      senderEmail: posiljaocAdresa,
      posiljaocNaziv: null,
      subject: telo.subject,
      body: telo.text ?? "",
      kind: "odgovor_na_prodaju",
      amount: null,
      currency: null,
      clientId: null,
      invoiceId: null,
      status: statusOdgovora,
      replyTo: bilaKojaAdresaIzTeksta(r) || posiljaocAdresa,
      staSamUradio: staSamUradioOdgovora,
      attachmentNames: imenaPriloga,
      bajtoviPoPrilogu,
      dedupeKey: dedupeKeyZaCuvanje,
      fxProdatoAmount: null,
    });

    let konacniStatusOdgovora = statusOdgovora;
    if (uparivanje.ishod === "upareno") {
      const vezano = await pokusajVezivanjeOdgovora(uparivanje.nalogId, mejlOdgovora.id, new Date(), procitano);
      if (!vezano) {
        // Trka izgubljena (nalog promenjen između uparivanja i upisa, npr. kurs već stigao u
        // međuvremenu) - mejl odgovora SE NE GUBI, samo se ispravlja na treba_pomoc.
        const ispravljenaStaSamUradio = [
          ...sanitizujStaSamUradio(r.staSamUradio),
          RECENICA_PREPOZNAO_ODGOVOR,
          "Nalog je u međuvremenu promenjen (npr. kurs već upisan) - odgovor nije povezan.",
        ];
        await ispraviNaTrebaPomoc(mejlOdgovora.id, ispravljenaStaSamUradio);
        konacniStatusOdgovora = "treba_pomoc";
      }
    }
    return { ishod: "sacuvano", bankEmailId: mejlOdgovora.id, status: konacniStatusOdgovora };
  }

  // r.tip === "priliv" | "nepoznato" - oba mapiraju na kind "priliv" (šema nema treći kind za
  // "nepoznato" - najbliža bezbedna vrednost, polja amount/currency/posiljaocNaziv ostaju null umesto da
  // se izmisli vrednost; postojeća UI "Priliv null" ivica za ovaj slučaj je navedena u izveštaju,
  // nepromenjena - zadatak ne dozvoljava izmenu izgleda).
  const amountPara = r.iznosTekst ? parsirajIznosZaPrilivUPara(r.iznosTekst) : null;
  const valuta = r.valuta?.trim().toUpperCase() || null;

  const dodatneStavke: string[] = [];
  let klijent: { id: string; name: string } | null = null;
  let faktura: { id: string; number: string } | null = null;

  if (r.tip === "priliv") {
    klijent = await pronadjiKlijenta(biznis.id, r.posiljaocPriliva);
    if (klijent) {
      dodatneStavke.push(`Pronašao sam klijenta "${klijent.name}".`);
      if (amountPara !== null && valuta) {
        faktura = await pronadjiFakturu(biznis.id, klijent.id, amountPara, valuta);
        if (faktura) dodatneStavke.push(`Povezao sam uplatu sa fakturom ${faktura.number}.`);
      }
    } else {
      dodatneStavke.push("Nisam sigurno pronašao klijenta za ovaj priliv.");
    }
    // Korak 8b, zadatak tačka 5: PROLAZNI podaci iz PDF-a (datum valute/oznaka transakcije/broj deviznog
    // računa) NEMAJU sopstvenu kolonu ni pogodno JSON polje (provereno - istorija ima fiksan {label,at}
    // oblik) - zadatak dozvoljava "ako nema, ne čuvaj ih, proslediti dalje samo kad su potrebni": surovaju
    // se OVDE, u već postojeći staSamUradio (isti mehanizam kojim se svaka druga pročitana činjenica u
    // ovoj datoteci prikazuje čoveku), bez nove trajne kolone/migracije.
    if (r.datumValute?.trim()) dodatneStavke.push(recenicaDatumValute(r.datumValute.trim()));
    if (r.oznakaTransakcije?.trim()) dodatneStavke.push(`Oznaka transakcije: ${r.oznakaTransakcije.trim()}.`);
    // Korak 8b, ispravka posle prvog stvarnog testa: REF broj je ODVOJEN od oznakaTransakcije (ne ulazi u
    // dedupe - vidi kljucOznake iznad, koji koristi ISKLJUČIVO r.oznakaTransakcije) - prikazuje se u
    // SOPSTVENOM redu ako postoji, nikad spojen sa oznakom.
    if (r.brojReferentni?.trim()) dodatneStavke.push(`REF: ${r.brojReferentni.trim()}.`);
    if (r.brojDeviznogRacuna?.trim()) dodatneStavke.push(`Broj deviznog računa: ${r.brojDeviznogRacuna.trim()}.`);
  } else {
    dodatneStavke.push("Nisam sigurno prepoznao o čemu je mejl.");
  }

  // Korak 9i-1 (ZAMENJUJE Korak 8g): adresa primaoca obrasca se ČITA iz teksta mejla/PDF-a (uloga tačno
  // onog dokumenta koji se šalje - devizni/dinarski priliv, sa Zahtevom za prodaju deviza kao DODATNIM
  // kandidatom za devizni jer se šalju ZAJEDNO u istom mejlu) ili iz Reply-To zaglavlja - NIKAD pogađana
  // lepljenjem izmišljenog lokalnog dela na domen (videti izveštaj Koraka 9i-1). adresaZaKonsultacije
  // NIKAD nije kandidat ovde - konsultaciona adresa se ne koristi za slanje dokumenata.
  const adresaIzTekstaZaUlogu =
    valuta === "RSD"
      ? r.adresaZaDinarskiPriliv?.trim() || null
      : r.adresaZaDevizniPriliv?.trim() || r.adresaZaProdajuDeviza?.trim() || null;
  const izabranaAdresa =
    r.tip === "priliv"
      ? izaberiAdresuZaSlanje({
          adresaIzTeksta: adresaIzTekstaZaUlogu,
          replyToZaglavlje: telo.replyToZaglavlje?.trim() || null,
          senderEmail: posiljaocAdresa,
          confirmedBankDomains: biznis.confirmedBankDomains ?? [],
        })
      : { ok: false as const };
  if (r.tip === "priliv" && !izabranaAdresa.ok) {
    dodatneStavke.push("Nisam mogao pouzdano da odredim adresu banke za slanje obrasca.");
  }
  // Prikaz za "Treba pomoć" (kad adresa nije pouzdano odabrana) - NEPOTVRĐEN predlog, NIKAD izvor za
  // automatsko slanje niti za status ceka_odobrenje (koji zavisi ISKLJUČIVO od izabranaAdresa.ok iznad).
  const nepotvrdjenPredlog = adresaIzTekstaZaUlogu || telo.replyToZaglavlje?.trim() || posiljaocAdresa;

  // Korak 8h NASTAVAK 3 (zadatak tačka 1, ispravka): priliv MORA imati STVARAN, PREPOZNAT obrazac banke
  // (otisak poznat ILI AI/FAKE uspešno mapira) pre nego što uđe u "ceka_odobrenje" - BEZ IZUZETKA. Ranije
  // je provera bila preskočena kad nijedan prepoznatljiv PDF nije priložen (bajtoviPoPrilogu svi null) -
  // to je dozvoljavalo prilivima BEZ ikakvog priloga banke da uđu u ceka_odobrenje, iako nema šta da se
  // popuni/pošalje na ekranu odobravanja (zadatak tačka 2: aplikacija NIKAD ne šalje sopstveni imitiran
  // dokument). Zato "obrazacPrepoznat" sad podrazumevano NIJE prepoznat - postaje true SAMO kad JE priložen
  // pravi PDF I taj PDF je uspešno mapiran. Proverava se SAMO kad bi mejl inače i onako ušao u
  // ceka_odobrenje (klijent+adresa+valuta već rešeni) - nema smisla trošiti AI poziv na mejl koji ionako
  // ide u treba_pomoc iz drugog razloga. NIKAD ne baca (isti princip kao ostatak ove funkcije) - neuspeh
  // čitanja/mapiranja se tretira kao "nije prepoznat".
  let obrazacPrepoznat = false;
  if (r.tip === "priliv" && klijent && izabranaAdresa.ok && valuta) {
    const pdfObrasca = bajtoviPoPrilogu.find((b): b is Buffer => b != null);
    if (pdfObrasca) {
      const ocekivanaVrstaObrasca = valuta === "RSD" ? "obavestenje_dinarsko" : "obavestenje_devizno";
      try {
        const planObrasca = await izvuciPlanObrasca(pdfObrasca);
        const rezultatMape = await mapirajObrazac(pdfObrasca, planObrasca, ocekivanaVrstaObrasca, {
          skladiste: new PrismaSkladisteMapaObrasca(),
        });
        obrazacPrepoznat = rezultatMape.ok;
      } catch {
        obrazacPrepoznat = false;
      }
    }
  }
  if (r.tip === "priliv" && klijent && izabranaAdresa.ok && !obrazacPrepoznat) {
    dodatneStavke.push(
      bajtoviPoPrilogu.some((b) => b != null)
        ? "Nisam prepoznao obrazac banke u prilogu."
        : "Banka nije poslala obrazac uz ovaj priliv - nema šta da se popuni i pošalje.",
    );
  }

  // Status (zadatak tačka 3, dopunjeno Korakom 8g, 8h i NASTAVKOM 3): ceka_odobrenje SAMO kad je klijent
  // jasno (nedvosmisleno) pronađen I domen banke uspešno izveden I pravi obrazac banke STVARNO prepoznat -
  // u SVAKOM drugom slučaju (klijent nenađen/dvosmislen, domen nepoznat, obrazac neprepoznat ili uopšte
  // nije priložen, ili tip je "nepoznato") treba_pomoc.
  const status: BankEmailStatus =
    r.tip === "priliv" && klijent && izabranaAdresa.ok && obrazacPrepoznat ? "ceka_odobrenje" : "treba_pomoc";

  const posiljaocNazivZaCuvanje = r.posiljaocPriliva?.trim() || null;
  const replyTo = izabranaAdresa.ok ? izabranaAdresa.adresa : nepotvrdjenPredlog;
  const staSamUradioZaCuvanje = [...sanitizujStaSamUradio(r.staSamUradio), ...dodatneStavke];
  // Korak 8b, zadatak tačka 4: forenzička napomena BEZ ličnih/konkretnih vrednosti - upisuje se u istoriju
  // SAMO kad su telo mejla i PDF naveli različit iznos/valutu (iznosTekst/valuta iznad su već iz PDF-a).
  const napomenaForenzike = r.neslaganjeIznosValuta
    ? "Iznos/valuta iz PDF-a i tela mejla se razlikuju - uzeta je vrednost iz PDF-a."
    : null;

  // Korak 7a (odluka vlasnika): podrazumevana prodaja deviza se postavlja TAČNO OVDE, TAČNO JEDNOM - kad
  // mejl stvarno ulazi u ceka_odobrenje (ne za treba_pomoc) - ISTOM funkcijom i ISTIM Business.fxMode/
  // fxSellPercent koje koristi automatski put (pokusajAutomatskoSlanje ispod), jedan izvor istine za oba
  // puta (dokazano testom "isti rezultat za ručni i automatski put"). Pošto se ovo izvršava samo pri
  // prijemu, kasnija izmena podešavanja NIKAD ne menja već sačuvan red (nema retroaktivnosti, zadatak).
  const fxProdatoAmount =
    status === "ceka_odobrenje" && amountPara != null && valuta
      ? izracunajFxProdajuAutomatski((biznis.fxMode ?? "proknjizi") as FxMode, biznis.fxSellPercent ?? null, amountPara, valuta)
      : null;

  // Korak 8h NASTAVAK 3 (zadatak tačka 3, ispravka): dve ISTOVREMENE obrade istog mejla mogu obe proći
  // dedupe proveru iznad (findFirst) PRE nego što ijedna sačuva red ("check-then-act" trka - duže kad ova
  // funkcija radi i vlastiti AI/obrazac poziv, kao gore) - baza ipak garantuje jedinstvenost
  // (@@unique([businessId, dedupeKey])), pa se druga od dve istovremene obrade ovde sudara sa P2002, NE sa
  // bacanjem greške (ova funkcija NIKAD ne baca) nego vraćanjem "duplikat" za VEĆ sačuvan red (isti ishod
  // kao dedupe provera iznad, samo otkriven kasnije).
  let mejl: { id: string; receivedAt: Date };
  try {
    mejl = await sacuvajMejlBanke(biznis.id, {
      senderName,
      senderEmail: posiljaocAdresa,
      posiljaocNaziv: posiljaocNazivZaCuvanje,
      subject: telo.subject,
      body: telo.text ?? "",
      kind: "priliv",
      amount: amountPara,
      currency: valuta,
      clientId: klijent?.id ?? null,
      invoiceId: faktura?.id ?? null,
      status,
      replyTo,
      staSamUradio: staSamUradioZaCuvanje,
      attachmentNames: imenaPriloga,
      bajtoviPoPrilogu,
      dedupeKey: dedupeKeyZaCuvanje,
      fxProdatoAmount,
      napomenaForenzike,
    });
  } catch (greska) {
    if (greska instanceof Prisma.PrismaClientKnownRequestError && greska.code === "P2002") {
      const vecSacuvan = await prisma.bankEmail.findFirst({
        where: { businessId: biznis.id, dedupeKey: dedupeKeyZaCuvanje },
      });
      if (vecSacuvan) return { ishod: "duplikat", bankEmailId: vecSacuvan.id };
    }
    throw greska;
  }

  // Korak 6c, zadatak tačka F: "odmah posle obrade pristiglog mejla... BEZ cron-a" - ovde, i NIGDE drugde
  // (nikad retroaktivno za mejlove koji su VEĆ ceka_odobrenje od ranije).
  const konacniStatus: BankEmailStatus =
    status === "ceka_odobrenje"
      ? await pokusajAutomatskoSlanje({
          businessId: biznis.id,
          bankEmailId: mejl.id,
          clientId: klijent!.id,
          subject: telo.subject,
          amount: amountPara,
          currency: valuta,
          invoiceId: faktura?.id ?? null,
          invoiceNumber: faktura?.number ?? null,
          posiljaocNaziv: posiljaocNazivZaCuvanje,
          replyTo,
          senderEmail: posiljaocAdresa,
          receivedAt: mejl.receivedAt,
          staSamUradio: staSamUradioZaCuvanje,
        })
      : status;

  return { ishod: "sacuvano", bankEmailId: mejl.id, status: konacniStatus };
}

// parsirajIznosRucnogUnosa (porez-resenje.ts) je napisana za dinarske iznose ručnog unosa, ali format
// (tačka=hiljade, zarez=decimale, najviše 2 decimale) je isti za SVAKU valutu sa 2 decimale (EUR/USD/RSD),
// zato se ovde ponovo koristi - nema razloga da se duplira isto parsiranje. Neuspeh parsiranja (format koji
// model ipak nije napisao kako treba, ili je iznos nerazumno veliki) se NE tretira kao greška koja blokira
// čuvanje - iznos jednostavno ostaje null (nije izmišljen), isto filozofski rešenje kao svuda u zadatku.
function parsirajIznosZaPrilivUPara(iznosTekst: string): number | null {
  const rezultat = parsirajIznosRucnogUnosa(iznosTekst);
  return rezultat.ok ? rezultat.iznosPara : null;
}
