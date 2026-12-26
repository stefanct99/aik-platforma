"use server";

// AI knjigovođa, Korak 3 od 3 (ekran) - server akcije za bočnu listu razgovora (zadatak tačka 4): sve tri
// funkcije ispod samo tanko omotavaju src/lib/ai-razgovori-db.ts, koje već samo filtrira po
// getBusinessForUser(userId) + userId (vidi komentar na vrhu tog fajla) - svaki razgovor se čita/briše
// SAMO ako pripada ulogovanom korisniku i njegovoj firmi, isti princip kao trenutniKorisnik() u ostatku
// projekta (npr. src/app/(app)/fakture/actions.ts). Slanje poruke/strimovanje NIJE ovde - to ostaje na
// POST /api/ai-knjigovodja/poruka (Korak 2), jer Server Action ne može da strimuje SSE odgovor.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import {
  listaRazgovora,
  citajRazgovor,
  obrisiRazgovor,
  type AiRazgovorRed,
  type AiRazgovorSaPorukama,
} from "@/lib/ai-razgovori-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

export async function listaRazgovoraAction(): Promise<AiRazgovorRed[]> {
  const korisnik = await trenutniKorisnik();
  return listaRazgovora(korisnik.id);
}

export async function otvoriRazgovorAction(razgovorId: string): Promise<AiRazgovorSaPorukama | null> {
  const korisnik = await trenutniKorisnik();
  return citajRazgovor(korisnik.id, razgovorId);
}

export type ObrisiRazgovorStanje = { greska: string | null; obrisano: boolean };

export async function obrisiRazgovorAction(
  razgovorId: string,
  _prethodnoStanje: ObrisiRazgovorStanje,
  _formData: FormData,
): Promise<ObrisiRazgovorStanje> {
  // Oba parametra postoje samo zbog oblika koji useActionState zahteva (forma nema polja za ovu akciju).
  void _prethodnoStanje;
  void _formData;
  const korisnik = await trenutniKorisnik();
  const rezultat = await obrisiRazgovor(korisnik.id, razgovorId);
  if (!rezultat.ok) return { greska: rezultat.razlog, obrisano: false };

  revalidatePath("/ai");
  return { greska: null, obrisano: true };
}
