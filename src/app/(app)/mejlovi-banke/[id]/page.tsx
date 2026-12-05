// Detalj mejla banke (Korak "Mejlovi banke 1", Mb3/Mb10/Mb11/PhMb3) - server komponenta, isti princip kao
// /fakture/[id] (notFound za tuđ/nepostojeć id - ucitajDetaljMejla već skraćuje po businessId).
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { odrediPrikazDetalja } from "@/lib/bank-emails";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { DetaljMejlaEkran } from "../DetaljMejlaEkran";

export const instant = false;

export default async function MejlBankeDetaljPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const mejl = await ucitajDetaljMejla(session.user.id, id);
  if (!mejl) notFound();

  const prikaz = odrediPrikazDetalja(mejl.status, mejl.fxProdatoAmount);

  return <DetaljMejlaEkran mejl={mejl} prikaz={prikaz} sada={new Date()} />;
}
