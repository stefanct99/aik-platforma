// Mejlovi banke, Korak "Mejlovi banke 7c" ("Banka javila kurs - čitanje i potvrda jednim klikom") - čista
// logika (bez baze, bez React-a), isti princip odvajanja kao mejl-banke-odobri.ts/mejl-banke-pomoc.ts.
// Testirano u mejl-banke-potvrda-kursa.test.ts.
import { formatKursPuno } from "./bank-emails";
import { formatNovacBrojSrpski } from "./money";
import type { IstorijaStavka } from "./mejl-banke-odobri";
import { normalizujDecimalniZapis, parsirajIznosRucnogUnosa } from "./porez-resenje";

export type RezultatParsiranjaKursa = { ok: true; kurs: number } | { ok: false; greska: string };

// Kurs: ISTI princip prepoznavanja formata kao parsirajIznosRucnogUnosa (porez-resenje.ts) - zarez ILI
// tačka kao decimalni separator, tačka kao hiljadarski kad je nedvosmislena (normalizujDecimalniZapis) -
// ali do 4 decimale (zadatak tačka 2: "117,2034 / 117.2034"), ne 2 kao za dinarski iznos.
export function parsirajKursRucnogUnosa(tekst: string): RezultatParsiranjaKursa {
  const ociscen = normalizujDecimalniZapis(tekst.trim());
  if (!/^\d+(\.\d+)?$/.test(ociscen)) {
    return { ok: false, greska: "Kurs mora biti broj veći od 0." };
  }
  const [, decimale = ""] = ociscen.split(".");
  if (decimale.length > 4) {
    return { ok: false, greska: "Kurs može imati najviše 4 decimale." };
  }
  const broj = Number(ociscen);
  if (!(broj > 0)) {
    return { ok: false, greska: "Kurs mora biti broj veći od 0." };
  }
  return { ok: true, kurs: broj };
}

// Provera doslednosti (zadatak tačka 2): |fxProdatoAmount (para) x kurs - dinariPara| <= 1% dinariPara.
// fxProdatoAmount i dinariPara su u para (najmanjoj jedinici) - množenje/deljenje se poništava, provera
// radi direktno u para bez konverzije u pune jedinice.
export const GRANICA_DOSLEDNOSTI_KURSA = 0.01;

export function jeDosledanKurs(fxProdatoAmount: number, kurs: number, dinariPara: number): boolean {
  if (!(dinariPara > 0)) return false;
  return Math.abs(fxProdatoAmount * kurs - dinariPara) <= GRANICA_DOSLEDNOSTI_KURSA * dinariPara;
}

// Kombinuje čitanje (tekst koji je AI pročitao, ili null ako nije pročitao/poziv je pao) sa proverom
// doslednosti - svaki neuspeh (nije pročitano, nije se parsiralo, nije dosledno) se tretira ISTO: "nije
// pročitano" (zadatak tačka 2 - stanje Mb15, polja prazna), nikad delimičan rezultat.
export function odrediProcitaneVrednosti(ulaz: {
  kursTekst: string | null;
  dinariTekst: string | null;
  fxProdatoAmount: number;
}): { kurs: number | null; dinari: number | null } {
  if (ulaz.kursTekst == null || ulaz.dinariTekst == null) return { kurs: null, dinari: null };
  const kursR = parsirajKursRucnogUnosa(ulaz.kursTekst);
  const dinariR = parsirajIznosRucnogUnosa(ulaz.dinariTekst);
  if (!kursR.ok || !dinariR.ok) return { kurs: null, dinari: null };
  if (!jeDosledanKurs(ulaz.fxProdatoAmount, kursR.kurs, dinariR.iznosPara)) return { kurs: null, dinari: null };
  return { kurs: kursR.kurs, dinari: dinariR.iznosPara };
}

// Stanje kartice "Prodaja deviza" (zadatak tačka 3) - redosled provere je bitan: upisan kurs uvek
// pobeđuje (Mb14), zatim pročitane/dosledne vrednosti (Mb13), zatim odgovoren-ali-nepročitano (Mb15),
// na kraju još nema odgovora (postojeće "Čeka banku" iz Koraka 6d, nepromenjeno).
export type StanjeProdajeDeviza = "upisano" | "ceka_potvrdu_citano" | "ceka_potvrdu_rucno" | "ceka_banku";

