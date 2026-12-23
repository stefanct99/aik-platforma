// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - DB sloj za PISANJE, odvojen od
// bank-emails-db.ts (taj fajl je namerno "samo čitanje", videti komentar na vrhu). Isti princip izolacije
// kao mejl-banke-obrada-db.ts za stvarni prijem.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import type { IstorijaStavka } from "./mejl-banke-odobri";
import { getSrednjiKurs } from "./kursevi";
import { izracunajIznosRsd } from "./prihodi";
import { domenAdrese } from "./mejl-banke-auto-slanje";
import { potvrdiIliKreirajPrihodZaFakturu } from "./invoices";

export type RezultatOdobrenja =
  | { ishod: "poslato" }
  | { ishod: "vec_poslato" }
  | { ishod: "nije_moguce" };

type UlazOznacavanja = {
  targetStatus: "poslato_banci" | "poslato_automatski";
  // null = ne menjaj replyTo (Korak 6c, automatsko slanje: adresa je već prošla proveru A4, ništa od
  // korisnika nije bilo da je izmeni) - ručno odobravanje UVEK prosleđuje adresu iz forme.
  replyTo: string | null;
  // Korak 9i-2: UVEK se piše eksplicitno (ne više opciono/"ne diraj", kao dok je postojala
  // azurirajIznosProdaje/"Promeni iznos" Mb12) - oba puta (ručno odobravanje I automatsko slanje) sad
  // određuju fxProdatoAmount TAČNO u ovom trenutku, iz izbora korisnika (ručno) ili uvek null (automatski,
  // koji nikad ne pita korisnika - videti mejl-banke-auto-slanje-db.ts).
  fxProdatoAmount: number | null;
  // Korak 9i-2 (zadatak tačka 2, obe tačke 1 i 2 pišu u istu tabelu) - red za FxProdaja SAMO kad je
  // fxProdatoAmount != null (stvarno se nešto prodaje). bankAccountId je null kad devizni račun za valutu
  // priliva nije pronađen (redak slučaj, ne blokira slanje - videti izveštaj).
  fxProdaja?: { bankAccountId: string | null; iznos: number; valuta: string; adresa: string };
  // Korak 8g - partija knjiženja (OBAVEZNA za dinarski priliv, videti validirajOdobrenje). Automatsko
  // slanje je po dizajnu NIKAD dinarsko (proveriUsloveAutoSlanja odbija dinarski pre nego što stigne
  // ovde) - zato automatski put prosleđuje null, nikad vrednost koju nema kako da sazna.
  partijaKnjizenja: string | null;
  istorija: IstorijaStavka[];
  staSamUradio: string[];
  sada: Date;
};

