import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ucitajBiznisZaPrviUlaz } from "../../guard";
import { ucitajPoslednjiUvoz, ucitajRezultat } from "@/lib/uvoz-podataka/uvoz-db";
import { RezultatView } from "./RezultatView";

export const instant = false;

// Rezultat "Uvezeno" (zadatak tačka 6) - "u_toku"/"spremno" (uvoz još nije potvrđen) vraćaju na
// odgovarajući prethodni ekran umesto praznog/netačnog rezultata.
export default async function PrviUlazUvozRezultatPage() {
  const biznis = await ucitajBiznisZaPrviUlaz();
  if (!biznis) redirect("/onboarding");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const batch = await ucitajPoslednjiUvoz(biznis.id);
  if (!batch || batch.status === "u_toku") redirect("/prvi-ulaz/uvoz");
  if (batch.status === "spremno") redirect("/prvi-ulaz/uvoz/pregled");

  const rezultat = await ucitajRezultat(session.user.id, batch.id, new Date());
  return <RezultatView rezultat={rezultat} />;
}
