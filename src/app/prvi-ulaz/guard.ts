import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { trebaPreusmeravanjeNaPrijavu } from "@/lib/auth-guard";
import { jeDozvoljenaAdminPrijava } from "@/lib/admin-dev-gate";
import { trebaPreusmeravanjeNaOnboarding } from "@/lib/onboarding-guard";
import { getBusinessForUser } from "@/lib/business";

// Zajednička provera za sva 3 koraka "Prvog ulaza": sesija, stari onboarding (profil firme) završen,
// "Prvi ulaz" još nije završen (ako jeste - npr. korisnik se vratio unazad u browseru - ide na
// /pocetna). Svaki korak ima svoju URL rutu (zadatak tačka 5) i radi nezavisno od prviUlazKorak -
// osvežavanje ostaje na istom koraku jer taj koji je URL otvorio prosto renderuje svoj sadržaj.
export async function ucitajBiznisZaPrviUlaz() {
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

  return biznis;
}
