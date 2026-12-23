import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAccountsForUser } from "@/lib/bank-accounts";
import { getBusinessForUser } from "@/lib/business";
import type { RezimUpisivanjaPrihoda } from "@/lib/business";
import { SettingsPageHeader } from "@/components/settings/SettingsPageHeader";
import { RacuniTab } from "./RacuniTab";

export const instant = false;

export default async function RacuniPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const [racuni, biznis] = await Promise.all([
    getAccountsForUser(session.user.id),
    getBusinessForUser(session.user.id),
  ]);
  if (!biznis) redirect("/prijava");

  return (
    <>
      {/* "Prihod na čekanju" (zadatak, frejm PnR1/PnR2): opis stranice ažuriran na frejmov tekst - stari
          opis ("Na fakturama se prikazuje...") je i dalje tačan, ali frejm ga menja da pomene i novu
          karticu ispod (zadatak: frejm pobeđuje). */}
      <SettingsPageHeader
        naslov="Računi"
        opis="Dinarski i devizni računi i kada se prihod upisuje."
      />
      <RacuniTab racuni={racuni} prihodUpisivanjeMode={biznis.prihodUpisivanjeMode as RezimUpisivanjaPrihoda} />
    </>
  );
}
