// Centriran dijalog (dizajn sistem, Korak 7): tačno po frejmovima Pd8 (Promeni lozinku) i Pd9 (Izbriši
// nalog) - 440px, zaobljenje 16px, senka --shadow-overlay. Telefon: PhPd8/PhPd9 - isti raspored, samo
// širi (spec 5.3: "Dijalozi potvrde ostaju centrirani").

"use client";

import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import styles from "./Modal.module.css";

function fokusabilniElementi(kontejner: HTMLElement): HTMLElement[] {
  return Array.from(
    kontejner.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}

export function Modal({
  naslov,
  children,
  onClose,
  sirina,
  radijus,
  padding,
}: {
  /** String za većinu dijaloga; ReactNode kad naslov ide uz ikonicu (npr. prozor rezultata poništavanja
      uvoza, PovR) - string i dalje zadovoljava ReactNode, pa ovo ne menja postojeće pozivaoce. */
  naslov: ReactNode;
  children: ReactNode;
  onClose?: () => void;
  /** Širina kartice u px (podrazumevano 440, iz CSS-a) - npr. Korak 8d-6, dijalog "Raspored" (840px, Fak24). */
  sirina?: number;
  /** Zaobljenje u px (podrazumevano 16, iz CSS-a) - npr. Korak 10f-3b, dijalog "Označi kao plaćeno" (20px). */
  radijus?: number;
  /** Unutrašnja margina u px (podrazumevano 28, iz CSS-a) - isti slučaj kao radijus iznad. String za
      asimetričnu marginu (npr. "32px 32px 28px", Korak "Prihod na čekanju" - frejm PnD1/PnD2 ima drugačiji
      razmak gore/dole od strana). */
  padding?: number | string;
}) {
  const naslovId = useId();
  const karticaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prethodniFokus = document.activeElement as HTMLElement | null;
    karticaRef.current?.focus();

    function naTaster(dogadjaj: KeyboardEvent) {
      if (dogadjaj.key === "Escape") {
        onClose?.();
        return;
      }
      if (dogadjaj.key !== "Tab" || !karticaRef.current) return;
      const elementi = fokusabilniElementi(karticaRef.current);
      if (elementi.length === 0) {
        dogadjaj.preventDefault();
        return;
      }
      const prvi = elementi[0];
      const zadnji = elementi[elementi.length - 1];
      if (dogadjaj.shiftKey && document.activeElement === prvi) {
        dogadjaj.preventDefault();
        zadnji.focus();
      } else if (!dogadjaj.shiftKey && document.activeElement === zadnji) {
        dogadjaj.preventDefault();
        prvi.focus();
      }
    }

    document.addEventListener("keydown", naTaster);
    return () => {
      document.removeEventListener("keydown", naTaster);
      prethodniFokus?.focus();
    };
  }, [onClose]);

  return (
    <div className={styles.senka} onMouseDown={onClose}>
      <div
        ref={karticaRef}
        className={styles.kartica}
        style={{
          ...(sirina ? { maxWidth: sirina } : undefined),
          ...(radijus ? { borderRadius: radijus } : undefined),
          ...(padding ? { padding } : undefined),
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={naslovId}
        tabIndex={-1}
        onMouseDown={(dogadjaj) => dogadjaj.stopPropagation()}
      >
        <h2 id={naslovId} className={styles.naslov}>
          {naslov}
        </h2>
        {children}
      </div>
    </div>
  );
}
