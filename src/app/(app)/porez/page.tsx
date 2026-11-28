import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PageHeader } from "@/components/app-shell/PageHeader";
import { getPoreskiPregled } from "@/lib/porez-pregled-db";
import { PorezPregled } from "./PorezPregled";

export const instant = false;

export default async function PorezPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const danas = new Date();
  const pregled = await getPoreskiPregled(session.user.id, danas.getFullYear(), danas);

  return (
    <>
      <PageHeader
        naslov="Porez i rokovi"
        opis="Rešenje Poreske uprave, mesečne uplate i rokovi na jednom mestu."
      />
      <PorezPregled pregled={pregled} danas={danas} />
    </>
  );
}
