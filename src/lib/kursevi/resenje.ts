// Korak 9h - rezervni izvor (agregator kurs.resenje.org), koristi se SAMO kad zvaničan NBS izvoz ne
// uspe (Faza 1 zaključak: brojevi se poklapaju sa NBS za isti dan, pa je bezbedan kao rezerva - ne kao
// primarni, i ne porede se, zadatak tačka 2: "NBS ima prednost, agregator se ne poredi"). Jedan poziv
// (/api/v1/rates/{datum}) vraća SVE valute za dan - isto svojstvo kao NBS izvoz (puni ceo keš dana).
import { datumZaResenjeUpit } from "./datumi";
import type { SirovaLista } from "./tipovi";

type SirovaStavkaOdgovora = {
  code: string;
  date_from: string;
  number: number;
  parity: number;
  exchange_middle?: number;
};

// listNumber/listDate su PO STAVCI (ne jedan zajednički za ceo odgovor) - agregator ume da nosi STARIJU
// listu za pojedine, ređe menjane valute (npr. BGN), videti tipovi.ts.
export function parsirajResenjeOdgovor(json: unknown): SirovaLista | null {
  if (
    typeof json !== "object" ||
    json === null ||
    !("rates" in json) ||
    !Array.isArray((json as { rates: unknown }).rates)
  ) {
    return null;
  }
  const sirovo = (json as { rates: SirovaStavkaOdgovora[] }).rates;

  const stavke: SirovaLista["stavke"] = [];
  for (const red of sirovo) {
    if (red.exchange_middle == null || !Number.isFinite(red.parity) || red.parity <= 0) continue;
    stavke.push({
      currency: red.code,
      rate: red.exchange_middle / red.parity,
      jedinica: red.parity,
      listNumber: red.number,
      listDate: new Date(`${red.date_from}T00:00:00.000Z`),
    });
  }
  if (stavke.length === 0) return null;

  return { stavke };
}

export async function preuzmiResenjeListu(dan: Date, signal: AbortSignal): Promise<SirovaLista | null> {
  const datumUpita = datumZaResenjeUpit(dan);
  try {
    const odgovor = await fetch(`https://kurs.resenje.org/api/v1/rates/${datumUpita}`, { signal });
    if (!odgovor.ok) return null;
    const json = await odgovor.json();
    return parsirajResenjeOdgovor(json);
  } catch {
    return null;
  }
}
