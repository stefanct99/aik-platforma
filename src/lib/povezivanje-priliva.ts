// Ručno povezivanje priliva sa fakturom (Korak 8e, frejmovi Mb20-23/PhMb20-23) - lista SVIH otvorenih
// faktura (bez filtriranja po valuti, za razliku od dosadašnjeg izbora "Poveži sa postojećom fakturom" u
// StaDaUradimKartica.tsx koji uzima samo istu valutu), poređana po podudaranju sa prilivom. Čista funkcija
// (bez baze, pozivana i iz "use client" komponente) - poklapanje pošiljaoca sa klijentom koristi ISTU
// normalizaciju imena kao automatsko povezivanje pri prijemu mejla (mejl-banke-obrada-db.ts,
// pronadjiKlijenta/pronadjiFakturu), ne novu - uvezeno iz normalizacija-naziva.ts (NE iz
// mejl-banke-obrada-db.ts, koji uvozi prisma/"pg" i ne sme da uđe u klijentski bandl).
import { normalizujNazivZaPoredjenje } from "./normalizacija-naziva";

export type PrilivZaPovezivanje = { amount: number; currency: string; posiljalac: string };

export type OtvorenaFaktura = {
  id: string;
  number: string;
  clientName: string;
  currency: string;
  amount: number; // zbir stavki (izracunajUkupno), najmanja jedinica valute fakture
  issueDate: Date;
};

export type OznakaPoklapanja = "druga-valuta" | "isti-iznos" | "isti-klijent" | null;

export type FakturaSaPoklapanjem = OtvorenaFaktura & { bodovi: number; oznaka: OznakaPoklapanja };

function istaValuta(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

// Bodovanje (zadatak tačka 2): isti klijent +4, isti iznos I ista valuta +3, druga valuta -2. Redosled:
// opadajuće po bodovima, izjednačeno - starija faktura (issueDate) prva. Oznaka (najviše jedna,
// prvenstvo): "Druga valuta" pa "Isti iznos" pa "Isti klijent", bez oznake ako nijedno ne važi.
export function rasporediFaktureZaPovezivanje(
  priliv: PrilivZaPovezivanje,
  fakture: OtvorenaFaktura[],
): FakturaSaPoklapanjem[] {
  return fakture
    .map((f) => {
      const istiKlijent = normalizujNazivZaPoredjenje(f.clientName) === normalizujNazivZaPoredjenje(priliv.posiljalac);
      const drugaValuta = !istaValuta(f.currency, priliv.currency);
      const istiIznosIValuta = !drugaValuta && f.amount === priliv.amount;

      let bodovi = 0;
      if (istiKlijent) bodovi += 4;
      if (istiIznosIValuta) bodovi += 3;
      if (drugaValuta) bodovi -= 2;

      const oznaka: OznakaPoklapanja = drugaValuta
        ? "druga-valuta"
        : istiIznosIValuta
          ? "isti-iznos"
          : istiKlijent
            ? "isti-klijent"
            : null;

      return { ...f, bodovi, oznaka };
    })
    .sort((a, b) => b.bodovi - a.bodovi || a.issueDate.getTime() - b.issueDate.getTime());
}
