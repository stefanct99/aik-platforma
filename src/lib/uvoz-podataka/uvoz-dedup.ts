// Detekcija duplikata pri uvozu (zadatak tačka 3: "isti broj fakture ili isti klijent+datum+iznos") -
// čiste funkcije (bez baze - uvoz-db.ts učitava postojeće podatke i prosleđuje ih ovde). Duplikat se
// traži i prema VEĆ POSTOJEĆIM fakturama/uplatama u bazi I prema OSTALIM redovima u ISTOM uvozu (isti
// fajl otpremljen dvaput, ili ista stavka u dva različita fajla) - prvo pojavljivanje ostaje "original",
// SVAKO sledeće poklapanje (bilo sa bazom, bilo sa ranijim redom u ovom uvozu) je duplikat.
import type { KandidatFakture, KandidatUplate } from "./tipovi";

export type DuplikatRazlog = "broj_fakture" | "klijent_datum_iznos";

export type PostojecaFaktura = { number: string; clientName: string; issueDate: Date; amountIzvorno: number; currency: string };
export type PostojecaUplata = { clientName: string | null; date: Date; amount: number; currency: string };

function normalizujNaziv(tekst: string | null): string {
  return (tekst ?? "").trim().toLowerCase();
}

function isteDatume(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
}

function poklapaSeBrojFakture(a: string | null, b: string): boolean {
  const an = normalizujNaziv(a);
  return an.length > 0 && an === normalizujNaziv(b);
}

function poklapaSeKlijentDatumIznos(
  kandidat: { clientName: string | null; amount: number | null; currency: string | null },
  datumKandidata: Date | null,
  postojeci: { clientName: string | null; datum: Date; amount: number; currency: string },
): boolean {
  if (!datumKandidata || kandidat.amount === null) return false;
  if (normalizujNaziv(kandidat.clientName) !== normalizujNaziv(postojeci.clientName)) return false;
  if (!isteDatume(datumKandidata, postojeci.datum)) return false;
  if (kandidat.amount !== postojeci.amount) return false;
  return (kandidat.currency ?? "") === postojeci.currency;
}

export type OznacenKandidat<T> = T & { isDuplicate: boolean; duplicateReason: DuplikatRazlog | null };

// Generičko T (ne samo KandidatFakture) - pozivaoci iz uvoz-db.ts prosleđuju STVARNE Prisma redove
// (ImportInvoiceRow, sa "id" i ostalim kolonama) kroz istu funkciju; generik čuva ta dodatna polja u
// povratnoj vrednosti umesto da ih odseca na čisti oblik kandidata.
export function oznaciDuplikateFaktura<T extends KandidatFakture>(
  kandidati: T[],
  postojece: PostojecaFaktura[],
): OznacenKandidat<T>[] {
  const vidjeniBrojevi = new Set<string>();
  const vidjeniTrojke = new Set<string>(); // "klijent|datum|iznos|valuta"

  return kandidati.map((k) => {
    if (k.parseError) return { ...k, isDuplicate: false, duplicateReason: null };

    if (k.invoiceNumber && postojece.some((p) => poklapaSeBrojFakture(k.invoiceNumber, p.number))) {
      return { ...k, isDuplicate: true, duplicateReason: "broj_fakture" };
    }
    if (
      k.issueDate &&
      k.amount !== null &&
      postojece.some((p) =>
        poklapaSeKlijentDatumIznos(k, k.issueDate, { clientName: p.clientName, datum: p.issueDate, amount: p.amountIzvorno, currency: p.currency }),
      )
    ) {
      return { ...k, isDuplicate: true, duplicateReason: "klijent_datum_iznos" };
    }

    // Duplikat UNUTAR istog uvoza (ponovljen fajl/red) - prvo pojavljivanje ostaje original.
    if (k.invoiceNumber) {
      const kljuc = normalizujNaziv(k.invoiceNumber);
      if (vidjeniBrojevi.has(kljuc)) return { ...k, isDuplicate: true, duplicateReason: "broj_fakture" };
      vidjeniBrojevi.add(kljuc);
    }
    if (k.issueDate && k.amount !== null) {
      const kljuc = `${normalizujNaziv(k.clientName)}|${k.issueDate.toISOString().slice(0, 10)}|${k.amount}|${k.currency ?? ""}`;
      if (vidjeniTrojke.has(kljuc)) return { ...k, isDuplicate: true, duplicateReason: "klijent_datum_iznos" };
      vidjeniTrojke.add(kljuc);
    }

    return { ...k, isDuplicate: false, duplicateReason: null };
  });
}

export function oznaciDuplikateUplata<T extends KandidatUplate>(
  kandidati: T[],
  postojece: PostojecaUplata[],
): OznacenKandidat<T>[] {
  const vidjeniTrojke = new Set<string>();

  return kandidati.map((k) => {
    if (k.parseError) return { ...k, isDuplicate: false, duplicateReason: null };

    if (
      k.paymentDate &&
      k.amount !== null &&
      postojece.some((p) => poklapaSeKlijentDatumIznos(k, k.paymentDate, { clientName: p.clientName, datum: p.date, amount: p.amount, currency: p.currency }))
    ) {
      return { ...k, isDuplicate: true, duplicateReason: "klijent_datum_iznos" };
    }

    if (k.paymentDate && k.amount !== null) {
      const kljuc = `${normalizujNaziv(k.clientName)}|${k.paymentDate.toISOString().slice(0, 10)}|${k.amount}|${k.currency ?? ""}`;
      if (vidjeniTrojke.has(kljuc)) return { ...k, isDuplicate: true, duplicateReason: "klijent_datum_iznos" };
      vidjeniTrojke.add(kljuc);
    }

    return { ...k, isDuplicate: false, duplicateReason: null };
  });
}
