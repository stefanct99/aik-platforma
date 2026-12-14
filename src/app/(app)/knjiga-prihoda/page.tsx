import { headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getPrihodiZaKorisnika } from "@/lib/prihodi-db";
import { getClientsForUser } from "@/lib/clients";
import { getBusinessForUser } from "@/lib/business";
import { popuniKurseveKojiNedostaju } from "@/lib/kursevi";
import { pocetakDanaUtc } from "@/lib/datum";
import { KnjigaPrihodaTab } from "./KnjigaPrihodaTab";

export const instant = false;

export default async function KnjigaPrihodaPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  // Korak 9h (zadatak tačka 5, "na otvaranju Knjige prihoda") - after() (Next 16): stranica se renderuje
  // SA trenutnim stanjem (bez čekanja), dopuna se pokreće tek POŠTO je odgovor poslat. Namerno NE blokira
  // render - do 20 redova x do 2 izvora x 8s timeout bi u najgorem slučaju (oba izvora nedostupna) moglo
  // da potraje i nekoliko minuta da je ostalo na await-u pre renderovanja. Dopunjeni kurs se vidi tek na
  // sledećem osvežavanju stranice (prihvatljivo - "best effort", zadatak tačka 5).
  const biznis = await getBusinessForUser(session.user.id);
  if (biznis) {
    const businessId = biznis.id;
    after(() => popuniKurseveKojiNedostaju(businessId).catch(() => {}));
  }

  const danas = pocetakDanaUtc();
  const [redovi, klijenti] = await Promise.all([
    getPrihodiZaKorisnika(session.user.id, danas),
    getClientsForUser(session.user.id),
  ]);

  return (
    <KnjigaPrihodaTab
      redovi={redovi}
      klijenti={klijenti.map((k) => ({ id: k.id, name: k.name }))}
      danasIso={danas.toISOString()}
    />
  );
}
