import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getTrenutnoResenje } from "@/lib/porez-resenje-db";
import { STAVKE_RESENJA, type VrstaStavke } from "@/lib/porez-resenje";
import { UnosIznosaForma } from "./UnosIznosaForma";

export const instant = false;

export default async function UnosIznosaPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const godina = new Date().getFullYear();
  const postojece = await getTrenutnoResenje(session.user.id, godina);

  const vrednosti = {} as Record<VrstaStavke, string>;
  for (const stavka of STAVKE_RESENJA) {
    vrednosti[stavka.vrsta] = postojece ? (postojece.iznosi[stavka.vrsta] / 100).toFixed(2) : "";
  }

  return <UnosIznosaForma initial={{ vrednosti }} />;
}
