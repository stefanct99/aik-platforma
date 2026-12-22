// Zajednički oblici podataka za "Prvi ulaz" deo 2 (uvoz podataka) - deli ih deterministički parser
// (parsiranje-excel-csv.ts), AI parser (parsiranje-ai.ts) i upis u bazu (uvoz-db.ts), da svi rade sa
// ISTIM oblikom kandidata bez obzira odakle je red stigao.
import { DOZVOLJENE_VALUTE } from "../prihodi-db";

// RSD dodato na spisak iz prihodi-db.ts (devizni ručni prihod) - uvoz, za razliku od ručnog unosa, MORA
// da prepozna i dinarske redove (najčešći slučaj za domaće fakture/uplate).
export const PODRZANE_VALUTE_UVOZA: readonly string[] = ["RSD", ...DOZVOLJENE_VALUTE];

export function jePodrzanaValutaUvoza(valuta: string | null): valuta is string {
  return valuta !== null && PODRZANE_VALUTE_UVOZA.includes(valuta);
}

// Kandidat za fakturu - oblik koji dele parseri PRE upisa u ImportInvoiceRow (zadatak tačka 2: "validacija
// svakog polja"). Polje je null kad nije pročitano/ne postoji u fajlu; parseError objašnjava ZAŠTO red
// ne može da se uveze takav kakav je (prikazuje se u pregledu, zadatak tačka 3).
export type KandidatFakture = {
  invoiceNumber: string | null;
  clientName: string | null;
  issueDate: Date | null;
  amount: number | null; // pare, ceo broj
  currency: string | null;
  parseError: string | null;
};

export type KandidatUplate = {
  invoiceNumber: string | null;
  clientName: string | null;
  paymentDate: Date | null;
  amount: number | null; // pare, ceo broj
  currency: string | null;
  parseError: string | null;
};

export type RezultatParsiranjaTabele = {
  fakture: KandidatFakture[];
  uplate: KandidatUplate[];
};

// Faktura mora imati klijenta, datum izdavanja, iznos i podržanu valutu da bi se smatrala kompletnom
// (broj fakture je OPCION - mnogi izvori, naročito stara knjiga prihoda, ga nemaju). Uplata mora imati
// klijenta ILI broj fakture (bar nešto za uparivanje/prikaz), datum, iznos i podržanu valutu.
export function oceniFakturu(k: Omit<KandidatFakture, "parseError">): string | null {
  if (!k.clientName?.trim()) return "Nedostaje klijent.";
  if (!k.issueDate || Number.isNaN(k.issueDate.getTime())) return "Nedostaje ili je nerazumljiv datum.";
  if (k.amount === null || !Number.isFinite(k.amount) || k.amount <= 0) return "Nedostaje ili je nerazumljiv iznos.";
  if (!jePodrzanaValutaUvoza(k.currency)) return `Valuta "${k.currency ?? ""}" nije podržana.`;
  return null;
}

export function oceniUplatu(k: Omit<KandidatUplate, "parseError">): string | null {
  if (!k.clientName?.trim() && !k.invoiceNumber?.trim()) return "Nedostaje klijent ili broj fakture.";
  if (!k.paymentDate || Number.isNaN(k.paymentDate.getTime())) return "Nedostaje ili je nerazumljiv datum uplate.";
  if (k.amount === null || !Number.isFinite(k.amount) || k.amount <= 0) return "Nedostaje ili je nerazumljiv iznos.";
  if (!jePodrzanaValutaUvoza(k.currency)) return `Valuta "${k.currency ?? ""}" nije podržana.`;
  return null;
}
