// Mejlovi banke (Korak "Mejlovi banke 1", Mb1-3/Mb10-11, PhMb1-3) - čista logika (bez baze): statusi,
// mapiranje statusa na filter tabova, brojanje, nazivi za prikaz. Testirano u bank-emails.test.ts.
// Prijem mejlova (api/prijem-mejla) i stvarna obrada OSTAJU nedirnuti - ovo je samo prikaz (tačka 5).

export type BankEmailStatus =
  | "ceka_odobrenje"
  | "poslato_automatski"
  | "poslato_banci"
  | "treba_pomoc"
  | "ignorisano";
// "odgovor_na_prodaju" (Korak "Mejlovi banke 7b") - mejl banke koji je PREPOZNAT kao odgovor na RANIJE
// poslat nalog za prodaju deviza (potvrda/obaveštenje), ne nov priliv niti zahtev za dokument - vidi
// mejl-banke-odgovor-banke.ts za uparivanje sa nalogom.
export type BankEmailKind = "priliv" | "zahtev_dodatni_dokument" | "odgovor_na_prodaju";
export type MejloviFilter = "sve" | "ceka" | "obradjeno" | "problem";

// Mapiranje tačno po zadatku: Čeka tebe = ceka_odobrenje, Obrađeno = poslato_automatski + poslato_banci,
// Problemi = treba_pomoc.
export function filterZaStatus(status: BankEmailStatus): MejloviFilter {
  if (status === "ceka_odobrenje") return "ceka";
  if (status === "treba_pomoc") return "problem";
  return "obradjeno";
}

export function parsirajMejloviFilter(param: string | undefined): MejloviFilter {
  return param === "ceka" || param === "obradjeno" || param === "problem" ? param : "sve";
}

export function brojeviPoFilteru(statusi: BankEmailStatus[]): Record<MejloviFilter, number> {
  const brojevi: Record<MejloviFilter, number> = { sve: statusi.length, ceka: 0, obradjeno: 0, problem: 0 };
  for (const status of statusi) {
    brojevi[filterZaStatus(status)] += 1;
  }
  return brojevi;
}

export const NAZIV_FILTERA: Record<MejloviFilter, string> = {
  sve: "Sve",
  ceka: "Čeka tebe",
  obradjeno: "Obrađeno",
  problem: "Problemi",
};

export const REDOSLED_FILTERA: MejloviFilter[] = ["sve", "ceka", "obradjeno", "problem"];

export const NAZIV_STATUSA: Record<BankEmailStatus, string> = {
  ceka_odobrenje: "Čeka tvoje odobrenje",
  poslato_automatski: "Poslato automatski",
  poslato_banci: "Poslato banci",
  treba_pomoc: "Treba mi tvoja pomoć",
  ignorisano: "Ignorisano",
};

// "Klijent i iznos" (lista)/naslov (detalj) - redosled tačno kao prototip (clientOrSender): naziv
// povezanog klijenta pobeđuje, pa naziv pošiljaoca iz mejla (platilac), pa generički tekst po tipu
// (kind="zahtev_dodatni_dokument" nema platioca uopšte - "Bez klijenta"; kind="priliv" bez prepoznatog
// platioca je baš razlog zbog kog je status "treba_pomoc" - "Nepoznat pošiljalac").
export function nazivPlatiocaIliZamena(
  kind: BankEmailKind,
  clientNaziv: string | null,
  posiljaocNaziv: string | null,
): string {
  if (clientNaziv) return clientNaziv;
  if (posiljaocNaziv) return posiljaocNaziv;
  return kind === "zahtev_dodatni_dokument" || kind === "odgovor_na_prodaju" ? "Bez klijenta" : "Nepoznat pošiljalac";
}

