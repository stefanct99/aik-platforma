// Server akcije zajedničkog okvira aplikacije (zvonce, Korak 10e-13) - nisu vezane za jednu rutu, zato
// žive uz layout.tsx (isti princip kao actions.ts uz svaku rutu, samo ovde je "ruta" ceo (app) okvir).
"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { oznaciSveKaoProcitano } from "@/lib/obavestenja-db";
import { izvrsiPretragu, type RezultatPretrage } from "@/lib/pretraga";

export async function oznaciSveKaoProcitanoAction(): Promise<void> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return;
  await oznaciSveKaoProcitano(session.user.id);
}

const PRAZAN_REZULTAT: RezultatPretrage = { klijenti: [], fakture: [], uplate: [], ogranicenje: false };

export async function pretraziAction(upit: string): Promise<RezultatPretrage> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return PRAZAN_REZULTAT;
  return izvrsiPretragu(session.user.id, upit);
}
