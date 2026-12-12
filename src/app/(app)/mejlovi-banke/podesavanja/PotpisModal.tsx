"use client";

// "Dodaj potpis" (Mb17/Mb18, PhMb17/PhMb18, Korak 8d) - sopstveni fokus-trap (NE deljeni
// src/components/ui/Modal.tsx), ISTI razlog kao OdlukaAutoSendModal.tsx: prozor se NE zatvara na Escape/
// klik van kartice, samo preko "Otkaži"/"Sačuvaj potpis" (ovde ipak IMA izlaz - "Otkaži" - za razliku od
// Mb9, jer dodavanje potpisa nije obavezna odluka).
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UkucajImeTab } from "./UkucajImeTab";
import { NacrtajTab } from "./NacrtajTab";
import styles from "./PotpisModal.module.css";

type Tab = "ukucaj" | "nacrtaj";

function fokusabilniElementi(kontejner: HTMLElement): HTMLElement[] {
  return Array.from(
    kontejner.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
}

export function PotpisModal({
  podrazumevanoIme,
  onClose,
  onSaved,
}: {
  podrazumevanoIme: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const naslovId = useId();
  const karticaRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("ukucaj");
  // Portal NE sme ići direktno u document.body - boje teme (--color-bg i ostalo, src/styles/theme.css) su
  // namerno skolirane na klasu "appShell" (ne na :root, da onboarding ostane bez teme), isti razlog/obrazac
  // kao RedMenija.tsx. Lenji inicijalizator (ne useEffect) - PotpisModal se montira SAMO posle klika (nikad
  // na serveru), pa je document uvek dostupan već pri prvom renderu.
  const [portalCilj] = useState<Element>(() => document.querySelector(".appShell") ?? document.body);

  useEffect(() => {
    const prethodniFokus = document.activeElement as HTMLElement | null;
    karticaRef.current?.focus();

    function naTaster(dogadjaj: KeyboardEvent) {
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
  }, []);

  // createPortal - ObrasciZaBankuKartica/PotpisModal se renderuju UNUTAR glavnog <form>-a stranice
  // "Podešavanja slanja" (Sačuvaj dugme za ostatak ekrana), a UkucajImeTab ima SOPSTVENI <form> (akcija se
  // čuva odmah, ne čeka glavno dugme) - ugnježden <form> u <form> je nevažeći HTML (hydration greška),
  // portal premešta modal van DOM stabla stranice iako ostaje u React stablu (onClose/onSaved i dalje rade
  // normalno).
  return createPortal(
    <div className={styles.overlay}>
      <div ref={karticaRef} className={styles.kartica} role="dialog" aria-modal="true" aria-labelledby={naslovId} tabIndex={-1}>
        <div className={styles.sadrzaj}>
          <div className={styles.naslovGrupa}>
            <span id={naslovId} className={styles.naslov}>
              Dodaj potpis
            </span>
            <span className={styles.opis}>Koristim ga na obaveštenju o prilivu i zahtevu za prodaju deviza. Vidiš ga samo ti.</span>
          </div>

          <div className={styles.tabovi} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "ukucaj"}
              className={`${styles.tabDugme} ${tab === "ukucaj" ? styles.tabDugmeAktivan : ""}`}
              onClick={() => setTab("ukucaj")}
              data-testid="potpis-tab-ukucaj"
            >
              Ukucaj ime
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "nacrtaj"}
              className={`${styles.tabDugme} ${tab === "nacrtaj" ? styles.tabDugmeAktivan : ""}`}
              onClick={() => setTab("nacrtaj")}
              data-testid="potpis-tab-nacrtaj"
            >
              Nacrtaj
            </button>
          </div>

          {tab === "ukucaj" ? (
            <UkucajImeTab podrazumevanoIme={podrazumevanoIme} onClose={onClose} onSaved={onSaved} />
          ) : (
            <NacrtajTab onClose={onClose} onSaved={onSaved} />
          )}
        </div>
      </div>
    </div>,
    portalCilj,
  );
}
