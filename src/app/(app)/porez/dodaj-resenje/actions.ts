"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { otpremiResenje, type RezultatUploadaResenja } from "@/lib/tax-document-upload-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// Tanak omotač oko otpremiResenje (src/lib/tax-document-upload-db.ts) - čita fajl iz FormData i poziva
// biblioteku. Nema businessId sa klijenta (otpremiResenje sâm izvodi firmu iz ulogovanog korisnika).
export async function otpremiResenjeAction(formData: FormData): Promise<RezultatUploadaResenja> {
  const korisnik = await trenutniKorisnik();

  const fajl = formData.get("fajl");
  if (!(fajl instanceof File)) {
    return { ok: false, razlog: "Nije izabran fajl." };
  }

  const bajtovi = Buffer.from(await fajl.arrayBuffer());
  return otpremiResenje(korisnik.id, { ime: fajl.name, velicina: fajl.size, bajtovi });
}
