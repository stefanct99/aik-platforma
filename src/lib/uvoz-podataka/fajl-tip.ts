// Prepoznavanje tipa fajla za uvoz podataka (zadatak tačka 1: "Tip se proverava po sadržaju, ne samo po
// nastavku") - ODVOJENO od src/lib/file-type.ts (taj prepoznaje samo pdf/jpg/png za rešenje/mejlove
// banke, drugačiji skup tipova - ne menja se, da se ne rizikuju postojeći pozivaoci).
export type TipUvoznogFajla = "xlsx" | "csv" | "pdf";

export type RezultatTipaUvoznogFajla = { ok: true; tip: TipUvoznogFajla } | { ok: false; razlog: string };

const PORUKA_NEPODRZAN_TIP = "Fajl mora biti Excel (.xlsx), CSV ili PDF.";

// Excel (.xlsx) je ZIP arhiva - magični bajtovi "PK" (0x50 0x4B) pa 0x03/0x05/0x07 (lokalni zapis/prazna
// arhiva/razdvojena arhiva - sva tri su validni ZIP potpisi). CSV nema magične bajtove (čist tekst) -
// prepoznaje se kao "izgleda kao tekst sa razdvajačima" TEK pošto PDF i XLSX budu isključeni ispod.
export function prepoznajTipUvoznogFajla(bajtovi: Buffer): RezultatTipaUvoznogFajla {
  if (bajtovi.length >= 5 && bajtovi.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { ok: true, tip: "pdf" };
  }
  if (bajtovi.length >= 4 && bajtovi[0] === 0x50 && bajtovi[1] === 0x4b && [0x03, 0x05, 0x07].includes(bajtovi[2])) {
    return { ok: true, tip: "xlsx" };
  }
  if (izgledaKaoCsv(bajtovi)) {
    return { ok: true, tip: "csv" };
  }
  return { ok: false, razlog: PORUKA_NEPODRZAN_TIP };
}

// Heuristika za CSV (nema magičnih bajtova): prvih 8KB mora biti validan UTF-8 tekst BEZ NUL bajtova
// (isključuje binarne fajlove koji nisu PDF/XLSX - npr. slika, Word dokument) I prva nepraznа linija mora
// sadržati bar jedan uobičajeni razdvajač kolona (zarez, tačka-zapeta ili tabulator).
function izgledaKaoCsv(bajtovi: Buffer): boolean {
  const uzorak = bajtovi.subarray(0, 8192);
  if (uzorak.includes(0)) return false;
  let tekst: string;
  try {
    tekst = new TextDecoder("utf-8", { fatal: true }).decode(uzorak);
  } catch {
    return false;
  }
  const prvaLinija = tekst.split(/\r?\n/).find((l) => l.trim().length > 0);
  if (!prvaLinija) return false;
  return /[,;\t]/.test(prvaLinija);
}
