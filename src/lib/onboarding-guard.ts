export function trebaPreusmeravanjeNaOnboarding(
  onboardingCompletedAt: Date | null | undefined,
): boolean {
  return !onboardingCompletedAt;
}

export function trebaPreusmeravanjeNaPocetnu(
  onboardingCompletedAt: Date | null | undefined,
): boolean {
  return !!onboardingCompletedAt;
}

// "Prvi ulaz" (onboarding deo 1/2) - DRUGI, odvojeni tok (vidi prviUlaz* polja na Business), posle
// profila firme iznad a pre /pocetna. Odvojene funkcije od para iznad - ne menjaju postojeću logiku.
export function trebaPreusmeravanjeNaPrviUlaz(
  prviUlazCompletedAt: Date | null | undefined,
): boolean {
  return !prviUlazCompletedAt;
}

export function trebaPreusmeravanjeNaPocetnuIzPrvogUlaza(
  prviUlazCompletedAt: Date | null | undefined,
): boolean {
  return !!prviUlazCompletedAt;
}

// Korak 2 ("Dodaj rešenje") i korak 3 ("Poveži mejlove banke") koriste POSTOJEĆE tokove pod /porez i
// /mejlovi-banke (zadatak: "ne pravi novi") - korisnik mora moći da ih stvarno završi dok "Prvi ulaz"
// još nije kompletiran, zato su ove dve putanje izuzete iz preusmeravanja na /prvi-ulaz (videti
// src/proxy.ts - postavlja "x-pathname" da src/app/(app)/layout.tsx ovde može da proveri putanju).
export function jeDozvoljenaRutaBezPrvogUlaza(pathname: string): boolean {
  return (
    pathname.startsWith("/prvi-ulaz") ||
    pathname.startsWith("/porez") ||
    pathname.startsWith("/mejlovi-banke")
  );
}
