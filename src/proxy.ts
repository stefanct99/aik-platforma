import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { trebaPreusmeravanjeNaPrijavu } from "@/lib/auth-guard";
import { jeDozvoljenaAdminPrijava } from "@/lib/admin-dev-gate";
import { trebaPreusmeravanjeNaOnboarding, trebaPreusmeravanjeNaPocetnu } from "@/lib/onboarding-guard";
import { getBusinessForUser } from "@/lib/business";

export async function proxy(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (trebaPreusmeravanjeNaPrijavu(session, jeDozvoljenaAdminPrijava())) {
    return NextResponse.redirect(new URL("/prijava", request.url));
  }

  const biznis = await getBusinessForUser(session!.user.id);
  const putanja = request.nextUrl.pathname;
  const naOnboardingu = putanja.startsWith("/onboarding");

  if (trebaPreusmeravanjeNaOnboarding(biznis?.onboardingCompletedAt) && !naOnboardingu) {
    return NextResponse.redirect(new URL("/onboarding", request.url));
  }

  if (trebaPreusmeravanjeNaPocetnu(biznis?.onboardingCompletedAt) && naOnboardingu) {
    return NextResponse.redirect(new URL("/pocetna", request.url));
  }

  // src/app/(app)/layout.tsx ne može direktno da pročita putanju (deljen layout za sve rute) - zato se
  // ovde prosleđuje kao header, da bi mogao da izuzme /porez i /mejlovi-banke iz preusmeravanja na
  // /prvi-ulaz (videti jeDozvoljenaRutaBezPrvogUlaza). Matcher ispod zato mora da pokriva i podrute
  // tih dveju ruta (ne samo gole putanje), da bi header stigao i tamo.
  const zaglavljaZahteva = new Headers(request.headers);
  zaglavljaZahteva.set("x-pathname", putanja);
  return NextResponse.next({ request: { headers: zaglavljaZahteva } });
}

export const config = {
  matcher: [
    "/pocetna",
    "/onboarding",
    "/fakture",
    "/knjiga-prihoda",
    "/kalendar",
    "/porez",
    "/porez/:path*",
    "/mejlovi-banke",
    "/mejlovi-banke/:path*",
    "/ai",
    "/podesavanja",
    "/podesavanja/:path*",
  ],
};
