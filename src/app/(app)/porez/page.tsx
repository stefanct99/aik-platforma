import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { PageHeader } from "@/components/app-shell/PageHeader";
import dugmeStyles from "@/components/ui/Button.module.css";
import { IkonaPlus } from "@/components/ui/icons";
import { getPoreskiPregled, imaMejlObavestenje } from "@/lib/porez-pregled-db";
import { PorezPregled } from "./PorezPregled";

export const instant = false;

export default async function PorezPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const danas = new Date();
  const [pregled, prikaziMejlObavestenje] = await Promise.all([
    getPoreskiPregled(session.user.id, danas.getFullYear(), danas),
    imaMejlObavestenje(session.user.id),
  ]);

  return (
    <>
      <PageHeader
        naslov="Porez i rokovi"
        opis="Iznosi i rokovi za porez i doprinose."
        // Dugme u zaglavlju (zadatak tačka 1) vodi na ISTI tok kao "Dodaj novo rešenje" u kartici Rešenje
        // (/porez/unos), ne na upload (/porez/dodaj-resenje) - taj ulaz već postoji kao sopstveno veliko
        // dugme u praznom stanju (PorezPregled.tsx), zato se ovde ne ponavlja bez rešenja za prikaz.
        akcija={
          pregled ? (
            <Link href="/porez/unos" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}>
              <IkonaPlus size={18} />
              Dodaj rešenje
            </Link>
          ) : undefined
        }
      />
      <PorezPregled pregled={pregled} danas={danas} prikaziMejlObavestenje={prikaziMejlObavestenje} />
    </>
  );
}
