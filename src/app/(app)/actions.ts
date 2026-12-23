// Server akcije zajedničkog okvira aplikacije (zvonce, Korak 10e-13) - nisu vezane za jednu rutu, zato
// žive uz layout.tsx (isti princip kao actions.ts uz svaku rutu, samo ovde je "ruta" ceo (app) okvir).
"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { oznaciSveKaoProcitano } from "@/lib/obavestenja-db";
import { izvrsiPretragu, type RezultatPretrage } from "@/lib/pretraga";
import { parseDatumSrpski } from "@/lib/datum";
import {
  pregledPotvrdeUplate,
  potvrdiUplatu,
  type PregledPotvrdeUplate,
  type PotvrdaUplateRezultat,
} from "@/lib/prihod-na-cekanju-db";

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

// "Prihod na čekanju" (zadatak) - deljeni dijalog "Stigla je uplata?" (PotvrdiUplataDialog.tsx), radi sa
// bilo koje stranice (Početna, zvonce, Knjiga prihoda) - zato ovde, uz ostale akcije zajedničkog okvira,
// ne u actions.ts jedne rute. datumUplate stiže kao srpski tekst ("dd.mm.gggg.", isti obrazac kao
// OznaciPlacenomDialog/Polje) - parsira se OVDE, server-side, nikad se klijentu ne veruje gotov Date.
export async function pregledPotvrdeUplateAction(
  incomeId: string,
  datumUplateTekst: string,
): Promise<PregledPotvrdeUplate> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, razlog: "Niste prijavljeni." };
  const datum = parseDatumSrpski(datumUplateTekst);
  if (!datum) return { ok: false, razlog: "Unesi ispravan datum uplate." };
  return pregledPotvrdeUplate(session.user.id, incomeId, datum);
}

export async function potvrdiUplatuAction(
  incomeId: string,
  datumUplateTekst: string,
): Promise<PotvrdaUplateRezultat> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, razlog: "Niste prijavljeni." };
  const datum = parseDatumSrpski(datumUplateTekst);
  if (!datum) return { ok: false, razlog: "Unesi ispravan datum uplate." };
  return potvrdiUplatu(session.user.id, incomeId, datum);
}
