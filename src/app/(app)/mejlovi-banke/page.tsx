// Mejlovi banke (Korak "Mejlovi banke 1", Mb1/Mb2/PhMb1/PhMb2) - server komponenta, filter ide kroz URL
// (searchParams), isti princip kao Kalendar (zadatak tačka 2 - "Filter ide kroz URL parametar").
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { brojeviPoFilteru, filterZaStatus, parsirajMejloviFilter } from "@/lib/bank-emails";
import { ucitajListuMejlova, ucitajVremePoslednjegMejla } from "@/lib/bank-emails-db";
import { ucitajOdlukuAutoSend } from "@/lib/bank-emails-podesavanja-db";
import { MejloviBankeEkran } from "./MejloviBankeEkran";

export const instant = false;

export default async function MejloviBankePage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { filter } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const aktivanFilter = parsirajMejloviFilter(filter);
  const sada = new Date();

  const [lista, poslednjiMejl, odluka] = await Promise.all([
    ucitajListuMejlova(session.user.id),
    ucitajVremePoslednjegMejla(session.user.id),
    ucitajOdlukuAutoSend(session.user.id),
  ]);
  if (!lista) redirect("/pocetna");

  const brojevi = brojeviPoFilteru(lista.mejlovi.map((m) => m.status));
  const mejloviFiltrirani =
    aktivanFilter === "sve" ? lista.mejlovi : lista.mejlovi.filter((m) => filterZaStatus(m.status) === aktivanFilter);

  return (
    <MejloviBankeEkran
      adresa={lista.adresa}
      mejlovi={mejloviFiltrirani}
      praznoUkupno={lista.mejlovi.length === 0}
      poslednjiMejl={poslednjiMejl}
      aktivanFilter={aktivanFilter}
      brojevi={brojevi}
      sada={sada}
      prikaziOdlukuProzor={odluka?.prikaziProzor ?? false}
    />
  );
}
