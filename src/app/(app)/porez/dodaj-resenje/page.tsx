import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { composeInboundAddress } from "@/lib/inbound-mail";
import { ucitajPregledZaPotvrdu } from "@/lib/resenje-potvrda-db";
import { DodajResenjeForm } from "./DodajResenjeForm";

export const instant = false;

// Upload rešenja Poreske uprave (Korak 10e-1/10e-2, frejm Rez2/Rez3) i provera pročitanog (Korak 10e-3,
// Rez4c) - BEZ upisa u TaxDecision/TaxObligation dok korisnik ne potvrdi. Adresa za prijem mejlova
// (kartica "Ili prosledi mejlom") je VEĆ POSTOJEĆI mehanizam (isti kao
// src/app/(app)/podesavanja/povezivanje/page.tsx) - prikazuje se stvarna adresa ove firme, ne izmišljena.
export default async function DodajResenjePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const biznis = await getBusinessForUser(session.user.id);
  // Korak 10e-3: ako korisnik osveži stranicu (ili dođe direktno), ekran provere se odmah prikazuje za
  // njegov poslednji pročitani, nepotvrđen fajl - umesto praznog ekrana za otpremanje (zadatak).
  const pregled = await ucitajPregledZaPotvrdu(session.user.id);

  return (
    <DodajResenjeForm
      adresaZaPrijem={composeInboundAddress(biznis!.inboundSlug, biznis!.inboundCode)}
      pocetniPregled={pregled}
    />
  );
}
