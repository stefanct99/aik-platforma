// Ručni unos rešenja Poreske uprave (Korak 10b-1, frejm Rez6b) - čiste funkcije (bez baze), isti razlog
// odvajanja kao prihodi.ts/izvoz-prihoda.ts.

// Isti redosled/nazivi/tekstovi kao RESENJE_FIELDS u referenca/prototip/js/porez.js - "vrsta" (polje
// TaxObligation.kind u šemi) je ključ forme (name="<vrsta>"), "naziv"/"pomoc" su tačno iz okvira Rez6b.
export const STAVKE_RESENJA = [
  {
    vrsta: "porez",
    naziv: "Porez na prihod od samostalne delatnosti",
    pomoc: "Mesečni iznos poreza",
  },
  {
    vrsta: "pio",
    naziv: "PIO za radni staž",
    pomoc: "Mesečni iznos doprinosa za PIO",
  },
  {
    vrsta: "zdravstveno",
    naziv: "Zdravstveno osiguranje",
    pomoc: "Mesečni iznos doprinosa za zdravstvo",
  },
  {
    vrsta: "nezaposlenost",
    naziv: "Osiguranje za slučaj nezaposlenosti",
    pomoc: "Mesečni iznos doprinosa za nezaposlenost",
  },
] as const;

export type VrstaStavke = (typeof STAVKE_RESENJA)[number]["vrsta"];

// Način plaćanja rešenja (Korak 10d-1, frejm Pay3/PhPay3, TaxDecision.paymentMode u šemi) - "manual"
// (QR/ručno, podrazumevano) ili "trajni_nalog" (korisnik je potvrdio trajne naloge u banci).
export type NacinPlacanja = "manual" | "trajni_nalog";

// Zaštita od očigledne greške u kucanju (zadatak: "razuman gornji limit"), NIJE pravno/poresko
// ograničenje - nijedna mesečna stavka paušalnog poreza razumno ne prelazi ovaj iznos.
const NAJVECI_IZNOS_DIN = 10_000_000;

export type RezultatParsiranjaIznosa =
  | { ok: true; iznosPara: number }
  | { ok: false; greska: string };

// Popravka (Korak 10b-1, mobilna popravka): polje popunjeno iz baze sad prikazuje srpski zapis
// ("4.950,00", UnosIznosaForma.tsx) - tačka je tu hiljadarski razdvajač, ne decimalni zarez. Ulaz zato
// mora da prepozna OBA slučaja pre nego što primeni staru proveru (zarez ILI tačka kao DECIMALNI
// separator, iz 10b-1):
// - zarez PRISUTAN -> zarez je decimalni separator, SVE tačke pre njega su hiljadarske (brišu se);
// - zarez ODSUTAN, a SVAKA grupa posle tačke ima tačno 3 cifre (npr. "4.950" ili "1.234.567") -> tačke su
//   hiljadarske, cela vrednost je ceo broj (bez decimala);
// - inače (npr. "4950.50", "4950.5") -> JEDNA preostala tačka je i dalje decimalni separator (10b-1).
// Izvezeno (Korak mejlovi7c) - deli ISTU logiku prepoznavanja srpskog/engleskog decimalnog zapisa sa
// mejl-banke-potvrda-kursa.ts (parsiranje kursa iz odgovora banke, do 4 decimale umesto 2 ovde).
export function normalizujDecimalniZapis(tekst: string): string {
  if (tekst.includes(",")) {
    return tekst.replace(/\./g, "").replace(",", ".");
  }
  if (tekst.includes(".")) {
    const delovi = tekst.split(".");
    const sveHiljadarske = delovi.length > 1 && delovi.slice(1).every((deo) => deo.length === 3);
    if (sveHiljadarske) return delovi.join("");
  }
  return tekst;
}

// Isti stil poruka kao "Iznos mora biti broj veći od 0." (prihodi-db.ts/izracunajIznosRsd).
export function parsirajIznosRucnogUnosa(tekst: string): RezultatParsiranjaIznosa {
  const ociscen = normalizujDecimalniZapis(tekst.trim());
  if (!/^\d+(\.\d+)?$/.test(ociscen)) {
    return { ok: false, greska: "Iznos mora biti broj veći od 0." };
  }
  const [, decimale = ""] = ociscen.split(".");
  if (decimale.length > 2) {
    return { ok: false, greska: "Iznos može imati najviše 2 decimale." };
  }
  const broj = Number(ociscen);
  if (!(broj > 0)) {
    return { ok: false, greska: "Iznos mora biti broj veći od 0." };
  }
  if (broj > NAJVECI_IZNOS_DIN) {
    return {
      ok: false,
      greska: `Iznos ne može biti veći od ${NAJVECI_IZNOS_DIN.toLocaleString("sr-RS")} din.`,
    };
  }
  return { ok: true, iznosPara: Math.round(broj * 100) };
}
