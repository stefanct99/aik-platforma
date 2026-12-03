// Kalendar (Korak 10f-1, spec 7.11, Kl1/Kl3/Kl9) - server komponenta, čita mesec/pogled/filter iz URL-a
// (searchParams), ne iz klijentskog stanja - navigacija meseca/čipovi/prebacivanje Mesec|Lista su obični
// <Link>, isti princip kao ostatak aplikacije (DodajResenjeForm.tsx, PorezPregled.tsx). Nema "use client"
// komponente u ovom koraku (nema interakcije van navigacije - zadatak tačka 6).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ucitajPodatkeMeseca, ucitajListuDogadjaja } from "@/lib/kalendar-db";
import { KalendarEkran, type Pogled, type ListaFilter } from "./KalendarEkran";

export const instant = false;

function parsirajMesec(mesecParam: string | undefined, danas: Date): { godina: number; mesecIndeks: number } {
  const poklapanje = mesecParam ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mesecParam) : null;
  if (!poklapanje) return { godina: danas.getFullYear(), mesecIndeks: danas.getMonth() };
  return { godina: Number(poklapanje[1]), mesecIndeks: Number(poklapanje[2]) - 1 };
}

function parsirajPogled(pogledParam: string | undefined): Pogled {
  return pogledParam === "lista" || pogledParam === "godina" ? pogledParam : "mesec";
}

function parsirajListaFilter(filterParam: string | undefined): ListaFilter {
  return filterParam === "drzava" || filterParam === "fakture" || filterParam === "kasne" ? filterParam : "svi";
}

export default async function KalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ mesec?: string; pogled?: string; filter?: string }>;
}) {
  const { mesec, pogled, filter } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const danas = new Date();
  const { godina, mesecIndeks } = parsirajMesec(mesec, danas);
  const pogledVrednost = parsirajPogled(pogled);

  // Lista (ispravka 10f-1) je nezavisna od "mesec" parametra (kasne fakture + narednih 60 dana) - čita se
  // samo kad JESTE prikazana (oba uređaja - Desktop/Telefon - su u DOM-u istovremeno, CSS bira koji se
  // vidi, pa oba traže ove podatke kad je pogled "lista").
  const [podaci, listaDogadjaji] = await Promise.all([
    ucitajPodatkeMeseca(session.user.id, godina, mesecIndeks, danas),
    pogledVrednost === "lista" ? ucitajListuDogadjaja(session.user.id, danas) : Promise.resolve([]),
  ]);
  if (!podaci) redirect("/pocetna");

  return (
    <KalendarEkran
      podaci={podaci}
      danas={danas}
      pogled={pogledVrednost}
      listaFilter={parsirajListaFilter(filter)}
      listaDogadjaji={listaDogadjaji ?? []}
    />
  );
}
