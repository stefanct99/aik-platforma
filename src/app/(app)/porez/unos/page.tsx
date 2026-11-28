import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { formatNovacPuno } from "@/lib/money";
import { getTrenutnoResenje } from "@/lib/porez-resenje-db";
import { STAVKE_RESENJA, type VrstaStavke } from "@/lib/porez-resenje";
import { UnosIznosaForma } from "./UnosIznosaForma";

export const instant = false;

export default async function UnosIznosaPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const godina = new Date().getFullYear();
  const postojece = await getTrenutnoResenje(session.user.id, godina);

  // Popunjeno polje prikazuje srpski zapis (mobilna popravka: "4.950,00", ne "4950.00") - isti
  // formatter kao svuda u aplikaciji. parsirajIznosRucnogUnosa (porez-resenje.ts) sad ume da pročita
  // ovaj format nazad (hiljadarska tačka + decimalni zarez).
  const vrednosti = {} as Record<VrstaStavke, string>;
  for (const stavka of STAVKE_RESENJA) {
    vrednosti[stavka.vrsta] = postojece
      ? formatNovacPuno(postojece.iznosi[stavka.vrsta], "RSD").replace(" din", "")
      : "";
  }

  return <UnosIznosaForma initial={{ vrednosti }} />;
}
