import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth-shell/AuthShell";
import prviUlazStyles from "../PrviUlaz.module.css";

// Školjka za 3 nova ekrana "Prvog ulaza" deo 2 (uvoz podataka) - frejmovi BgIm11/21/31 (i Ph varijante)
// NEMAJU traku napretka ni "Korak X od 3" (za razliku od PrviUlazKorak.tsx, koraci 1-3) - samo prost
// H1+podnaslov, u ŠIROJ kartici (880px, "uvozna" varijanta AuthShell-a jer su tabovi/redovi pregleda
// širi od "siroka" 640px koju koriste koraci 1-3).
export function UvozKorak({
  naslov,
  podnaslov,
  children,
}: {
  naslov: string;
  podnaslov: string;
  children: ReactNode;
}) {
  return (
    <AuthShell sirinaKartice="uvozna" sakrijPodnozje>
      <div className={prviUlazStyles.sadrzaj} data-testid="uvoz-sadrzaj">
        <div className={prviUlazStyles.naslovOmot}>
          <h1 className={prviUlazStyles.naslov}>{naslov}</h1>
          <span className={prviUlazStyles.podnaslov}>{podnaslov}</span>
        </div>
        {children}
      </div>
    </AuthShell>
  );
}
