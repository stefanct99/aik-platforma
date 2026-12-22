"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { trebaPreusmeravanjeNaPrviUlaz } from "@/lib/onboarding-guard";
import { otpremiIProcitajResenje, type RezultatOtpremanjaICitanja } from "@/lib/resenje-citanje-db";
import {
  potvrdiProcitanoResenje,
  zatvoriPogresnuFirmu,
  type PotvrdiRezultat,
} from "@/lib/resenje-potvrda-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// Tanak omotač oko otpremiIProcitajResenje (src/lib/resenje-citanje-db.ts) - čita fajl iz FormData i
// poziva biblioteku (otpremanje + AI čitanje, Korak 10e-1/10e-2). Nema businessId sa klijenta (firma se
// sâma izvodi iz ulogovanog korisnika).
export async function otpremiResenjeAction(formData: FormData): Promise<RezultatOtpremanjaICitanja> {
  const korisnik = await trenutniKorisnik();

  const fajl = formData.get("fajl");
  if (!(fajl instanceof File)) {
    return { tip: "greska", razlog: "Nije izabran fajl." };
  }

  const bajtovi = Buffer.from(await fajl.arrayBuffer());
  return otpremiIProcitajResenje(korisnik.id, { ime: fajl.name, velicina: fajl.size, bajtovi });
}

// "Sve je tačno, sačuvaj" (Korak 10e-3, Rez4c) - tanak omotač oko potvrdiProcitanoResenje
// (src/lib/resenje-potvrda-db.ts). NE prima vrednosti sa klijenta - samo id uploada (vlasništvo se
// provera u toj funkciji, preko ulogovanog korisnika).
export async function potvrdiResenjeAction(uploadId: string): Promise<PotvrdiRezultat> {
  const korisnik = await trenutniKorisnik();
  const rezultat = await potvrdiProcitanoResenje(korisnik.id, uploadId);
  if (rezultat.ok) {
    revalidatePath("/porez");
    // "Prvi ulaz" (onboarding deo 1/2, dodatak) - dok taj tok nije završen, uspeh ovde vodi NAZAD na
    // Korak 3 (/prvi-ulaz/mejlovi) umesto na /porez/podeseno ili /porez. Kad je "Prvi ulaz" završen,
    // ponašanje ostaje potpuno isto kao pre (Korak 10e-11 ispod).
    const biznis = await getBusinessForUser(korisnik.id);
    if (trebaPreusmeravanjeNaPrviUlaz(biznis?.prviUlazCompletedAt)) {
      redirect("/prvi-ulaz/mejlovi");
    }
    // Korak 10e-11: PRVO rešenje firme (nijedno pre ovog) vodi na ekran "Sve je podešeno" (PorOk) umesto
    // direktno na /porez - svako naredno čuvanje (nova godina, ispravka) ide kao do sada.
    redirect(rezultat.jePrvoResenje ? "/porez/podeseno" : "/porez");
  }
  return rezultat;
}

// "Učitaj drugo rešenje" (Korak 10e-4, Rez5) - zatvara upload pogrešne firme (fajl/pročitane vrednosti su
// već obrisani) i vraća klijenta na praznu zonu za prevlačenje (Rez2) - klijent samo resetuje svoje
// stanje, nema redirect-a (ista ruta).
export async function zatvoriPogresnuFirmuAction(uploadId: string): Promise<void> {
  const korisnik = await trenutniKorisnik();
  await zatvoriPogresnuFirmu(korisnik.id, uploadId);
}
