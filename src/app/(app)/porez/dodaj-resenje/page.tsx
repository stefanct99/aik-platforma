import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { composeInboundAddress } from "@/lib/inbound-mail";
import { DodajResenjeForm } from "./DodajResenjeForm";

export const instant = false;

// Upload rešenja Poreske uprave (Korak 10e-1, frejm Rez2/Rez3) - BEZ čitanja sadržaja (10e-2) i BEZ
// upisa u TaxDecision/TaxObligation (10e-3, tek posle potvrde). Adresa za prijem mejlova (kartica "Ili
// prosledi mejlom") je VEĆ POSTOJEĆI mehanizam (isti kao src/app/(app)/podesavanja/povezivanje/page.tsx)
// - prikazuje se stvarna adresa ove firme, ne izmišljena.
export default async function DodajResenjePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const biznis = await getBusinessForUser(session.user.id);

  return (
    <DodajResenjeForm
      adresaZaPrijem={composeInboundAddress(biznis!.inboundSlug, biznis!.inboundCode)}
    />
  );
}
