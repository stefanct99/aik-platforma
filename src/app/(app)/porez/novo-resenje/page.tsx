import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ucitajPoredjenjeIzNacrta, ucitajPoredjenjeIzUploada } from "@/lib/porez-novo-resenje-db";
import { NovoResenjeEkran } from "./NovoResenjeEkran";

export const instant = false;

// "Novo rešenje za {godina}." (Korak 10e-12, PorNov) - zaštita rute je SERVERSKA odluka (zadatak: "ne
// oslanjaj se na parametar u adresi"), ne samo "ima li ?uploadId=" u URL-u: oba izvora (upload/mejl PREKO
// ?uploadId=..., ručni unos PREKO kolačića) se PONOVO proveravaju ovde (vlasništvo, status, da je ciljna
// godina i dalje novija od najnovije sačuvane) - bez njih, redirekt na /porez.
export default async function NovoResenjePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const uploadIdSirov = (await searchParams).uploadId;
  const uploadId = typeof uploadIdSirov === "string" ? uploadIdSirov : null;

  const poredjenje = uploadId
    ? await ucitajPoredjenjeIzUploada(session.user.id, uploadId)
    : await ucitajPoredjenjeIzNacrta(session.user.id);
  if (!poredjenje) redirect("/porez");

  return <NovoResenjeEkran poredjenje={poredjenje} />;
}