// Deljeno jezgro za "Odobri i pošalji banci" (Korak 4) i automatsko slanje (Korak 6c, zadatak tačka B:
// "ne dupliraj logiku") - JEDNA transakcija, idempotentna preko atomskog updateMany(status: ceka_odobrenje
// -> targetStatus): ako je count 0, neko je (drugi klik, dupli zahtev, ILI - za automatsko slanje - ručno
// odobravanje u trci) VEĆ obradio ovaj mejl u međuvremenu - vraćamo "vec_poslato" bez ponovnog pravljenja
// Invoice/Income.
async function izvrsiOznacavanjePoslatim(businessId: string, id: string, ulaz: UlazOznacavanja): Promise<RezultatOdobrenja> {
  const mejl = await prisma.bankEmail.findFirst({ where: { id, businessId } });
  if (!mejl) return { ishod: "nije_moguce" };
  if (mejl.status === ulaz.targetStatus) return { ishod: "vec_poslato" };
  if (mejl.status !== "ceka_odobrenje") return { ishod: "nije_moguce" };

  // Korak 9h (zadatak tačka 3): kurs se traži PRE transakcije (mrežni poziv - ne sme da drži otvorenu DB
  // transakciju, videti kursevi-db.ts, do 8s po izvoru). Nikad ne baca i nikad ne blokira slanje - null
  // znači "bez kursa, kao do sada" (popuniKurseveKojiNedostaju kasnije pokušava ponovo).
  let kursPriliva: { rate: number } | null = null;
  if (mejl.amount != null && mejl.currency && mejl.currency !== "RSD") {
    kursPriliva = await getSrednjiKurs(mejl.currency, mejl.receivedAt).catch(() => null);
  }

  const ishod = await prisma.$transaction(async (tx) => {
    const promena = await tx.bankEmail.updateMany({
      where: { id, businessId, status: "ceka_odobrenje" },
      data: {
        status: ulaz.targetStatus,
        sentAt: ulaz.sada,
        ...(ulaz.replyTo != null ? { replyTo: ulaz.replyTo } : {}),
        fxProdatoAmount: ulaz.fxProdatoAmount,
        istorija: ulaz.istorija,
        staSamUradio: ulaz.staSamUradio,
      },
    });
    // Izgubljena trka (neko drugi je u međuvremenu već preveo status) - ne diraj fakturu/prihod, neko ih
    // je već napravio u svojoj transakciji.
    if (promena.count === 0) return "vec_poslato" as const;

    // Korak 9i-2 (zadatak tačka 2): evidencija prodaje, SAMO kad je stvarno nešto prodato - izvor "priliv"
    // (zajednička tabela sa samostalnom prodajom, videti prodaja-deviza-db.ts).
    if (ulaz.fxProdatoAmount != null && ulaz.fxProdaja) {
      await tx.fxProdaja.create({
        data: {
          businessId,
          bankAccountId: ulaz.fxProdaja.bankAccountId,
          bankEmailId: id,
          iznos: ulaz.fxProdaja.iznos,
          valuta: ulaz.fxProdaja.valuta,
          adresa: ulaz.fxProdaja.adresa,
          poslatoAt: ulaz.sada,
          izvor: "priliv",
        },
      });
    }

    // Korak 8g verifikacija (zadatak tačka 3a) - RUČNO slanje (targetStatus "poslato_banci") trajno
    // zapamti domen banke (iz replyTo) kao "potvrđen" za ovu firmu - automatsko slanje (proveriUsloveAutoSlanja)
    // kasnije sme da ide SAMO na domen koji je već ovde. Automatsko slanje (targetStatus "poslato_automatski")
    // samo NA OVAJ domen uopšte i stiže, pa ovde nema šta novo da doda.
    if (ulaz.targetStatus === "poslato_banci" && ulaz.replyTo != null) {
      const domen = domenAdrese(ulaz.replyTo);
      if (domen) {
        const trenutniBiznis = await tx.business.findUnique({
          where: { id: businessId },
          select: { confirmedBankDomains: true },
        });
        const vecPotvrdjen = (trenutniBiznis?.confirmedBankDomains ?? []).some(
          (d) => d.toLowerCase() === domen,
        );
        if (!vecPotvrdjen) {
          await tx.business.update({
            where: { id: businessId },
            data: { confirmedBankDomains: { push: domen } },
          });
        }
      }
    }

    if (mejl.invoiceId) {
      const faktura = await tx.invoice.findUnique({ where: { id: mejl.invoiceId } });

      // Zadatak (korisnikova ispravka, opcija A): povezana faktura koja je JOŠ nacrt (nije ni poslata
      // klijentu) se ovde ne ostavlja zauvek izmenljiva - atomski (WHERE status="nacrt", isto kao sendInvoice
      // u invoices.ts) prelazi u "poslata" PRE prelaza u "placena" ispod, da Istorija ima oba koraka kao i
      // kod normalnog slanja. Datum oba koraka je NAMERNO mejl.receivedAt (ne trenutak klika "Odobri") - isti
      // anker kao "placena" ispod (paidDate), da "poslata" nikad ne ispadne HRONOLOŠKI POSLE "placena" (mejl
      // banke je skoro uvek primljen pre nego što ga korisnik stigne da obradi). NAMERNO izostavljeno u
      // odnosu na normalan prelaz (sendInvoice, invoices.ts ~408-445): (1) templateSnapshot (zamrzavanje
      // izgleda) - faktura je odavde pa nadalje ionako needitabilna (status više nije "nacrt"), snapshot tome
      // ništa ne dodaje, samo vizuelno "zamrzava" izgled za budućnost; (2) mejl klijentu
      // (posaljiRazvojniMejl) - zadatak eksplicitno traži da se NE šalje (ovde niko i ne bira adresu
      // klijenta, samo se potvrđuje priliv banci).
      if (faktura && faktura.status === "nacrt") {
        const prelaz = await tx.invoice.updateMany({
          where: { id: faktura.id, status: "nacrt" },
          data: { status: "poslata", sentAt: mejl.receivedAt },
        });
        if (prelaz.count === 1) {
          await tx.invoiceEvent.create({
            data: { invoiceId: faktura.id, tip: "poslata", datum: mejl.receivedAt },
          });
          faktura.status = "poslata";
        }
      }

      if (faktura && faktura.status !== "placena") {
        // dirano (Poništavanje uvoza, uvoz-podataka/uvoz-ponisti.ts): treći (i poslednji) put kod koji
        // može da upiše "placena" POSLE uvoza - markInvoicePaid i ovo (invoices.ts upisuje isti razlog za
        // oba, poništaj ih ne mora da razlikuje).
        await tx.invoice.update({
          where: { id: faktura.id },
          data: { status: "placena", paidDate: mejl.receivedAt, dirano: "placena" },
        });
        await tx.invoiceEvent.create({
          data: { invoiceId: faktura.id, tip: "placena", datum: mejl.receivedAt },
        });
      }
    }

    if (mejl.amount != null && mejl.currency) {
      // Isto ponašanje kao pre (kursPriliva je uvek null za RSD - videti proveru iznad): rate/amountRsd
      // ostaju null osim kad je kurs stvarno dobijen (devizni, NBS odgovorio) - dinarski NIKAD ovde ne
      // dobija amountRsd (uPrihodRed ga i onako ignoriše za "dinarski", čita direktno amount).
      const rate = kursPriliva?.rate ?? null;
      const amountRsd = kursPriliva != null ? izracunajIznosRsd(mejl.amount, kursPriliva.rate) : null;
      const kind = mejl.currency === "RSD" ? "dinarski" : "devizni";
      if (mejl.invoiceId) {
        // "Prihod na čekanju" (zadatak tačka 4): mejl banke koji odgovara fakturi sa prihodom "na čekanju"
        // POTVRĐUJE taj isti prihod (sendInvoice ga je napravio pri slanju, režim "na_cekanju"/"odmah") -
        // ne pravi drugi. Kad faktura nema nikakav prihod (režim "rucno"), ponaša se kao do sada.
        await potvrdiIliKreirajPrihodZaFakturu(tx, {
          businessId,
          invoiceId: mejl.invoiceId,
          currency: mejl.currency,
          amount: mejl.amount,
          kind,
          source: "mejl_banke",
          datumUplate: mejl.receivedAt,
          rate,
          amountRsd,
          clientId: mejl.clientId,
          partijaKnjizenja: ulaz.partijaKnjizenja,
        });
      } else {
        // Nepovezana uplata (bez fakture) - kao do sada, uvek nov prihod (nema fakture na koju bi "na
        // čekanju" prihod uopšte mogao biti vezan).
        await tx.income.create({
          data: {
            businessId,
            clientId: mejl.clientId,
            date: mejl.receivedAt,
            currency: mejl.currency,
            amount: mejl.amount,
            rate,
            amountRsd,
            kind,
            partijaKnjizenja: ulaz.partijaKnjizenja,
            source: "mejl_banke",
          },
        });
      }
    }

    return "poslato" as const;
  });

  return { ishod };
}

