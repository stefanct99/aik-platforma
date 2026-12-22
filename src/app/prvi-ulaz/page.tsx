import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { trebaPreusmeravanjeNaPrijavu } from "@/lib/auth-guard";
import { jeDozvoljenaAdminPrijava } from "@/lib/admin-dev-gate";
import { trebaPreusmeravanjeNaOnboarding } from "@/lib/onboarding-guard";
import { getBusinessForUser } from "@/lib/business";

// Gola ulazna ruta - preusmerava na korak gde je korisnik stao (prviUlazKorak), ili na /pocetna ako je
// "Prvi ulaz" već završen (npr. postojeći/migrirani nalozi - zadatak tačka 7).
export const instant = false;

export default async function PrviUlazPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (trebaPreusmeravanjeNaPrijavu(session, jeDozvoljenaAdminPrijava())) {
    redirect("/prijava");
  }

  const biznis = await getBusinessForUser(session!.user.id);

  if (trebaPreusmeravanjeNaOnboarding(biznis?.onboardingCompletedAt)) {
    redirect("/onboarding");
  }

  if (biznis?.prviUlazCompletedAt) {
    redirect("/pocetna");
  }

  const korak = biznis?.prviUlazKorak ?? 1;
  if (korak <= 1) redirect("/prvi-ulaz/pocetak");
  if (korak === 2) redirect("/prvi-ulaz/resenje");
  redirect("/prvi-ulaz/mejlovi");
}
