// Mejlovi banke, Korak 9j ("Automatsko prosleđivanje", Mb33/Mb34/Mb35) - server komponenta, isti princip
// kao .../podesi-u-banci/page.tsx. Početni kod se učitava OVDE (server) da ekran ne treperi "Čekam kod od
// Gmaila" ako kod već postoji - klijentska komponenta ga posle toga periodično osvežava (gmail-potvrda rutu).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { ucitajGmailPotvrdniKod } from "@/lib/gmail-prosledjivanje-db";
import { composeInboundAddress } from "@/lib/inbound-mail";
import { ProsledjivanjeEkran } from "./ProsledjivanjeEkran";

export const instant = false;

export default async function ProsledjivanjePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) redirect("/pocetna");

  const adresa = composeInboundAddress(biznis.inboundSlug, biznis.inboundCode);
  const pocetniKod = await ucitajGmailPotvrdniKod(session.user.id, new Date());

  return <ProsledjivanjeEkran adresa={adresa} pocetniKod={pocetniKod?.kod ?? null} />;
}
