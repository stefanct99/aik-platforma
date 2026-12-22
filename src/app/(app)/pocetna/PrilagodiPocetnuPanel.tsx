// "Prilagodi početnu" (Korak Početna v2, frejmovi Pz1/Pz2/PhPz1/PhPz2) - dugme pored pozdrava (SAMO u
// redovnom stanju, ne u "Počni ovde" - frejm Pn1 potvrđuje da dugme tamo ne postoji) + panel: desktop
// padajući panel sa desne strane, telefon donji list - ISTI obrazac kao src/components/app-shell/
// Zvonce.tsx (klik van zatvara, Escape zatvara, donji list se prevlači). Prevlačenje mišem (native HTML5
// draggable) + dugmad gore/dole za tastaturu (pristupačnost, zadatak: "mora raditi i tastaturom").
"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { IkonaPrilagodi, IkonaRucka, IkonaChevronDole, IkonaX } from "@/components/ui/icons";
import { Toggle } from "@/components/ui/Toggle";
import {
  jeTrakaSekcija,
  podrazumevaniRaspored,
  premestiSekciju,
  type SekcijaRasporeda,
  type IdSekcijePocetne,
} from "@/lib/pocetna-raspored";
import { sacuvajRasporedPocetneAction } from "./actions";
import styles from "./PrilagodiPocetnuPanel.module.css";

const NAZIVI_SEKCIJA: Record<IdSekcijePocetne, string> = {
  "prihod-limit": "Prihod i limit",
  "ceka-tebe": "Šta čeka tebe",
  "traka-naplaceno": "Naplaćeno u 30 dana",
  "traka-neplacene": "Neplaćene fakture",
  "traka-devizni": "Devizni prilivi",
  "traka-rok-porez": "Rok za porez i doprinose",
  "poslednje-uplate": "Poslednje uplate",
  "prihod-po-klijentu": "Prihod po klijentu",
};

