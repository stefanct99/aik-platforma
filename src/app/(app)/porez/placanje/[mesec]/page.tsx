import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getPodaciZaPlacanje } from "@/lib/porez-placanje-db";
import { PlacanjeMeseca } from "./PlacanjeMeseca";

export const instant = false;

export default async function PlacanjePage({
  params,
}: {
  params: Promise<{ mesec: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const { mesec } = await params;
  const danas = new Date();
  const podaci = await getPodaciZaPlacanje(session.user.id, mesec, danas);
  // Neispravan format meseca, nema rešenja, obaveza nedostaje ili je mesec već plaćen u celini (zadatak:
  // "proveri da je mesec među mesecima za plaćanje... inače 404 ili povratak na /porez" - biran povratak,
  // jednoobrazno za sve ove slučajeve).
  if (!podaci) redirect("/porez");

  return <PlacanjeMeseca mesec={mesec} podaci={podaci} />;
}
