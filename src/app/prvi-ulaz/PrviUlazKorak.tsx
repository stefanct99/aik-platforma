import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth-shell/AuthShell";
import styles from "./PrviUlaz.module.css";

// Školjka zajednička za sva 3 koraka "Prvog ulaza" (onboarding deo 1/2) - ponovo koristi AuthShell
// (pozadina, Wordmark, ThemeTogglePill), samo šira kartica i bez podnožja (frejmovi ga nemaju).
// Traka napretka je JEDNA puna linija (33/67/100%), ne tri segmenta kao stari onboarding.
export function PrviUlazKorak({
  korak,
  naslov,
  podnaslov,
  children,
}: {
  korak: 1 | 2 | 3;
  naslov: string;
  podnaslov: string;
  children: ReactNode;
}) {
  const procenat = korak === 1 ? 33 : korak === 2 ? 67 : 100;
  return (
    <AuthShell sirinaKartice="siroka" sakrijPodnozje>
      <div className={styles.sadrzaj} data-testid="prvi-ulaz-sadrzaj">
        <div className={styles.zaglavljeKoraka}>
          <div className={styles.progresTraka}>
            <div
              className={styles.progresPopunjeno}
              style={{ width: `${procenat}%` }}
              data-testid="prvi-ulaz-progres"
              data-procenat={procenat}
            />
          </div>
          <div className={styles.naslovOmot}>
            <span className={styles.korakOznaka}>Korak {korak} od 3</span>
            <h1 className={styles.naslov}>{naslov}</h1>
            <span className={styles.podnaslov}>{podnaslov}</span>
          </div>
        </div>
        {children}
      </div>
    </AuthShell>
  );
}
