// Server akcije za panel "Prilagodi početnu" (Korak Početna v2) - isti obrazac kao
// src/app/(app)/actions.ts (zvonce): proverava sesiju, pa poziva -db.ts sloj.
"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { sacuvajRasporedPocetne } from "@/lib/pocetna-raspored-db";
import { ucitajIzSacuvanog, type SekcijaRasporeda } from "@/lib/pocetna-raspored";

export async function sacuvajRasporedPocetneAction(sekcije: SekcijaRasporeda[]): Promise<void> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return;
  // ucitajIzSacuvanog ovde čisti ulaz od klijenta (nepoznati id-jevi, duplikati, nedostajuće sekcije) pre
  // upisa - isti princip kao svaka druga server akcija koja ne veruje slepo telu poziva. "Vrati na
  // početno" u panelu NE poziva posebnu akciju - samo menja lokalni nacrt; podrazumevani raspored se
  // upisuje na server tek kad korisnik klikne "Sačuvaj" (ista ova akcija, sa podrazumevanim nizom).
  await sacuvajRasporedPocetne(session.user.id, ucitajIzSacuvanog(sekcije));
}
