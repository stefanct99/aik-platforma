// Korak 9h, zadatak tačka 6 - zamena izvora u e2e okruženju preko fajla (NIKAD postavljen van e2e - videti
// scripts/e2e-server.ts), da e2e testovi nikad ne zovu pravu mrežu. Fajl (ne env promenljiva) je namerno:
// Next.js dev server (dugo trajanje punog e2e paketa, Turbopack/HMR) ume da izgubi ili ponovo primeni
// svoj environment snapshot tokom dugog procesa - potvrđeno u praksi (puni e2e paket je povremeno hvatao
// pravu NBS mrežu i pored env promenljive postavljene pri podizanju procesa). Čitanje fajla sa diska je
// sveže pri SVAKOM pozivu (bez keširanja na nivou modula) i ne zavisi ni od kakvog internog
// keširanja/snapshot-ovanja environment-a - isti rezultat za svaki zahtev, koliko god proces dugo trajao.
//
// Sadržaj fajla je JSON mapa valuta->kurs (npr. {"EUR":117.2,"USD":109.1}) - kad fajl postoji i validan je,
// getSrednjiKurs ga koristi UMESTO i NBS i agregatora (nijedan se ne zove), sa source="mock" (da keš red
// bude jasno prepoznatljiv kao test vrednost, ne stvaran NBS podatak). Valuta koje NEMA u mapi vraća null -
// to je namerno iskorišćeno u e2e testu "izvor padne" (fiksna mapa definiše SAMO neke valute, tražena
// valuta koje nema u njoj se ponaša kao da je izvor pao za nju).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SirovaLista } from "./tipovi";

// Isti fajl koji scripts/e2e-server.ts piše PRE pokretanja next dev (.playwright/ je već van gita, isti
// obrazac kao .e2e-creds.json). Putanja je relativna na process.cwd() (koren projekta i za next dev i za
// Playwright/testove).
const MOCK_FAJL = join(".playwright", ".kurs-izvor-mock.json");

// NODE_ENV !== "production" je dodatna brana (isti obrazac kao FAKE_MEJL_BANKE_CITANJE u mail.ts) - čak i
// da ovaj fajl greškom završi prisutan u produkcionom okruženju, ignoriše se, nikad se ne koristi lažan
// kurs umesto NBS/resenje. Čista funkcija (bez I/O) - testabilna direktno (mock.test.ts), bez diranja
// pravog mock fajla ili NODE_ENV (koji dele proces sa, npr., paralelnim e2e paketom).
export function trebaIgnorisatiMock(nodeEnv: string | undefined): boolean {
  return nodeEnv === "production";
}

function procitajMockSirovo(): string | undefined {
  if (trebaIgnorisatiMock(process.env.NODE_ENV)) return undefined;
  try {
    return readFileSync(MOCK_FAJL, "utf-8");
  } catch {
    return undefined;
  }
}

export function jeMockAktivan(): boolean {
  return procitajMockSirovo() !== undefined;
}

// Drugi parametar postoji samo radi testova (mock.test.ts) - omogućava proveru parsiranja bez oslanjanja
// na fajl-sistem, pošto se van testova UVEK čita sveže sa diska (podrazumevano).
export function ucitajMockListu(dan: Date, sirovoZaTest = procitajMockSirovo()): SirovaLista | null {
  const sirovo = sirovoZaTest;
  if (!sirovo) return null;

  let mapa: unknown;
  try {
    mapa = JSON.parse(sirovo);
  } catch {
    return null;
  }
  if (typeof mapa !== "object" || mapa === null) return null;

  const stavke: SirovaLista["stavke"] = [];
  for (const [valuta, kurs] of Object.entries(mapa as Record<string, unknown>)) {
    if (typeof kurs !== "number" || !Number.isFinite(kurs) || kurs <= 0) continue;
    stavke.push({ currency: valuta, rate: kurs, jedinica: 1, listNumber: 1, listDate: dan });
  }
  if (stavke.length === 0) return null;

  return { stavke };
}
