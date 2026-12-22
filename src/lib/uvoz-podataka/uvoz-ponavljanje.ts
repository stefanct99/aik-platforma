// Detekcija ponavljajućih faktura pri uvozu (zadatak tačka 5: "fakture koje se po obrascu ponavljaju,
// npr. isti klijent i iznos svakog meseca") - čista funkcija, grupiše kandidate po klijent+iznos+valuta i
// traži priblizno mesečni razmak između datuma izdavanja. NAJNOVIJI red iz svake kvalifikovane grupe se
// obeležava (isRecurringCandidate) - taj isti red, ako ostane uključen pri potvrdi, pravi PREDLOG
// ponavljajuće fakture (status "pauzirana", zadatak: "kreiraj predloge kao NEAKTIVNE") pored toga što sam
// postaje obična uvezena Invoice - bez posebne tabele za "grupe" (minimalna migracija, zadatak).
export type OsnovaZaPonavljanje = {
  clientName: string | null;
  issueDate: Date | null;
  amount: number | null;
  currency: string | null;
  parseError: string | null;
};

const NAJMANJI_RAZMAK_DANA = 27;
const NAJVECI_RAZMAK_DANA = 32;
const NAJMANJE_PONAVLJANJA = 2;

function normalizujNaziv(tekst: string | null): string {
  return (tekst ?? "").trim().toLowerCase();
}

function uDanima(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / (24 * 60 * 60 * 1000);
}

export function oznaciPonavljajuceFakture<T extends OsnovaZaPonavljanje>(kandidati: T[]): (T & { isRecurringCandidate: boolean })[] {
  const grupe = new Map<string, { indeks: number; datum: Date }[]>();

  kandidati.forEach((k, indeks) => {
    if (k.parseError || !k.clientName?.trim() || !k.issueDate || k.amount === null) return;
    const kljuc = `${normalizujNaziv(k.clientName)}|${k.amount}|${k.currency ?? ""}`;
    const niz = grupe.get(kljuc) ?? [];
    niz.push({ indeks, datum: k.issueDate });
    grupe.set(kljuc, niz);
  });

  const indeksiPonavljanja = new Set<number>();

  for (const unosi of grupe.values()) {
    if (unosi.length < NAJMANJE_PONAVLJANJA) continue;
    const sortirano = [...unosi].sort((a, b) => a.datum.getTime() - b.datum.getTime());
    const sviRazmaciMesecni = sortirano.slice(1).every((u, i) => {
      const razmak = uDanima(u.datum, sortirano[i].datum);
      return razmak >= NAJMANJI_RAZMAK_DANA && razmak <= NAJVECI_RAZMAK_DANA;
    });
    if (sviRazmaciMesecni) {
      indeksiPonavljanja.add(sortirano[sortirano.length - 1].indeks); // najnoviji red iz grupe.
    }
  }

  return kandidati.map((k, i) => ({ ...k, isRecurringCandidate: indeksiPonavljanja.has(i) }));
}
