// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8/PhMb8) - server komponenta, isti princip kao
// src/app/(app)/mejlovi-banke/page.tsx (sesija pa učitavanje podataka).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ucitajPodesavanjaSlanja } from "@/lib/bank-emails-podesavanja-db";
import { PodesavanjaSlanjaEkran } from "./PodesavanjaSlanjaEkran";

export const instant = false;

export default async function PodesavanjaSlanjaPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const podaci = await ucitajPodesavanjaSlanja(session.user.id);
  if (!podaci) redirect("/pocetna");

  return <PodesavanjaSlanjaEkran podaci={podaci} />;
}
