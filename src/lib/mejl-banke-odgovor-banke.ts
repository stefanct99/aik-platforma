// Mejlovi banke, Korak 7b ("prepoznavanje odgovora banke na nalog za prodaju deviza") - čista logika
// (bez baze, bez React-a), isti princip kao mejl-banke-auto-slanje.ts - uparivanje je DETERMINISTIČKO
// (zadatak: "bez AI odluke o uparivanju"), AI (mejl-banke-citanje.ts) samo klasifikuje tip mejla. Kurs i
// iznos u dinarima se u ovom koraku NE čitaju (to je 7c) - cilj je SAMO vezivanje odgovora za nalog.
// Testirano u mejl-banke-odgovor-banke.test.ts.
import type { IstorijaStavka } from "./mejl-banke-odobri";

// Strogo poređenje domena (zadatak): "banka.rs.evil.com", "banka-rs.com" NE poklapaju "banka.rs" - bez
// lookalike/sufiks poređenja, samo TAČNA jednakost dela iza "@" (bez razlike velikih/malih slova, mejl
// adrese nisu case-sensitive - isti princip kao razlikujuSeAdrese u bank-emails.ts).
function domenMejla(adresa: string): string | null {
  const delovi = adresa.trim().toLowerCase().split("@");
  return delovi.length === 2 && delovi[0] && delovi[1] ? delovi[1] : null;
}

export function istiDomenMejla(adresaA: string, adresaB: string): boolean {
  const a = domenMejla(adresaA);
  const b = domenMejla(adresaB);
  return a !== null && b !== null && a === b;
}

// Kandidat za uparivanje - polja TAČNO ona koja zadatak navodi (status/kind/fxProdatoAmount/fxKurs su
// filter, replyTo je adresa na koju je nalog poslat - poredi se sa pošiljaocem odgovora).
export type KandidatZaUparivanje = {
  id: string;
  status: string;
  kind: string;
  fxProdatoAmount: number | null;
  fxKurs: number | null;
  replyTo: string;
};

export type RezultatUparivanjaOdgovora =
  | { ishod: "upareno"; nalogId: string }
  | { ishod: "neupareno"; razlog: string };

// Puna lista kandidata (SVI BankEmail iste firme, NEFILTRIRANI) - filter ide OVDE, ne u DB upitu, da bi
// svaki uslov (status, kind, fxProdatoAmount, fxKurs, domen) bio testiran kao čista funkcija bez baze
// (zadatak: unit testovi za "kandidat sa već upisanim kursom se ne računa", "dinarski ili bez prodaje se
// ne računa"). DB sloj (mejl-banke-odgovor-banke-db.ts) može dodatno suziti upit kao optimizaciju, ali
// ISTI uslovi moraju važiti i ovde.
export function upariOdgovorBanke(
  kandidati: KandidatZaUparivanje[],
  posiljaocOdgovora: string,
): RezultatUparivanjaOdgovora {
  const vazeciNalozi = kandidati.filter(
    (k) =>
      (k.status === "poslato_banci" || k.status === "poslato_automatski") &&
      k.kind === "priliv" &&
      k.fxProdatoAmount != null &&
      k.fxKurs == null,
  );
  const saIstimDomenom = vazeciNalozi.filter((k) => istiDomenMejla(k.replyTo, posiljaocOdgovora));

  if (saIstimDomenom.length === 1) {
    return { ishod: "upareno", nalogId: saIstimDomenom[0].id };
  }
  if (vazeciNalozi.length === 0) {
    return { ishod: "neupareno", razlog: "Nema otvorenih naloga za prodaju deviza koji čekaju kurs." };
  }
  if (saIstimDomenom.length === 0) {
    return {
      ishod: "neupareno",
      razlog: `Pronađeno ${vazeciNalozi.length} nalog(a) za prodaju deviza koji čekaju kurs, ali nijedan sa istim domenom pošiljaoca kao odgovor.`,
    };
  }
  return {
    ishod: "neupareno",
    razlog: `Pronađeno ${saIstimDomenom.length} naloga za prodaju deviza sa istim domenom pošiljaoca, ne mogu sigurno da odredim koji.`,
  };
}

// Događaj "Banka odgovorila" upisan u Istoriju NALOGA (zadatak: "sa vremenom i referencom na mejl
// odgovora") - mejlOdgovoraId je POLJE forenzike BEZ ličnih podataka (samo id reda, ne sadržaj/adresa).
export function dogadjajBankaOdgovorila(sada: Date, mejlOdgovoraId: string): IstorijaStavka {
  return { label: "Banka odgovorila", at: sada.toISOString(), mejlOdgovoraId };
}

// Za prikaz kartice "Prodaja deviza" (IstorijaProdajeDevizaKartica) - čita stvarno upisan događaj iz
// Istorije NALOGA (Json), ne iz zamrznutog polja (isti princip kao istorijaProdajeDeviza).
export function pronadjiBankaOdgovorilaAt(istorija: IstorijaStavka[] | null): string | null {
  return istorija?.find((s) => s.label === "Banka odgovorila")?.at ?? null;
}

// "Šta sam uradio" rečenice (zadatak: forenzika "zašto je uparen ili zašto nije", bez ličnih podataka -
// razlog iz upariOdgovorBanke već sadrži samo brojeve, nikad adresu/sadržaj).
export const RECENICA_PREPOZNAO_ODGOVOR = "Prepoznao sam odgovor banke na nalog za prodaju deviza.";

export function recenicaUparen(): string {
  return "Povezao sam ovaj odgovor sa nalogom za prodaju deviza.";
}
