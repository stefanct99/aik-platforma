import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { composeInboundAddress } from "@/lib/inbound-mail";
import { trebaPreusmeravanjeNaPrviUlaz } from "@/lib/onboarding-guard";
import { ucitajStanjeDodajResenje } from "@/lib/resenje-potvrda-db";
import { DodajResenjeForm } from "./DodajResenjeForm";

export const instant = false;

// Upload rešenja Poreske uprave (Korak 10e-1/10e-2, frejm Rez2/Rez3), provera pročitanog (Korak 10e-3,
// Rez4c) i poređenje PIB-a (Korak 10e-4, Rez5) - BEZ upisa u TaxDecision/TaxObligation dok korisnik ne
// potvrdi. Adresa za prijem mejlova (kartica "Ili prosledi mejlom") je VEĆ POSTOJEĆI mehanizam (isti kao
// src/app/(app)/podesavanja/povezivanje/page.tsx) - prikazuje se stvarna adresa ove firme, ne izmišljena.
export default async function DodajResenjePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const biznis = await getBusinessForUser(session.user.id);
  // Korak 10e-3/10e-4: ako korisnik osveži stranicu (ili dođe direktno), ekran provere (Rez4c) ili ekran
  // pogrešne firme (Rez5) se odmah prikazuje za njegov poslednji nezatvoren fajl - umesto praznog ekrana
  // za otpremanje (zadatak).
  const pocetnoStanje = await ucitajStanjeDodajResenje(session.user.id);

  return (
    <DodajResenjeForm
      adresaZaPrijem={composeInboundAddress(biznis!.inboundSlug, biznis!.inboundCode)}
      pocetnoStanje={pocetnoStanje}
      // "Prvi ulaz" (onboarding deo 1/2, dodatak) - dok nije završen, "nazad" na ovoj stranici (Mrvice)
      // vodi na Korak 2 /prvi-ulaz/resenje umesto na /porez (isti uslov kao preusmeravanje na uspehu,
      // actions.ts - potvrdiResenjeAction).
      prviUlazNezavrsen={trebaPreusmeravanjeNaPrviUlaz(biznis!.prviUlazCompletedAt)}
    />
  );
}