// Naslov detalja (Mb3/Mb10/Mb11 h1, PhMb3): "Priliv {iznos} od {platilac}" - BEZ platioca za
// zahtev_dodatni_dokument (nema iznosa/platioca da se prikaže - potvrđeno: nijedan frejm ne postoji za
// taj slučaj u ovom koraku, titula bi bila izmišljena, zato samo "subject" u tom slučaju).
// Ispravka (korisnikova prijava, Korak "Mejlovi banke 2" tačka 3): kind="priliv" ALI iznosTekst null
// (AI nije prepoznao iznos/valutu) ranije je davalo doslovno "Priliv null" - sad pada nazad na subjekat
// mejla, isto kao što lista (MejlRed) već prikazuje subjekat direktno (bez ove funkcije).
export function naslovDetalja(
  kind: BankEmailKind,
  iznosTekst: string | null,
  platilac: string | null,
  subject: string,
): string {
  if (kind === "zahtev_dodatni_dokument") return "Zahtev za dodatni dokument";
  if (kind === "odgovor_na_prodaju") return "Odgovor banke na nalog za prodaju deviza";
  if (!iznosTekst) return subject;
  return platilac ? `Priliv ${iznosTekst} od ${platilac}` : `Priliv ${iznosTekst}`;
}

function jeIstiKalendarskiDan(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function sat(vreme: Date): string {
  return `${String(vreme.getHours()).padStart(2, "0")}:${String(vreme.getMinutes()).padStart(2, "0")}`;
}

// "Stiglo" kolona liste (Mb1/PhMb1, raw HTML): "Danas, 10:12" / "Juče, 15:03" / "02.11., 09:41" (dan.mesec.,
// BEZ godine - potvrđeno u svih 6 redova oba frejma, ni jedan stariji od godinu dana).
export function formatStigloLista(vreme: Date, sada: Date): string {
  if (jeIstiKalendarskiDan(vreme, sada)) return `Danas, ${sat(vreme)}`;
  const juce = new Date(sada);
  juce.setDate(juce.getDate() - 1);
  if (jeIstiKalendarskiDan(vreme, juce)) return `Juče, ${sat(vreme)}`;
  const dan = String(vreme.getDate()).padStart(2, "0");
  const mesec = String(vreme.getMonth() + 1).padStart(2, "0");
  return `${dan}.${mesec}., ${sat(vreme)}`;
}

// Podnaslov detalja (Mb3/Mb10/Mb11 h1 p, PhMb3): "danas u 10:12" / "02.11.2026 u 09:41" (sa godinom -
// razlikuje se od formatStigloLista namerno, potvrđeno u oba frejma). "juče u" nije u frejmovima - ovde
// je logično proširenje istog obrasca (navedeno u izveštaju kao pretpostavka).
export function formatStigloDetalj(vreme: Date, sada: Date): string {
  if (jeIstiKalendarskiDan(vreme, sada)) return `danas u ${sat(vreme)}`;
  const juce = new Date(sada);
  juce.setDate(juce.getDate() - 1);
  if (jeIstiKalendarskiDan(vreme, juce)) return `juče u ${sat(vreme)}`;
  const dan = String(vreme.getDate()).padStart(2, "0");
  const mesec = String(vreme.getMonth() + 1).padStart(2, "0");
  return `${dan}.${mesec}.${vreme.getFullYear()} u ${sat(vreme)}`;
}

// Status adrese (Mb1/PhMb1 kartica "Tvoja adresa za prijem"): "Povezano, poslednji mejl pre 2 sata" -
// telefon dodaje reč "banke" (PhMb1 raw HTML: "poslednji mejl banke pre 2 sata", potvrđeno u
// prototip/js/mejlovi.js komentaru). Bez mejla još - kartica se uopšte ne prikazuje (zamenjena praznim
// stanjem), ali funkcija ostaje čista za taj slučaj ("Povezano" samo).
export function statusAdreseTekst(poslednji: Date | null, sada: Date, isMobile: boolean): string {
  if (!poslednji) return "Povezano";
  const diffMin = Math.max(0, (sada.getTime() - poslednji.getTime()) / 60000);
  let pre: string;
  if (diffMin < 1) {
    pre = "pre minut";
  } else if (diffMin < 60) {
    const n = Math.floor(diffMin);
    pre = `pre ${n} ${n === 1 ? "minut" : "minuta"}`;
  } else if (diffMin < 60 * 24) {
    const n = Math.floor(diffMin / 60);
    const zadnjaCifra = n % 10;
    const oblik = zadnjaCifra === 1 && n % 100 !== 11 ? "sat" : zadnjaCifra >= 2 && zadnjaCifra <= 4 && (n % 100 < 12 || n % 100 > 14) ? "sata" : "sati";
    pre = `pre ${n} ${oblik}`;
  } else {
    const n = Math.floor(diffMin / (60 * 24));
    pre = `pre ${n} ${n === 1 ? "dan" : "dana"}`;
  }
  return isMobile ? `Povezano, poslednji mejl banke ${pre}` : `Povezano, poslednji mejl ${pre}`;
}

// "Kurs" (Mb11 "Prodaja deviza"): broj sa zarezom, 2 decimale, bez ISO koda (nije novčani iznos).
export function formatKurs(kurs: number): string {
  return kurs.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "Kurs" (Korak mejlovi7c, Mb13/Mb14/Mb15 "Prodaja deviza") - kao formatKurs iznad, ali do 4 decimale (ne
// uvek tačno 2) - kurs koji je korisnik potvrdio može imati do 4 decimale (zadatak tačka 2), zaokruživanje
// na 2 bi tiho izgubilo preciznost u prikazu potvrđene/upisane vrednosti.
export function formatKursPuno(kurs: number): string {
  return kurs.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

// "Stiglo:"/"Poslato:" u kartici "Mejl banke"/"Poslato banci" (Mb3/Mb10 raw HTML: "Stiglo: 15.11.2026 u
// 10:12", "Poslato: 15.11.2026 u 11:49") - UVEK puni datum sa godinom, BEZ "danas/juče" (za razliku od
// formatStigloDetalj iznad, koji je za h1 podnaslov) - ovo je formalni meta-podatak mejla/naloga, ne
// "ljudski" opis.
export function formatStigloMeta(vreme: Date): string {
  const dan = String(vreme.getDate()).padStart(2, "0");
  const mesec = String(vreme.getMonth() + 1).padStart(2, "0");
  return `${dan}.${mesec}.${vreme.getFullYear()} u ${sat(vreme)}`;
}

// Koja varijanta detalja se prikazuje (Mb3/Mb10/Mb11 iz Koraka 1, Mb6/Mb7 iz Koraka 5):
// - treba_pomoc_priliv: kind="priliv" sa poznatim iznosom/valutom (Mb6, "Ne mogu da povežem ovaj priliv").
// - treba_pomoc_dokument: kind="zahtev_dodatni_dokument" (Mb7, "Odgovori banci").
// - treba_pomoc_nepoznato: kind="priliv" BEZ iznosa/valute (AI nije prepoznao tip) - samo upozorenje i
//   dugme "Ignoriši mejl", bez tri opcije (zadatak Korak 5, tačka A).
// - ignorisano: korisnik je odabrao "Nije moj priliv" - samo za čitanje.
// - poslato_dokument: odgovor banci (deo B) je već poslat - samo za čitanje, isti princip kao
//   poslato_dinarski/devizni (nema fakture/prihoda da se prikaže, samo "Odgovor poslat banci" kartica).
// - treba_pomoc_odgovor_banke (Korak 7b): kind="odgovor_na_prodaju" ali NIJE upareno sa tačno jednim
//   nalogom za prodaju deviza (nula/više kandidata ili domen se ne poklapa) - ISTA kompozicija kao
//   treba_pomoc_nepoznato (upozorenje + "Ignoriši mejl"), samo prilagođen tekst (zadatak: "bez novog
//   frejma").
export type PrikazDetalja =
  | "ceka"
  | "poslato_dinarski"
  | "poslato_devizni"
  | "treba_pomoc_priliv"
  | "treba_pomoc_dokument"
  | "treba_pomoc_nepoznato"
  | "treba_pomoc_odgovor_banke"
  | "ignorisano"
  | "poslato_dokument"
  | "neopisano";

export function odrediPrikazDetalja(mejl: {
  status: BankEmailStatus;
  kind: BankEmailKind;
  amount: number | null;
  currency: string | null;
  fxProdatoAmount: number | null;
}): PrikazDetalja {
  if (mejl.status === "ceka_odobrenje") return "ceka";
  if (mejl.status === "poslato_automatski" || mejl.status === "poslato_banci") {
    if (mejl.kind === "zahtev_dodatni_dokument") return "poslato_dokument";
    return mejl.fxProdatoAmount != null ? "poslato_devizni" : "poslato_dinarski";
  }
  if (mejl.status === "ignorisano") return "ignorisano";
  if (mejl.status === "treba_pomoc") {
    if (mejl.kind === "zahtev_dodatni_dokument") return "treba_pomoc_dokument";
    if (mejl.kind === "odgovor_na_prodaju") return "treba_pomoc_odgovor_banke";
    return mejl.amount != null && mejl.currency != null ? "treba_pomoc_priliv" : "treba_pomoc_nepoznato";
  }
  return "neopisano";
}

// "Slanje" kartica (Mb3/Mb10 raw HTML): rečenica zavisi od toga da li mejl ČEKA odobrenje ili je VEĆ
// poslat automatski - tačan tekst oba slučaja ("Za {X} tražim tvoje odobrenje pre slanja." / "Za {X}
// šaljem automatski, bez pitanja.").
export function recenicaSlanja(cekaOdobrenje: boolean, platilac: string): string {
  return cekaOdobrenje
    ? `Za ${platilac} tražim tvoje odobrenje pre slanja.`
    : `Za ${platilac} šaljem automatski, bez pitanja.`;
}

// Naslov kratak (Mb3/Mb10/Mb11 mrvica - "Priliv 1.200,00 EUR", BEZ platioca - potvrđeno u sva tri
// frejma: mrvica nikad ne sadrži "od {platilac}", za razliku od h1 (naslovDetalja iznad). Ista ispravka
// (subjekat umesto "Priliv null") kao naslovDetalja iznad.
export function naslovKratak(kind: BankEmailKind, iznosTekst: string | null, subject: string): string {
  if (kind === "zahtev_dodatni_dokument") return "Zahtev za dodatni dokument";
  if (kind === "odgovor_na_prodaju") return "Odgovor banke";
  return iznosTekst ? `Priliv ${iznosTekst}` : subject;
}

// "Kome vraćam" upozorenje (Mb3/Mb10/Mb11 kartica, KomeVracamKartica.tsx) - korisnikova prijava (Korak
// "Mejlovi banke 2" tačka 5): upozorenje "banka traži da se dokumenta pošalju na ovu DRUGU adresu" sme da
// se prikaže SAMO kad se adresa za odgovor STVARNO razlikuje od adrese pošiljaoca (banke) - poređenje bez
// razlike velikih/malih slova (mejl adrese nisu case-sensitive) i okolnog razmaka. Kad su iste (replyTo
// je podrazumevano baš adresa pošiljaoca kad AI ne prepozna drugu, mejl-banke-obrada-db.ts), nema
// upozorenja - polje sa adresom i "Izmeni" ostaju prikazani u oba slučaja.
export function razlikujuSeAdrese(replyTo: string, senderEmail: string): boolean {
  return replyTo.trim().toLowerCase() !== senderEmail.trim().toLowerCase();
}

// Isticanje adrese za odgovor u telu mejla (Mb3 raw HTML: "<mark>devizni.dokumenta@erstebank.rs</mark>"
// unutar tela) - korisnikov nalaz na snimcima (tačka 5). Deli tekst na segmente umesto HTML-a (sigurno,
// bez dangerouslySetInnerHTML) - komponenta mapira segmente u <mark>/obično text. Bez podudaranja (adresa
// se ne nalazi doslovno u telu) vraća ceo tekst kao jedan ne-istaknut segment.
export type SegmentTela = { tekst: string; istaknuto: boolean };

export function istakniAdresuUTekstu(telo: string, adresa: string): SegmentTela[] {
  if (!adresa) return [{ tekst: telo, istaknuto: false }];
  const segmenti: SegmentTela[] = [];
  let ostatak = telo;
  let indeks = ostatak.indexOf(adresa);
  while (indeks !== -1) {
    if (indeks > 0) segmenti.push({ tekst: ostatak.slice(0, indeks), istaknuto: false });
    segmenti.push({ tekst: adresa, istaknuto: true });
    ostatak = ostatak.slice(indeks + adresa.length);
    indeks = ostatak.indexOf(adresa);
  }
  if (ostatak) segmenti.push({ tekst: ostatak, istaknuto: false });
  return segmenti;
}
