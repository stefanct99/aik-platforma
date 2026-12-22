import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { trebaPreusmeravanjeNaPrijavu } from "@/lib/auth-guard";
import { jeDozvoljenaAdminPrijava } from "@/lib/admin-dev-gate";
import {
  trebaPreusmeravanjeNaOnboarding,
  trebaPreusmeravanjeNaPrviUlaz,
  jeDozvoljenaRutaBezPrvogUlaza,
} from "@/lib/onboarding-guard";
import { getBusinessForUser } from "@/lib/business";
import { isValidTema } from "@/lib/theme";
import { ucitajObavestenjaZaZvonce } from "@/lib/obavestenja-db";
import { formatRelativnoVreme } from "@/lib/obavestenja-vreme";
import { ucitajBrojCekaOdobrenje } from "@/lib/bank-emails-db";
import { AppShell } from "@/components/app-shell/AppShell";

// Zavisi od sesije (headers()), ne može da se unapred generiše statički.
export const instant = false;

// Zajednički okvir (Korak 4) za sve ekrane prijavljenih korisnika sa završenim onboardingom: isti
// zaštitni kod kao ranije u svakoj stranici posebno (/pocetna, /onboarding), sad na jednom mestu.
export default async function AppLayout({ children }: { children: ReactNode }) {
  const zaglavlja = await headers();
  const session = await auth.api.getSession({ headers: zaglavlja });

  if (trebaPreusmeravanjeNaPrijavu(session, jeDozvoljenaAdminPrijava())) {
    redirect("/prijava");
  }

  const biznis = await getBusinessForUser(session!.user.id);

  if (trebaPreusmeravanjeNaOnboarding(biznis?.onboardingCompletedAt)) {
    redirect("/onboarding");
  }

  // "Prvi ulaz" (onboarding deo 1/2) - drugi tok, posle profila firme a pre /pocetna. /porez i
  // /mejlovi-banke su izuzeti (koraci 2/3 vode korisnika tamo, postojećim tokovima) - putanja dolazi
  // kao header iz src/proxy.ts jer ovaj deljeni layout inače nema pristup trenutnoj putanji.
  const putanja = zaglavlja.get("x-pathname") ?? "";
  if (
    trebaPreusmeravanjeNaPrviUlaz(biznis?.prviUlazCompletedAt) &&
    !jeDozvoljenaRutaBezPrvogUlaza(putanja)
  ) {
    redirect("/prvi-ulaz");
  }

  const tema = session!.user.theme;
  // Korak 10e-13: podsetnici za rok poreza se (iz)generišu i učitavaju OVDE, jednom po zahtevu (zadatak:
  // "pozivaj je kad korisnik otvori aplikaciju... bez usporavanja stranice") - isti nivo kao
  // getBusinessForUser iznad, deli se kroz ceo okvir (zvonce je u TopBar-u, prikazuje se na svakom
  // ekranu). Relativno vreme se računa OVDE (server, "danas" je trenutak zahteva), ne u klijentskoj
  // komponenti - isti princip kao ostatak aplikacije (datumi/rokovi se računaju na serveru).
  const danas = new Date();
  const [{ obavestenja, imaNeprocitanih }, mejloviBankeBrojCekaOdobrenje] = await Promise.all([
    ucitajObavestenjaZaZvonce(session!.user.id, danas),
    ucitajBrojCekaOdobrenje(session!.user.id),
  ]);
  const obavestenjaZaPrikaz = obavestenja.map((o) => ({
    id: o.id,
    naslov: o.naslov,
    tekst: o.tekst,
    vreme: formatRelativnoVreme(o.vreme, danas),
    procitano: o.procitano,
    akcija: o.akcija,
  }));

  return (
    <AppShell
      ime={session!.user.name || "Korisnik"}
      firma={biznis!.name}
      tema={isValidTema(tema) ? tema : "sistem"}
      obavestenja={obavestenjaZaPrikaz}
      imaNeprocitanih={imaNeprocitanih}
      mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje}
    >
      {children}
    </AppShell>
  );
}
