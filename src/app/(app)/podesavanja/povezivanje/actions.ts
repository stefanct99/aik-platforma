"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { regenerateCalendarToken, setCalendarSyncEnabled } from "@/lib/business";
import {
  pregledajPonistavanjeUvoza,
  izvrsiPonistavanjeUvoza,
  type PregledPonistavanjaUvoza,
  type RezultatPonistavanjaUvoza,
} from "@/lib/uvoz-podataka/uvoz-ponisti";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

export async function generisiNoviKalendarTokenAction() {
  const korisnik = await trenutniKorisnik();
  const biznis = await regenerateCalendarToken(korisnik.id);
  return biznis.calendarToken;
}

export async function promeniKalendarSinhronizacijuAction(ukljuceno: boolean) {
  const korisnik = await trenutniKorisnik();
  await setCalendarSyncEnabled(korisnik.id, ukljuceno);
}

export async function pregledajPonistavanjeUvozaAction(importBatchId: string): Promise<PregledPonistavanjaUvoza> {
  const korisnik = await trenutniKorisnik();
  return pregledajPonistavanjeUvoza(korisnik.id, importBatchId);
}

// Posle uspešnog poništaja osvežava SVE ekrane na koje uvoz utiče (zadatak tačka 5): fakture, ponavljajuće,
// knjigu prihoda (uplate/limit) i Početnu (limit, "Čeka tebe", "Počni ovde" sve žive na /pocetna).
export async function izvrsiPonistavanjeUvozaAction(importBatchId: string): Promise<RezultatPonistavanjaUvoza> {
  const korisnik = await trenutniKorisnik();
  const rezultat = await izvrsiPonistavanjeUvoza(korisnik.id, importBatchId);
  if (rezultat.ok) {
    revalidatePath("/podesavanja/povezivanje");
    revalidatePath("/fakture");
    revalidatePath("/fakture/ponavljajuce");
    revalidatePath("/knjiga-prihoda");
    revalidatePath("/pocetna");
  }
  return rezultat;
}
