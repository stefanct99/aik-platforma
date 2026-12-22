// Zajednički okvir za prijavu/registraciju/reset lozinke (Korak 5), tačno po
// referenca/prototip/js/auth.js (Wrap) i frejmovima PrijavaD8/Dk_PrijavaD8. Tema prati podešavanje
// uređaja (prefers-color-scheme), sa ručnom pilulom kao u prototipu/frejmu (videti tema-prijava.ts).

import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { ThemeTogglePill } from "./ThemeTogglePill";
import { ID_AUTH_SHELL } from "./tema-prijava";
import styles from "./AuthShell.module.css";

export function AuthShell({
  zaglavljeDesno,
  sirinaKartice = "uobicajena",
  sakrijPodnozje = false,
  children,
}: {
  zaglavljeDesno?: ReactNode;
  // "Prvi ulaz" (onboarding deo 1/2, referenca/onboarding/dizajn) ponovo koristi OVU školjku (zadatak:
  // "ne kopiraj stilove") ali sa širom karticom (640px) - "uobicajena" (440px, podrazumevano) ostavlja
  // prijavu/registraciju potpuno nepromenjenim. "uvozna" (880px, deo 2 - uvoz podataka,
  // referenca/onboarding/dizajn/BgIm*) je ŠIRA od "siroka" - frejmovi uvoza nemaju traku napretka/naslov
  // koraka (PrviUlazKorak ih ne koristi za ove ekrane, videti UvozKorak.tsx), samo je kartica šira.
  sirinaKartice?: "uobicajena" | "siroka" | "uvozna";
  // Isti frejmovi nemaju podnožje (© .../Uslovi/Privatnost/Pomoć) - samo za "Prvi ulaz".
  sakrijPodnozje?: boolean;
  children: ReactNode;
}) {
  const klaseKartice = [
    styles.kartica,
    sirinaKartice === "siroka" ? styles.karticaSiroka : "",
    sirinaKartice === "uvozna" ? styles.karticaUvoz : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div id={ID_AUTH_SHELL} className={`appShell ${styles.omot}`} suppressHydrationWarning>
      <div className={styles.zaglavlje}>
        <Wordmark />
        {zaglavljeDesno && <span className={styles.zaglavljeDesnoDesktop}>{zaglavljeDesno}</span>}
      </div>
      <div className={klaseKartice}>{children}</div>
      {zaglavljeDesno && <div className={styles.zaglavljeDesnoMobilno}>{zaglavljeDesno}</div>}
      {!sakrijPodnozje && (
        <div className={styles.podnozje}>
          <span>© 2026 tvoj AI knjigovođa</span>
          <a href="/uslovi">Uslovi</a>
          <a href="/privatnost">Privatnost</a>
          <a href="#">Pomoć</a>
        </div>
      )}
      <ThemeTogglePill />
    </div>
  );
}
