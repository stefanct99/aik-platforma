"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser, setPrviUlazKorak } from "@/lib/business";
import {
  azurirajUkljucenostReda,
  dodajUvozniFajl,
  finalizujUbacivanje,
  potvrdiUvoz,
  ucitajUvoz,
  ukloniUvozniFajl,
  vratiUvozNaUbacivanje,
  type DodajFajlRezultat,
} from "@/lib/uvoz-podataka/uvoz-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// Svaka akcija ispod PONOVO proverava da uvoz pripada TRENUTNOJ firmi (ne samo da je korisnik prijavljen)
// - batchId dolazi sa klijenta, pa neko ko pogodi/promeni ID ne sme da dotakne tuđ uvoz.
async function biznisIUvoz(batchId: string) {
  const korisnik = await trenutniKorisnik();
  const biznis = await getBusinessForUser(korisnik.id);
  if (!biznis) throw new Error("Firma ne postoji.");
  const batch = await ucitajUvoz(biznis.id, batchId);
  if (!batch) throw new Error("Uvoz ne postoji.");
  return { korisnik, biznis, batch };
}

// revalidatePath je OVDE neophodan (ista trka kao u kalendar/actions.ts) - cacheComponents (next.config.ts)
// bez njega može da posluži KEŠIRAN render /prvi-ulaz/uvoz/pregled od PRE ove izmene kad se korisnik tamo
// vrati preko "Nazad" -> "Nastavi" (druga stranica/akcija je napravila izmenu, ne sâm pregled).

export async function dodajFajlAction(batchId: string, formData: FormData): Promise<DodajFajlRezultat> {
  await biznisIUvoz(batchId);
  const fajl = formData.get("file");
  if (!(fajl instanceof File)) return { ok: false, razlog: "Fajl nedostaje." };
  const bajtovi = Buffer.from(await fajl.arrayBuffer());
  const rezultat = await dodajUvozniFajl(batchId, fajl.name, bajtovi);
  revalidatePath("/prvi-ulaz/uvoz");
  return rezultat;
}

export async function ukloniFajlAction(batchId: string, fileId: string): Promise<void> {
  await biznisIUvoz(batchId);
  await ukloniUvozniFajl(batchId, fileId);
  revalidatePath("/prvi-ulaz/uvoz");
}

// Ubacivanje -> pregled (zadatak: redosled koraka). finalizujUbacivanje je idempotentno - siguran povratak
// na ovaj ekran ("Nazad" sa pregleda) i ponovni odlazak napred ne pravi duple duplikat-provere.
export async function nastaviNaPregledAction(batchId: string): Promise<void> {
  await biznisIUvoz(batchId);
  await finalizujUbacivanje(batchId);
  revalidatePath("/prvi-ulaz/uvoz/pregled");
  redirect("/prvi-ulaz/uvoz/pregled");
}

export async function azurirajUkljucenostRedaAction(
  batchId: string,
  tip: "faktura" | "uplata",
  rowId: string,
  included: boolean,
): Promise<void> {
  await biznisIUvoz(batchId);
  await azurirajUkljucenostReda(batchId, tip, rowId, included);
  revalidatePath("/prvi-ulaz/uvoz/pregled");
}

// Pregled -> ubacivanje ("Nazad", zadatak: "'Nazad' radi na svakom ekranu") - vraća batch na "u_toku" (vidi
// komentar na vratiUvozNaUbacivanje) PRE redirect-a, da /prvi-ulaz/uvoz ne odbaci korisnika nazad ovde.
export async function nazadNaUbacivanjeAction(batchId: string): Promise<void> {
  await biznisIUvoz(batchId);
  await vratiUvozNaUbacivanje(batchId);
  revalidatePath("/prvi-ulaz/uvoz");
  redirect("/prvi-ulaz/uvoz");
}

export type PotvrdaRezultat = { ok: true } | { ok: false; razlog: string };

// Pregled -> rezultat (zadatak tačka 4: "jedna transakcija po uvozu", "dupli klik ne sme da napravi
// dupli uvoz" - potvrdiUvoz je samo idempotentno, pa i dvostruki klik ovde bezbedno vodi na isti rezultat).
export async function potvrdiUvozAction(batchId: string): Promise<PotvrdaRezultat> {
  await biznisIUvoz(batchId);
  const rezultat = await potvrdiUvoz(batchId);
  if (!rezultat.ok) return rezultat;
  revalidatePath("/prvi-ulaz/uvoz/pregled");
  revalidatePath("/prvi-ulaz/uvoz/rezultat");
  redirect("/prvi-ulaz/uvoz/rezultat");
}

// Rezultat -> Korak 2 (zadatak: TOK "korak 1 -> ubacivanje fajlova -> pregled -> rezultat -> korak 2").
export async function nastaviNakonUvozaAction(): Promise<void> {
  const korisnik = await trenutniKorisnik();
  await setPrviUlazKorak(korisnik.id, 2);
  redirect("/prvi-ulaz/resenje");
}
