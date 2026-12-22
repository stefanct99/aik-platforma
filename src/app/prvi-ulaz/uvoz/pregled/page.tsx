import { redirect } from "next/navigation";
import { ucitajBiznisZaPrviUlaz } from "../../guard";
import { ucitajPoslednjiUvoz, ucitajPregled } from "@/lib/uvoz-podataka/uvoz-db";
import { PregledForm } from "./PregledForm";

export const instant = false;

// Pregled ("Evo šta sam pronašla", zadatak tačka 3) - "u_toku" (korisnik preskočio ubacivanje bez
// ijednog fajla) vraća na ubacivanje umesto da pokaže prazan pregled; "zavrsen" (uvoz je već potvrđen,
// korisnik se vratio unazad) vodi na rezultat. ucitajPoslednjiUvoz (NE ucitajIliZapocniUvoz) - ova
// stranica ne sme da napravi NOV prazan uvoz kad je poslednji već "zavrsen" (videti komentar tamo).
export default async function PrviUlazUvozPregledPage() {
  const biznis = await ucitajBiznisZaPrviUlaz();
  if (!biznis) redirect("/onboarding");

  const batch = await ucitajPoslednjiUvoz(biznis.id);
  if (!batch || batch.status === "u_toku") redirect("/prvi-ulaz/uvoz");
  if (batch.status === "zavrsen") redirect("/prvi-ulaz/uvoz/rezultat");

  const pregled = await ucitajPregled(batch.id);
  return (
    <PregledForm
      batchId={batch.id}
      fakture={pregled.fakture}
      uplate={pregled.uplate}
      ponavljaju={pregled.ponavljaju}
    />
  );
}
