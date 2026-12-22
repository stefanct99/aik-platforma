import { redirect } from "next/navigation";
import { ucitajBiznisZaPrviUlaz } from "../guard";
import { ucitajIliZapocniUvoz } from "@/lib/uvoz-podataka/uvoz-db";
import { prisma } from "@/lib/prisma";
import { UvozForm } from "./UvozForm";

export const instant = false;

// Korak "ubacivanje fajlova" (zadatak tačka 1) - batch se učitava/pravi OVDE (ne u akciji) da osvežavanje
// stranice (refresh) ne izgubi već otpremljene fajlove - isti princip kao svaki drugi korak "Prvog ulaza"
// (guard.ts: "svaki korak radi nezavisno preko svoje URL rute").
export default async function PrviUlazUvozPage() {
  const biznis = await ucitajBiznisZaPrviUlaz();
  if (!biznis) redirect("/onboarding");

  const batch = await ucitajIliZapocniUvoz(biznis.id);
  // Uvoz je već potvrđen (korisnik se vratio unazad u browseru posle potvrde) - rezultat i dalje postoji,
  // vodi ga tamo umesto da pravi NOV uvoz (ucitajIliZapocniUvoz pravi nov SAMO kad nema "u_toku"/"spremno").
  if (batch.status === "zavrsen") redirect("/prvi-ulaz/uvoz/rezultat");
  if (batch.status === "spremno") redirect("/prvi-ulaz/uvoz/pregled");

  const fajlovi = await prisma.importFile.findMany({
    where: { importBatchId: batch.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, fileName: true, sizeBytes: true, status: true, errorMessage: true },
  });

  return <UvozForm batchId={batch.id} pocetniFajlovi={fajlovi} />;
}
