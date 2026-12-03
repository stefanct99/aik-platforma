"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { primeniNacrtNovogResenja, type PrimeniNacrtaRezultat } from "@/lib/porez-novo-resenje-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// "Primeni nove iznose" za NACRT ručnog unosa (kolačić) - za upload/mejl granu se ponovo koristi POSTOJEĆA
// potvrdiResenjeAction (dodaj-resenje/actions.ts), nema potrebe za drugom putanjom čuvanja. Rezultat
// (jePrvoResenje) uvek biva false ovde (firma već ima bar jedno rešenje - inače ne bi postojala "novija
// godina" da se poredi), ali se isti obrazac zadržava radi doslednosti sa ostalim akcijama čuvanja.
export async function primeniNacrtNovogResenjaAction(): Promise<PrimeniNacrtaRezultat> {
  const korisnik = await trenutniKorisnik();
  const rezultat = await primeniNacrtNovogResenja(korisnik.id);
  if (rezultat.ok) {
    revalidatePath("/porez");
    redirect(rezultat.jePrvoResenje ? "/porez/podeseno" : "/porez");
  }
  return rezultat;
}
