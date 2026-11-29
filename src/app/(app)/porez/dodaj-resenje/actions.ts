"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { otpremiIProcitajResenje } from "@/lib/resenje-citanje-db";
import type { RezultatUploadaResenja } from "@/lib/tax-document-upload-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// Tanak omotač oko otpremiIProcitajResenje (src/lib/resenje-citanje-db.ts) - čita fajl iz FormData i
// poziva biblioteku (otpremanje + AI čitanje, Korak 10e-1/10e-2). Nema businessId sa klijenta (firma se
// sâma izvodi iz ulogovanog korisnika).
export async function otpremiResenjeAction(formData: FormData): Promise<RezultatUploadaResenja> {
  const korisnik = await trenutniKorisnik();

  const fajl = formData.get("fajl");
  if (!(fajl instanceof File)) {
    return { ok: false, razlog: "Nije izabran fajl." };
  }

  const bajtovi = Buffer.from(await fajl.arrayBuffer());
  return otpremiIProcitajResenje(korisnik.id, { ime: fajl.name, velicina: fajl.size, bajtovi });
}
