"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import {
  oznaciStavkuPlacenom,
  ponistiStavkuPlacenu,
  type RezultatOznake,
} from "@/lib/porez-placanje-db";
import { postaviTrajniNalog, type RezultatNacinaPlacanja } from "@/lib/porez-nacin-placanja-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// "mesec" je uvek "YYYY-MM" (isti string kao ruta /porez/placanje/[mesec]) - raščlanjen ovde, ne u
// porez-placanje-db.ts (ta prima već razdvojene godina/mesecBroj, kao i ostatak porez-rokovi.ts sveta).
function raščlani(mesec: string): { godina: number; mesecBroj: number } {
  return { godina: Number(mesec.slice(0, 4)), mesecBroj: Number(mesec.slice(5, 7)) };
}

export async function oznaciStavkuPlacenomAction(
  obligationId: string,
  mesec: string,
): Promise<RezultatOznake> {
  const korisnik = await trenutniKorisnik();
  const { godina, mesecBroj } = raščlani(mesec);
  const rezultat = await oznaciStavkuPlacenom(korisnik.id, obligationId, godina, mesecBroj);
  revalidatePath(`/porez/placanje/${mesec}`);
  revalidatePath("/porez");
  return rezultat;
}

export async function ponistiStavkuPlacenuAction(
  obligationId: string,
  mesec: string,
): Promise<RezultatOznake> {
  const korisnik = await trenutniKorisnik();
  const { godina, mesecBroj } = raščlani(mesec);
  const rezultat = await ponistiStavkuPlacenu(korisnik.id, obligationId, godina, mesecBroj);
  revalidatePath(`/porez/placanje/${mesec}`);
  revalidatePath("/porez");
  return rezultat;
}

// "Podesio sam trajne naloge" (Korak 10d-1, tab "Trajni nalog u banci") - ne prima decisionId od
// klijenta (ništa se ne bi ni moglo falsifikovati): postaviTrajniNalog sâm izvodi rešenje iz firme
// ULOGOVANOG korisnika, za TEKUĆU godinu - isti princip kao ostatak ove datoteke.
export async function postaviTrajniNalogAction(mesec: string): Promise<RezultatNacinaPlacanja> {
  const korisnik = await trenutniKorisnik();
  const rezultat = await postaviTrajniNalog(korisnik.id, new Date());
  revalidatePath(`/porez/placanje/${mesec}`);
  revalidatePath("/porez");
  return rezultat;
}
