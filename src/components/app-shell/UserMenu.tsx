// Meni korisnika (zadatak "Zvono, meni korisnika i pretraga", frejmovi OvM1/OvM2/PhOvM1/PhOvM2). Desktop:
// blok korisnika (dno levog menija) otvara popover IZNAD njega. Telefon: avatar u gornjoj traci otvara
// donji list sa logom i X (isti princip kao Zvonce.tsx: Escape/klik van/X zatvara, fokus se vraća na
// dugme koje je otvorilo meni).
//
// Dva odvojena "prikaza" (desktop/telefon) umesto jednog bloka sa dva CSS stanja (kao Zvonce.tsx): ovde se
// sam OKIDAČ razlikuje strukturno (ceo blok ime+firma naspram golog avatara), ne samo izgled istog
// dugmeta, zato je jednostavnije da Sidebar montira "desktop" instancu a TopBar "telefon" instancu - svaka
// već nevidljiva na pogrešnoj širini preko POSTOJEĆIH CSS prelaza u Sidebar.module.css/TopBar.module.css,
// pa se nikad obe ne mogu otvoriti istovremeno.
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  IkonaKartica,
  IkonaOdjava,
  IkonaOsoba,
  IkonaPomoc,
  IkonaProfilFirma,
  IkonaX,
} from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/Wordmark";
import { OdjaviSeDugme } from "./OdjaviSeDugme";
import styles from "./UserMenu.module.css";

// Redosled, odredišta i ikonice tačno po zadatku (tačka 2, ispravka) - frejmovi OvM1/2, PhOvM1/2: osoba
// (Moj nalog), aktovka (Podaci o firmi), kartica (Pretplata i plan), krug sa upitnikom (Pomoć i vodič).
const STAVKE = [
  { naziv: "Moj nalog", href: "/podesavanja/bezbednost-i-nalog", Ikona: IkonaOsoba },
  { naziv: "Podaci o firmi", href: "/podesavanja/profil-i-firma", Ikona: IkonaProfilFirma },
  { naziv: "Pretplata i plan", href: "/podesavanja/pretplata", Ikona: IkonaKartica },
  { naziv: "Pomoć i vodič", href: "/pomoc", Ikona: IkonaPomoc },
];

function ZaglavljeKorisnika({ ime, firma, inicijal }: { ime: string; firma: string; inicijal: string }) {
  return (
    <div className={styles.zaglavljeKorisnika}>
      <span className={styles.avatarPopover}>{inicijal}</span>
      <div className={styles.zaglavljeTekst}>
        <span className={styles.ime}>{ime}</span>
        <span className={styles.firma}>{firma}</span>
      </div>
    </div>
  );
}

function StavkeMenija({ onKlik }: { onKlik: () => void }) {
  return (
    <div className={styles.stavke}>
      {STAVKE.map(({ naziv, href, Ikona }) => (
        <Link key={href} href={href} className={styles.stavka} onClick={onKlik}>
          <Ikona size={18} />
          <span>{naziv}</span>
        </Link>
      ))}
    </div>
  );
}

export function UserMenu({
  ime,
  firma,
  inicijal,
  prikaz,
}: {
  ime: string;
  firma: string;
  inicijal: string;
  prikaz: "desktop" | "telefon";
}) {
  const [otvoreno, setOtvoreno] = useState(false);
  const omotRef = useRef<HTMLDivElement>(null);
  const okidacRef = useRef<HTMLButtonElement>(null);

  function zatvori() {
    setOtvoreno(false);
    okidacRef.current?.focus();
  }

  useEffect(() => {
    if (!otvoreno) return;

    function naKlik(dogadjaj: MouseEvent) {
      if (omotRef.current && !omotRef.current.contains(dogadjaj.target as Node)) setOtvoreno(false);
    }
    function naTaster(dogadjaj: KeyboardEvent) {
      if (dogadjaj.key === "Escape") zatvori();
    }
    document.addEventListener("mousedown", naKlik);
    document.addEventListener("keydown", naTaster);
    return () => {
      document.removeEventListener("mousedown", naKlik);
      document.removeEventListener("keydown", naTaster);
    };
  }, [otvoreno]);

  if (prikaz === "telefon") {
    return (
      <div className={styles.omot} ref={omotRef}>
        <button
          type="button"
          ref={okidacRef}
          className={styles.avatarMobilni}
          onClick={() => setOtvoreno((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={otvoreno}
          aria-label="Meni korisnika"
        >
          {inicijal}
        </button>

        {otvoreno && (
          <>
            <div className={styles.sheetPozadina} onClick={zatvori} />
            <div className={styles.sheet} role="dialog" aria-modal="true" aria-label="Meni korisnika">
              <div className={styles.sheetZaglavlje}>
                <Wordmark />
                <button
                  type="button"
                  className={styles.sheetZatvori}
                  onClick={zatvori}
                  aria-label="Zatvori"
                >
                  <IkonaX size={18} />
                </button>
              </div>
              <ZaglavljeKorisnika ime={ime} firma={firma} inicijal={inicijal} />
              <div className={styles.razdelnik} />
              <StavkeMenija onKlik={zatvori} />
              <div className={styles.razdelnik} />
              <OdjaviSeDugme className={styles.odjava}>
                <IkonaOdjava size={18} />
                <span>Odjavi se</span>
              </OdjaviSeDugme>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={styles.omot} ref={omotRef}>
      <button
        type="button"
        ref={okidacRef}
        className={styles.korisnikOkidac}
        onClick={() => setOtvoreno((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={otvoreno}
        aria-label="Meni korisnika"
      >
        <span className={styles.avatar}>{inicijal}</span>
        <div className={styles.korisnikTekst}>
          <span className={styles.korisnikIme}>{ime}</span>
          <span className={styles.korisnikFirma}>{firma}</span>
        </div>
      </button>

      {otvoreno && (
        <div className={styles.popover} role="dialog" aria-modal="true" aria-label="Meni korisnika">
          <ZaglavljeKorisnika ime={ime} firma={firma} inicijal={inicijal} />
          <div className={styles.razdelnik} />
          <StavkeMenija onKlik={zatvori} />
          <div className={styles.razdelnik} />
          <OdjaviSeDugme className={styles.odjavaPopover}>
            <IkonaOdjava size={18} />
            <span>Odjavi se</span>
          </OdjaviSeDugme>
        </div>
      )}
    </div>
  );
}
