// Mejlovi banke, Korak 9j ("Podesi u banci", Mb32/PhMb32) - server komponenta, isti princip kao
// src/app/(app)/mejlovi-banke/page.tsx (sesija pa firma pa adresa).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { composeInboundAddress } from "@/lib/inbound-mail";
import { PodesiUBankiDesktop } from "./PodesiUBankiDesktop";
import { PodesiUBankiTelefon } from "./PodesiUBankiTelefon";

export const instant = false;

export default async function PodesiUBankiPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) redirect("/pocetna");

  const adresa = composeInboundAddress(biznis.inboundSlug, biznis.inboundCode);

  return (
    <>
      <PodesiUBankiDesktop adresa={adresa} />
      <PodesiUBankiTelefon adresa={adresa} />
    </>
  );
}
