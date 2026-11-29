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
  // Neispravan format meseca, nema rešenja za tu godinu ili obaveza nedostaje - povratak na /porez.
  // Mesec koji je VEĆ U CELINI PLAĆEN se i dalje prikazuje normalno (Korak 10c-2 popravka) - ekran mora
  // da radi i tad, da se pogrešno označena uplata može poništiti.
  if (!podaci) redirect("/porez");

  return <PlacanjeMeseca mesec={mesec} podaci={podaci} />;
}