export function PrilagodiPocetnuPanel({
  raspored,
  onSacuvano,
}: {
  raspored: SekcijaRasporeda[];
  onSacuvano: (noviRaspored: SekcijaRasporeda[]) => void;
}) {
  const [otvoreno, setOtvoreno] = useState(false);
  const [nacrt, setNacrt] = useState<SekcijaRasporeda[]>(raspored);
  const [cuvanje, setCuvanje] = useState(false);
  const omotRef = useRef<HTMLDivElement>(null);
  const prevucenIndeksRef = useRef<number | null>(null);
  const pomakRef = useRef(0);
  const [pomakSheeta, setPomakSheeta] = useState(0);

  function otvori() {
    setNacrt(raspored);
    setOtvoreno(true);
  }
  function zatvori() {
    setOtvoreno(false);
    setPomakSheeta(0);
  }

  useEffect(() => {
    if (!otvoreno) return;
    function naKlik(dogadjaj: MouseEvent) {
      if (omotRef.current && !omotRef.current.contains(dogadjaj.target as Node)) zatvori();
    }
    function fokusabilni(): HTMLElement[] {
      if (!omotRef.current) return [];
      return Array.from(
        omotRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
    }
    // Fokus ostaje u panelu dok je otvoren (zadatak: "fokus ostaje u panelu") - Tab/Shift+Tab se vrti
    // unutar vidljivih kontrola (panel ILI sheet, zavisno od širine ekrana - samo jedan je vidljiv preko
    // CSS media upita, filtrirano "offsetParent !== null").
    function naTasterTab(dogadjaj: KeyboardEvent) {
      if (dogadjaj.key === "Escape") {
        zatvori();
        return;
      }
      if (dogadjaj.key !== "Tab") return;
      const lista = fokusabilni();
      if (lista.length === 0) return;
      const prvi = lista[0];
      const poslednji = lista[lista.length - 1];
      if (dogadjaj.shiftKey && document.activeElement === prvi) {
        dogadjaj.preventDefault();
        poslednji.focus();
      } else if (!dogadjaj.shiftKey && document.activeElement === poslednji) {
        dogadjaj.preventDefault();
        prvi.focus();
      }
    }
    document.addEventListener("mousedown", naKlik);
    document.addEventListener("keydown", naTasterTab);
    const prvi = fokusabilni().find((el) => el.getAttribute("aria-label") === "Zatvori");
    prvi?.focus();
    return () => {
      document.removeEventListener("mousedown", naKlik);
      document.removeEventListener("keydown", naTasterTab);
    };
  }, [otvoreno]);

  function promeniVidljivost(id: IdSekcijePocetne, prikazano: boolean) {
    setNacrt((trenutni) => trenutni.map((s) => (s.id === id ? { ...s, prikazano } : s)));
  }
  function pomeri(indeks: number, naIndeks: number) {
    setNacrt((trenutni) => premestiSekciju(trenutni, indeks, naIndeks));
  }

  async function sacuvaj() {
    setCuvanje(true);
    await sacuvajRasporedPocetneAction(nacrt);
    onSacuvano(nacrt);
    setCuvanje(false);
    zatvori();
  }

  // "Vrati na početno" menja SAMO lokalni nacrt (pregled uživo u panelu) - NE čuva na serveru. Čuvanje
  // (i zatvaranje panela) se dešava tek na klik "Sačuvaj"; zatvaranje panela bez toga (X/Escape/klik
  // van) odbacuje nacrt jer otvori() iznad ionako ponovo postavlja nacrt iz poslednjeg sačuvanog rasporeda.
  function vratiNaPodrazumevano() {
    setNacrt(podrazumevaniRaspored());
  }

  function naPovuciPocetak(dogadjaj: ReactPointerEvent<HTMLDivElement>) {
    pomakRef.current = dogadjaj.clientY;
  }
  function naPovuciPomeraj(dogadjaj: ReactPointerEvent<HTMLDivElement>) {
    const delta = dogadjaj.clientY - pomakRef.current;
    if (delta > 0) setPomakSheeta(delta);
  }
  function naPovuciKraj() {
    if (pomakSheeta > 80) zatvori();
    else setPomakSheeta(0);
  }

  function Sadrzina() {
    // Podnaslov grupe "Traka sa brojevima" ide pre koje god je trenutno PRVA kartica trake u nacrtu (ne
    // fiksno "Naplaćeno u 30 dana") - redosled unutar trake je sada proizvoljan (zadatak: "redosled
    // kartica se može menjati unutar trake").
    const prviTrakaId = nacrt.find((s) => jeTrakaSekcija(s.id))?.id;
    return (
      <>
        <div className={styles.lista}>
          {nacrt.map((s, indeks) => (
            <div key={s.id}>
              {s.id === prviTrakaId && <span className={styles.podnaslov}>Traka sa brojevima</span>}
              <div
                className={styles.red}
                draggable
                onDragStart={() => {
                  prevucenIndeksRef.current = indeks;
                }}
                onDragOver={(dogadjaj) => dogadjaj.preventDefault()}
                onDrop={() => {
                  if (prevucenIndeksRef.current !== null) pomeri(prevucenIndeksRef.current, indeks);
                  prevucenIndeksRef.current = null;
                }}
              >
                <span className={styles.ruckaOmot}>
                  <span className={styles.rucka} aria-hidden="true">
                    <IkonaRucka size={18} />
                  </span>
                  {/* Vizuelno skriveno dok nema fokus tastaturom (zadatak: izgled identičan Pz/PhPz
                      frejmu u normalnom prikazu) - ostaju u DOM-u, fokusabilni, dostupni čitačima ekrana. */}
                  <div className={styles.tastaturnoPomeri}>
                    <button
                      type="button"
                      className={styles.tasterPomeri}
                      disabled={indeks === 0}
                      onClick={() => pomeri(indeks, indeks - 1)}
                      aria-label={`Pomeri "${NAZIVI_SEKCIJA[s.id]}" na gore`}
                    >
                      <IkonaChevronDole size={14} className={styles.strelicaGore} />
                    </button>
                    <button
                      type="button"
                      className={styles.tasterPomeri}
                      disabled={indeks === nacrt.length - 1}
                      onClick={() => pomeri(indeks, indeks + 1)}
                      aria-label={`Pomeri "${NAZIVI_SEKCIJA[s.id]}" na dole`}
                    >
                      <IkonaChevronDole size={14} />
                    </button>
                  </div>
                </span>
                <span className={styles.naziv}>{NAZIVI_SEKCIJA[s.id]}</span>
                <Toggle
                  on={s.prikazano}
                  onChange={(vrednost) => promeniVidljivost(s.id, vrednost)}
                  label={`Prikaži sekciju ${NAZIVI_SEKCIJA[s.id]}`}
                />
              </div>
            </div>
          ))}
        </div>
        <div className={styles.podnozje}>
          <button type="button" className={styles.dugmeSekundarno} onClick={vratiNaPodrazumevano} disabled={cuvanje}>
            Vrati na početno
          </button>
          <button type="button" className={styles.dugmePrimarno} onClick={() => void sacuvaj()} disabled={cuvanje}>
            Sačuvaj
          </button>
        </div>
      </>
    );
  }

  return (
    <div className={styles.omot} ref={omotRef}>
      <button
        type="button"
        className={styles.dugmeOtvori}
        onClick={otvori}
        aria-haspopup="dialog"
        aria-expanded={otvoreno}
        aria-label="Prilagodi početnu"
      >
        <IkonaPrilagodi size={18} />
        <span className={styles.dugmeOtvoriTekst}>Prilagodi početnu</span>
      </button>

      {otvoreno && (
        <>
          <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Prilagodi početnu">
            <div className={styles.zaglavlje}>
              <span className={styles.naslov}>Prilagodi početnu</span>
              <button type="button" className={styles.zatvoriDugme} onClick={zatvori} aria-label="Zatvori">
                <IkonaX size={18} />
              </button>
            </div>
            {Sadrzina()}
          </div>

          <div className={styles.sheetPozadina} onClick={zatvori} />
          <div
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Prilagodi početnu"
            style={pomakSheeta ? { transform: `translateY(${pomakSheeta}px)` } : undefined}
          >
            <div className={styles.rucicaSheeta} onPointerDown={naPovuciPocetak} onPointerMove={naPovuciPomeraj} onPointerUp={naPovuciKraj} />
            <div className={styles.sheetZaglavlje} onPointerDown={naPovuciPocetak} onPointerMove={naPovuciPomeraj} onPointerUp={naPovuciKraj}>
              <span className={styles.naslov}>Prilagodi početnu</span>
              <button type="button" className={styles.zatvoriDugme} onClick={zatvori} aria-label="Zatvori">
                <IkonaX size={18} />
              </button>
            </div>
            {Sadrzina()}
          </div>
        </>
      )}
    </div>
  );
}