// "Odobri i pošalji banci" (zadatak tačka 2, Korak 4) - vidi izvrsiOznacavanjePoslatim iznad za deljenu
// transakciju.
export async function oznaciMejlPoslatim(
  userId: string,
  id: string,
  ulaz: {
    adresa: string;
    // Korak 9i-2 (zadatak tačka 1): izbor "Šta radimo sa devizama?" sa ekrana odobravanja (Mb24-26) -
    // null za "Samo proknjiži", inače izračunato preko izracunajFxProdatoAmountIzIzbora. fxProdaja je
    // non-null TAČNO kad je fxProdatoAmount non-null (pozivalac garantuje, videti actions.ts).
    fxProdatoAmount: number | null;
    fxProdaja?: { bankAccountId: string | null; iznos: number; valuta: string; adresa: string };
    partijaKnjizenja: string | null;
    istorija: IstorijaStavka[];
    staSamUradio: string[];
    sada: Date;
  },
): Promise<RezultatOdobrenja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ishod: "nije_moguce" };
  return izvrsiOznacavanjePoslatim(biznis.id, id, {
    targetStatus: "poslato_banci",
    replyTo: ulaz.adresa,
    fxProdatoAmount: ulaz.fxProdatoAmount,
    fxProdaja: ulaz.fxProdaja,
    partijaKnjizenja: ulaz.partijaKnjizenja,
    istorija: ulaz.istorija,
    staSamUradio: ulaz.staSamUradio,
    sada: ulaz.sada,
  });
}

