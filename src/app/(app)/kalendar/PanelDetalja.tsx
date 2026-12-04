// Panel detalja (ispravka 10f-2, Kl4/Kl5 desktop drawer i PhKl4/PhKl5 telefon donji list) - deljeno
// PONAŠANJE (Esc zatvara, klik na zatamnjenje zatvara, fokus-zamka, fokus se vraća na dugme koje je
// otvorilo panel kad se zatvori) - isti princip kao postojeći Modal.tsx (centriran dijalog), ovde
// prilagođeno panelu sa strane/odozdo čije se OTVARANJE/ZATVARANJE vodi kroz URL (searchParam "detalj"),
// ne kroz React stanje ("sve je server-rendered gde može" - zadatak) - zato "zatvoriHref" (navigacija),
// ne "onClose" callback. Sadržaj (header/telo/podnožje) ostaje na pozivaocu (DetaljPoreza/DetaljFakture),
// jer se header+podnožje strukturno razlikuju između drawer-a (ima oboje) i lista (nema - samo ručka).
"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./PanelDetalja.module.css";

function fokusabilniElementi(kontejner: HTMLElement): HTMLElement[] {
  return Array.from(
    kontejner.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}

export function PanelDetalja({
  naslov,
  zatvoriHref,
  trigerId,
  vrsta,
  children,
}: {
  naslov: string;
  zatvoriHref: string;
  /** id elementa (dugmeta koje je otvorilo panel) na koji se fokus vraća pri zatvaranju. */
  trigerId?: string;
  vrsta: "drawer" | "sheet";
  children: ReactNode;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();

    function naTaster(dogadjaj: KeyboardEvent) {
      if (dogadjaj.key === "Escape") {
        router.push(zatvoriHref);
        return;
      }
      if (dogadjaj.key !== "Tab" || !panelRef.current) return;
      const elementi = fokusabilniElementi(panelRef.current);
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
      if (trigerId) document.getElementById(trigerId)?.focus();
    };
  }, [zatvoriHref, trigerId, router]);

  return (
    <div className={styles.senka} data-testid="panel-detalja">
      <Link href={zatvoriHref} className={styles.pozadina} aria-label="Zatvori" tabIndex={-1} />
      <div
        ref={panelRef}
        className={vrsta === "drawer" ? styles.drawer : styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={naslov}
        tabIndex={-1}
      >
        {vrsta === "sheet" && <span className={styles.rucka} aria-hidden="true" />}
        {children}
      </div>
    </div>
  );
}
