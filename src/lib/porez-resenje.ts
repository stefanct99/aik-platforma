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

// Zaštita od očigledne greške u kucanju (zadatak: "razuman gornji limit"), NIJE pravno/poresko
// ograničenje - nijedna mesečna stavka paušalnog poreza razumno ne prelazi ovaj iznos.
const NAJVECI_IZNOS_DIN = 10_000_000;

export type RezultatParsiranjaIznosa =
  | { ok: true; iznosPara: number }
  | { ok: false; greska: string };

// Isti stil poruka kao "Iznos mora biti broj veći od 0." (prihodi-db.ts/izracunajIznosRsd).
export function parsirajIznosRucnogUnosa(tekst: string): RezultatParsiranjaIznosa {
  const ociscen = tekst.trim().replace(",", ".");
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
