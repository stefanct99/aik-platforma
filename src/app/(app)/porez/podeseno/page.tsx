// "Sve je podešeno" (Korak 10e-11, PorOk) - prikazuje se SAMO posle PRVOG čuvanja rešenja firme
// (redirect iz dodaj-resenje/actions.ts i unos/actions.ts). Ruta se NE oslanja na parametar iz adrese -
// server ovde SAM proverava da li firma uopšte ima potvrđeno rešenje (ucitajStanjePodeseno), bez obzira
// da li je "prvo" u tom trenutku ili ne (osvežavanje stranice ostaje na ovom ekranu dok korisnik ne ode
// dalje, zadatak) - bez rešenja uopšte, redirect na /porez.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ucitajStanjePodeseno } from "@/lib/porez-pregled-db";
import { PorezPodeseno } from "./PorezPodeseno";

export const instant = false;

export default async function PorezPodesenoPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const pregled = await ucitajStanjePodeseno(session.user.id, new Date());
  if (!pregled) redirect("/porez");

  return <PorezPodeseno pregled={pregled} />;
}