export function odrediStanjeProdajeDeviza(ulaz: {
  fxKurs: number | null;
  procitaniKurs: number | null;
  procitanoDinari: number | null;
  bankaOdgovorilaAt: string | null;
}): StanjeProdajeDeviza {
  if (ulaz.fxKurs != null) return "upisano";
  if (ulaz.procitaniKurs != null && ulaz.procitanoDinari != null) return "ceka_potvrdu_citano";
  if (ulaz.bankaOdgovorilaAt != null) return "ceka_potvrdu_rucno";
  return "ceka_banku";
}

const RECENICA_CEKA_POTVRDU = "Banka je odgovorila. Pročitao sam kurs i iznos u dinarima, čekam tvoju potvrdu.";
const RECENICA_CEKA_RUCNI_UNOS = "Banka je odgovorila, ali kurs nisam uspeo da pročitam. Upiši ga ručno.";

// "Šta sam uradio" (zadatak tačka 3) - dopisuje se na stavke naloga KAD banka odgovori (uparivanje,
// mejl-banke-odgovor-banke-db.ts), jedna od dve rečenice zavisno od toga da li je čitanje uspelo.
export function recenicaBankaOdgovorilaZaNalog(procitano: { kurs: number | null; dinari: number | null }): string {
  return procitano.kurs != null && procitano.dinari != null ? RECENICA_CEKA_POTVRDU : RECENICA_CEKA_RUCNI_UNOS;
}

export function recenicaKursUpisan(kurs: number, dinariPara: number): string {
  return `Banka je odgovorila. Upisao sam kurs ${formatKursPuno(kurs)} i ${formatNovacBrojSrpski(dinariPara)} RSD koje si potvrdio.`;
}

// Zamenjuje rečenicu "čekam..." iznad sa konačnom rečenicom o upisanom kursu (zadatak tačka 3, Mb14) -
// filtrira OBE moguće "čekam" varijante (odbrana od toga koja je tačno bila prisutna), pa dodaje novu na
// kraj - rezultat je idempotentan bez obzira na to koja je varijanta ranije upisana.
export function zameniRecenicuKursUpisan(postojece: string[], kurs: number, dinariPara: number): string[] {
  const bazne = postojece.filter((s) => s !== RECENICA_CEKA_POTVRDU && s !== RECENICA_CEKA_RUCNI_UNOS);
  return [...bazne, recenicaKursUpisan(kurs, dinariPara)];
}

// Događaj "Kurs upisan" (zadatak tačka 4) - upisan u Istoriju naloga ATOMSKI zajedno sa fxKurs/
// fxDobijenoRsd/fxKursZabelezenAt (vidi bank-emails-potvrda-kursa-db.ts).
export function dogadjajKursUpisan(sada: Date): IstorijaStavka {
  return { label: "Kurs upisan", at: sada.toISOString() };
}

export type GreskePotvrdeKursa = { kurs?: string; dinari?: string; doslednost?: string };

export type RezultatValidacijePotvrde =
  | { ok: true; kurs: number; dinariPara: number }
  | { ok: false; greske: GreskePotvrdeKursa };

// Validacija forme potvrde (zadatak tačka 4): oba broja > 0 (već provereno u parserima), ista provera
// doslednosti kao pri čitanju (korisnik MOŽE ispraviti pročitane vrednosti pre potvrde) - greška
// doslednosti se prikazuje ispod OBA polja (jedna rečenica, ne duplirana po polju).
export function validirajPotvrduKursa(
  kursTekst: string,
  dinariTekst: string,
  fxProdatoAmount: number,
): RezultatValidacijePotvrde {
  const kursR = parsirajKursRucnogUnosa(kursTekst);
  const dinariR = parsirajIznosRucnogUnosa(dinariTekst);
  const greske: GreskePotvrdeKursa = {};
  if (!kursR.ok) greske.kurs = kursR.greska;
  if (!dinariR.ok) greske.dinari = dinariR.greska;
  if (!kursR.ok || !dinariR.ok) return { ok: false, greske };

  if (!jeDosledanKurs(fxProdatoAmount, kursR.kurs, dinariR.iznosPara)) {
    return { ok: false, greske: { doslednost: "Kurs i iznos u dinarima se ne slažu. Proveri oba broja." } };
  }
  return { ok: true, kurs: kursR.kurs, dinariPara: dinariR.iznosPara };
}
