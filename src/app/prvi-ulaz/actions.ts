"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  finishPrviUlaz,
  oznaciMejloviPreskoceni,
  oznaciResenjePreskoceno,
  saveUvozPodatakaIzbor,
  setPrviUlazKorak,
} from "@/lib/business";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// Korak 1 (deo 2 - uvoz podataka, zadatak TOK): "Da, uvešću ih" vodi na uvoz (/prvi-ulaz/uvoz), "Ne,
// krećem od nule" ide DIREKTNO na Korak 2 kao ranije.
export async function sacuvajKorak1Action(uvozPodataka: boolean) {
  const korisnik = await trenutniKorisnik();
  await saveUvozPodatakaIzbor(korisnik.id, uvozPodataka);
  redirect(uvozPodataka ? "/prvi-ulaz/uvoz" : "/prvi-ulaz/resenje");
}

// Korak 2: "Dodaj rešenje" vodi na postojeći tok (src/app/(app)/porez/dodaj-resenje), "Preskačem" ide
// direktno na Korak 3 - u oba slučaja se korak pomera na 3 da se ulazna /prvi-ulaz ruta ne vrati ovde.
export async function idiNaDodajResenjeAction() {
  const korisnik = await trenutniKorisnik();
  await setPrviUlazKorak(korisnik.id, 3);
  redirect("/porez/dodaj-resenje");
}

export async function preskociKorak2Action() {
  const korisnik = await trenutniKorisnik();
  await oznaciResenjePreskoceno(korisnik.id);
  redirect("/prvi-ulaz/mejlovi");
}

// Korak 3 (poslednji): oba izbora završavaju "Prvi ulaz" (zadatak tačka 3/6 - "Završi").
export async function poveziMejloveAction() {
  const korisnik = await trenutniKorisnik();
  await finishPrviUlaz(korisnik.id);
  redirect("/mejlovi-banke");
}

export async function zavrsiBezMejlovaAction() {
  const korisnik = await trenutniKorisnik();
  await oznaciMejloviPreskoceni(korisnik.id);
  await finishPrviUlaz(korisnik.id);
  redirect("/pocetna");
}

// Poziva se direktno iz onClick (ne kroz <form action>), isti obrazac kao stari onboarding - "Nazad"
// ne čuva trenutnu formu, samo vraća na prethodni korak. Server akcije su dostupne preko sirovog HTTP
// poziva (ne samo preko TS tipa "1 | 2" na klijentu) - validacija ovde baca grešku umesto da pusti
// neispravnu vrednost do redirect-a ispod ili do setPrviUlazKorak (dodatak).
export async function vratiSeNaKorakAction(korak: number) {
  if (!Number.isInteger(korak) || korak < 1 || korak > 3) {
    throw new Error("korak mora biti ceo broj od 1 do 3.");
  }
  const korisnik = await trenutniKorisnik();
  await setPrviUlazKorak(korisnik.id, korak);
  redirect(korak === 1 ? "/prvi-ulaz/pocetak" : "/prvi-ulaz/resenje");
}