// Korak 8h NASTAVAK 3 (zadatak tačka 2, Odluka): kad pravi obrazac banke ne može da se pripremi pri
// slanju (nema sačuvanog priloga/nije prepoznat), mejl se NE šalje imitiranim dokumentom nego prelazi na
// "treba_pomoc" (postojeći ekran/stil poruke) - atomski (isti princip kao gore, WHERE status=ceka_odobrenje).
export type RezultatTrebaPomoc = { ishod: "treba_pomoc" } | { ishod: "nije_moguce" };

export async function oznaciMejlTrebaPomoc(userId: string, id: string, staSamUradio: string[]): Promise<RezultatTrebaPomoc> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ishod: "nije_moguce" };
  const mejl = await prisma.bankEmail.findFirst({ where: { id, businessId: biznis.id } });
  if (!mejl) return { ishod: "nije_moguce" };
  if (mejl.status === "treba_pomoc") return { ishod: "treba_pomoc" };
  if (mejl.status !== "ceka_odobrenje") return { ishod: "nije_moguce" };
  await prisma.bankEmail.updateMany({
    where: { id, businessId: biznis.id, status: "ceka_odobrenje" },
    data: { status: "treba_pomoc", staSamUradio },
  });
  return { ishod: "treba_pomoc" };
}

// Automatsko slanje (Korak 6c, zadatak tačka B: "iskoristi ISTU logiku kao ručno odobravanje") - nema
// korisničke sesije (poziva se sa servera, iz obradiMejlBanke), zato businessId direktno umesto userId.
// replyTo se NE menja (vidi UlazOznacavanja iznad) - adresa je već ona iz mejla, proverena u tački A4.
export async function oznaciMejlPoslatimAutomatski(
  businessId: string,
  id: string,
  ulaz: { fxProdatoAmount: number | null; istorija: IstorijaStavka[]; staSamUradio: string[]; sada: Date },
): Promise<RezultatOdobrenja> {
  return izvrsiOznacavanjePoslatim(businessId, id, {
    targetStatus: "poslato_automatski",
    replyTo: null,
    fxProdatoAmount: ulaz.fxProdatoAmount,
    partijaKnjizenja: null,
    istorija: ulaz.istorija,
    staSamUradio: ulaz.staSamUradio,
    sada: ulaz.sada,
  });
}
