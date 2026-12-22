// Determinističko mapiranje kolona (zadatak tačka 2: "prepoznaj uobičajene nazive kolona za broj
// fakture, klijenta, datum, iznos, valutu, datum uplate") - čiste funkcije, bez biblioteke za fuzzy
// poklapanje (nepotrebno - spisak sinonima ispod pokriva uobičajene izvore, srpski i engleski).
export type KljucKolone =
  | "brojFakture"
  | "klijent"
  | "datumIzdavanja"
  | "datumUplate"
  | "datumNejasan" // "Datum"/"Date" samostalno - razrešava se tek kad se zna tip tabele (fakture/uplate).
  | "iznos"
  | "valuta";

// Normalizacija zaglavlja: mala slova, bez akcenata (č/ć/š/ž/đ -> c/c/s/z/dj), bez interpunkcije/razmaka
// na krajevima, višestruki razmaci svedeni na jedan - da "Broj Fakture", "broj_fakture", "Broj fakture:"
// i "BROJ FAKTURE" budu ISTI ključ za poređenje ispod.
function normalizuj(tekst: string): string {
  return tekst
    .trim()
    .toLowerCase()
    .replace(/[čć]/g, "c")
    .replace(/š/g, "s")
    .replace(/ž/g, "z")
    .replace(/đ/g, "dj")
    .replace(/[_.:#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Mapa je NAMERNO "sadrži" provera (ne tačno poklapanje) - "broj fakture" pogađa i "broj fakture (ulazna)"
// i sl. Redosled unutar svake grupe ide od najspecifičnijeg ka najopštijem, ali rezultat ne zavisi od
// redosleda (sve se proveravaju, bira se prva koja se poklopi po grupama ispod, grupe idu od specifičnih
// ka opštim).
const SINONIMI: Record<Exclude<KljucKolone, "datumNejasan">, readonly string[]> = {
  brojFakture: ["broj fakture", "br fakture", "broj racuna", "invoice number", "invoice no", "invoice #", "broj"],
  klijent: ["naziv klijenta", "ime klijenta", "klijent", "kupac", "customer name", "customer", "client", "company", "firma", "naziv"],
  datumIzdavanja: ["datum izdavanja", "datum fakture", "issue date", "invoice date"],
  datumUplate: ["datum uplate", "datum placanja", "datum naplate", "payment date", "paid date", "date paid"],
  iznos: ["iznos", "ukupno", "ukupan iznos", "total", "amount", "suma", "vrednost", "cena"],
  valuta: ["valuta", "currency", "cur"],
};

// Ambiguozni "Datum"/"Date" samostalno - NIJE u SINONIMI mapi gore (da ne pobedi specifičnije "datum
// uplate" pri proveri "sadrži") - proverava se tek kad nijedna gornja grupa ne pogodi.
const DATUM_NEJASAN = ["datum", "date"];

export function prepoznajKolonu(zaglavlje: string): KljucKolone | null {
  const n = normalizuj(zaglavlje);
  if (!n) return null;
  for (const kljuc of Object.keys(SINONIMI) as (keyof typeof SINONIMI)[]) {
    if (SINONIMI[kljuc].some((s) => n === s || n.includes(s))) return kljuc;
  }
  if (DATUM_NEJASAN.some((s) => n === s)) return "datumNejasan";
  return null;
}

export type TipTabele = "fakture" | "uplate";

export type MapiranaZaglavlja = {
  // indeks kolone (0-based) -> prepoznat ključ, SAMO za kolone koje su prepoznate.
  kolone: Map<number, Exclude<KljucKolone, "datumNejasan">>;
  tipTabele: TipTabele;
};

// Klasifikacija cele tabele (ne reda po red) - eksplicitno "datum uplate"/"payment date" UVEK znači
// uplate (izvod iz banke sme da ima i kolonu "broj fakture" radi uparivanja sa fakturom - to NE menja da
// je ovo tabela uplata); bez "datum uplate" kolone, prisustvo "broj fakture" (ili bilo šta drugo) znači
// fakture - podrazumevano, kad nijedan jak signal ne postoji (razumna pretpostavka, u izveštaju).
export function mapirajZaglavlja(zaglavljaReda: string[]): MapiranaZaglavlja {
  const kolone = new Map<number, Exclude<KljucKolone, "datumNejasan">>();
  const nejasniDatumi: number[] = [];

  zaglavljaReda.forEach((z, i) => {
    const kljuc = prepoznajKolonu(z);
    if (kljuc === "datumNejasan") {
      nejasniDatumi.push(i);
    } else if (kljuc) {
      kolone.set(i, kljuc);
    }
  });

  const imaDatumUplate = [...kolone.values()].includes("datumUplate");
  const tipTabele: TipTabele = imaDatumUplate ? "uplate" : "fakture";

  // Nejasan "Datum" se razrešava tek sad - fakture -> datumIzdavanja, uplate -> datumUplate (osim ako je
  // ta kolona već eksplicitno popunjena iz SINONIMI mape iznad - tad se nejasna kolona preskače, ne
  // prepisuje specifičniju).
  const ciljDatuma = tipTabele === "fakture" ? "datumIzdavanja" : "datumUplate";
  if (![...kolone.values()].includes(ciljDatuma)) {
    for (const i of nejasniDatumi) {
      kolone.set(i, ciljDatuma);
      break; // samo prva nejasna kolona - fajl sa dve "Datum" kolone je van obima (izveštaj).
    }
  }

  return { kolone, tipTabele };
}
