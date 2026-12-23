// Pretraga (zadatak "Zvono, meni korisnika i pretraga", frejmovi OvP/OvN/PhOvP/PhOvN). Desktop: klik na
// polje u gornjoj traci otvara prošireno polje (640px) sa rezultatima ispod njega. Telefon: novo dugme
// (gornja traka, zadatak ne precizira tačan okidač za telefon, trenutno nije postojao nijedan - videti
// izveštaj) otvara prošireno polje preko cele strane, sa "Otkaži".
//
// Klijenti/fakture/uplate: src/lib/pretraga.ts (pretraziAction, src/app/(app)/actions.ts) - parametrizovani
// Prisma upiti, escape % _ \, obavezan businessId, ograničena dužina/učestalost. Debounce ~200ms i zaštita
// od zastarelog odgovora (stariji zahtev ne sme da pregazi noviji) su OVDE, u komponenti.
"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { pretraziAction } from "@/app/(app)/actions";
import type { RezultatPretrage, StavkaPretrage } from "@/lib/pretraga";
import {
  IkonaFakture,
  IkonaMejlovi,
  IkonaPretraga,
  IkonaProfilFirma,
  IkonaSparkle,
  IkonaX,
} from "@/components/ui/icons";
import styles from "./GlobalnaPretraga.module.css";

const DEBOUNCE_MS = 200;
const PRIKAZI_UCITAVANJE_POSLE_MS = 300;
const MIN_KARAKTERA = 2;

const PRAZAN_REZULTAT: RezultatPretrage = { klijenti: [], fakture: [], uplate: [], ogranicenje: false };

type Grupa = { naziv: string; Ikona: typeof IkonaProfilFirma; stavke: StavkaPretrage[] };

function grupe(rezultat: RezultatPretrage): Grupa[] {
  return [
    { naziv: "Klijenti", Ikona: IkonaProfilFirma, stavke: rezultat.klijenti },
    { naziv: "Fakture", Ikona: IkonaFakture, stavke: rezultat.fakture },
    { naziv: "Uplate", Ikona: IkonaMejlovi, stavke: rezultat.uplate },
  ].filter((g) => g.stavke.length > 0);
}

export function GlobalnaPretraga({ prikaz }: { prikaz: "desktop" | "telefon" }) {
  const router = useRouter();
  const [otvoreno, setOtvoreno] = useState(false);
  const [upit, setUpit] = useState("");
  const [rezultat, setRezultat] = useState<RezultatPretrage>(PRAZAN_REZULTAT);
  const [ucitavaSe, setUcitavaSe] = useState(false);
  const [prikaziUcitavanje, setPrikaziUcitavanje] = useState(false);
  const [aktivanIndeks, setAktivanIndeks] = useState(-1);

  const omotRef = useRef<HTMLDivElement>(null);
  const okidacRef = useRef<HTMLButtonElement>(null);
  const poljeRef = useRef<HTMLInputElement>(null);
  const zahtevIdRef = useRef(0);

  const grupisano = grupe(rezultat);
  const sveStavke = grupisano.flatMap((g) => g.stavke);
  const upitOrezan = upit.trim();
  const imaUpit = upitOrezan.length >= MIN_KARAKTERA;
  const nemaRezultata = imaUpit && !ucitavaSe && sveStavke.length === 0;

  function zatvori() {
    setOtvoreno(false);
    setUpit("");
    setRezultat(PRAZAN_REZULTAT);
    setAktivanIndeks(-1);
    okidacRef.current?.focus();
  }

  function otvori() {
    setOtvoreno(true);
    setAktivanIndeks(-1);
    requestAnimationFrame(() => poljeRef.current?.focus());
  }

  useEffect(() => {
    // Upit kraći od minimuma: ne gasi se rezultat/učitavanje ovde (ispod, u JSX-u, sve je već uslovljeno
    // sa "imaUpit", pa stari rezultat ostaje u stanju neprikazan).
    if (!imaUpit) return;
    // setTimeout(0), ne direktan poziv (react-hooks/set-state-in-effect) - "ucitavaSe" i dalje postaje
    // tačno kad upit promeni, samo van sinhronog tela efekta.
    const pocetak = setTimeout(() => setUcitavaSe(true), 0);
    const trenutniId = ++zahtevIdRef.current;
    const tajmer = setTimeout(() => {
      void pretraziAction(upitOrezan).then((odgovor) => {
        // Zaštita od zastarelog odgovora (zadatak, tačka 3): ako je u međuvremenu otkucan noviji upit,
        // ovaj (stariji) odgovor se ignoriše, ne pregazi prikaz.
        if (trenutniId !== zahtevIdRef.current) return;
        setRezultat(odgovor);
        setUcitavaSe(false);
      });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(pocetak);
      clearTimeout(tajmer);
    };
  }, [imaUpit, upitOrezan]);

  useEffect(() => {
    if (!ucitavaSe) {
      // setTimeout(0), ne direktan poziv (react-hooks/set-state-in-effect) - ponašanje je isto (gasi se
      // praktično odmah), samo van sinhronog tela efekta.
      const t = setTimeout(() => setPrikaziUcitavanje(false), 0);
      return () => clearTimeout(t);
    }
    const tajmer = setTimeout(() => setPrikaziUcitavanje(true), PRIKAZI_UCITAVANJE_POSLE_MS);
    return () => clearTimeout(tajmer);
  }, [ucitavaSe]);

  useEffect(() => {
    if (!otvoreno || prikaz !== "desktop") return;
    function naKlik(dogadjaj: MouseEvent) {
      if (omotRef.current && !omotRef.current.contains(dogadjaj.target as Node)) zatvori();
    }
    document.addEventListener("mousedown", naKlik);
    return () => document.removeEventListener("mousedown", naKlik);
  }, [otvoreno, prikaz]);

  function otvoriStavku(stavka: StavkaPretrage) {
    router.push(stavka.href);
    zatvori();
  }

  function pitajAi() {
    // AI knjigovođa (src/app/(app)/ai/page.tsx) je trenutno samo "Dolazi uskoro" - ne prima upit unapred
    // (videti izveštaj), zato se samo otvara stranica, bez upita u adresi.
    router.push("/ai");
    zatvori();
  }

  function naTasterPolja(dogadjaj: ReactKeyboardEvent<HTMLInputElement>) {
    if (dogadjaj.key === "Escape") {
      dogadjaj.preventDefault();
      zatvori();
      return;
    }
    if (dogadjaj.key === "ArrowDown") {
      dogadjaj.preventDefault();
      setAktivanIndeks((i) => Math.min(i + 1, sveStavke.length));
      return;
    }
    if (dogadjaj.key === "ArrowUp") {
      dogadjaj.preventDefault();
      setAktivanIndeks((i) => Math.max(i - 1, 0));
      return;
    }
    if (dogadjaj.key === "Enter") {
      dogadjaj.preventDefault();
      if (aktivanIndeks === -1) return;
      if (aktivanIndeks === sveStavke.length) {
        pitajAi();
        return;
      }
      const stavka = sveStavke[aktivanIndeks];
      if (stavka) otvoriStavku(stavka);
    }
  }

  const aktivanId = aktivanIndeks === -1 ? undefined : `pretraga-opcija-${aktivanIndeks}`;

  let brojac = -1;
  const sadrzaj = (
    <div className={styles.panel} id="pretraga-panel">
      <div className={styles.poljeRed}>
        <span className={styles.poljeIkona}>
          <IkonaPretraga size={18} />
        </span>
        <input
          ref={poljeRef}
          type="text"
          role="combobox"
          aria-expanded={otvoreno}
          aria-controls="pretraga-lista"
          aria-autocomplete="list"
          aria-activedescendant={aktivanId}
          aria-label="Pretraži fakture, klijente, uplate"
          placeholder="Pretraži fakture, klijente, uplate"
          className={styles.polje}
          value={upit}
          maxLength={100}
          onChange={(e) => {
            setUpit(e.target.value);
            setAktivanIndeks(-1);
          }}
          onKeyDown={naTasterPolja}
        />
        {prikaz === "telefon" ? (
          <button type="button" className={styles.otkazi} onClick={zatvori}>
            Otkaži
          </button>
        ) : upit ? (
          <button type="button" className={styles.ocistiDugme} onClick={() => setUpit("")} aria-label="Obriši upit">
            <IkonaX size={18} />
          </button>
        ) : null}
      </div>

      <div className={styles.rezultatOmot}>
        <div id="pretraga-lista" role="listbox" aria-label="Rezultati pretrage">
          {imaUpit && prikaziUcitavanje && sveStavke.length === 0 && (
            <p className={styles.poruka}>Tražim...</p>
          )}

          {nemaRezultata && (
            <div className={styles.praznoStanje}>
              <span className={styles.praznoNaslov}>Nema rezultata za „{upitOrezan}“</span>
              <span className={styles.praznoOpis}>Probaj naziv klijenta, broj fakture ili iznos.</span>
            </div>
          )}

          {imaUpit &&
            grupisano.map((grupa) => (
              <div key={grupa.naziv}>
                <div className={styles.grupaNaslov}>{grupa.naziv}</div>
                {grupa.stavke.map((stavka) => {
                  brojac += 1;
                  const indeks = brojac;
                  return (
                    <button
                      key={stavka.id}
                      id={`pretraga-opcija-${indeks}`}
                      role="option"
                      aria-selected={aktivanIndeks === indeks}
                      type="button"
                      className={`${styles.red} ${aktivanIndeks === indeks ? styles.redAktivan : ""}`}
                      onMouseEnter={() => setAktivanIndeks(indeks)}
                      onClick={() => otvoriStavku(stavka)}
                    >
                      <span className={styles.redIkona}>
                        <grupa.Ikona size={18} />
                      </span>
                      <span className={styles.redTekst}>
                        <span className={styles.redNaslov}>{stavka.naslov}</span>
                        <span className={styles.redOpis}>{stavka.opis}</span>
                      </span>
                      {stavka.iznosTekst && <span className={styles.redIznos}>{stavka.iznosTekst}</span>}
                    </button>
                  );
                })}
              </div>
            ))}

          {imaUpit && (
            <button
              id={`pretraga-opcija-${sveStavke.length}`}
              role="option"
              aria-selected={aktivanIndeks === sveStavke.length}
              type="button"
              className={`${styles.redAi} ${aktivanIndeks === sveStavke.length ? styles.redAktivan : ""}`}
              onMouseEnter={() => setAktivanIndeks(sveStavke.length)}
              onClick={pitajAi}
            >
              <span className={styles.redIkona}>
                <IkonaSparkle size={18} />
              </span>
              <span className={styles.redNaslov}>Pitaj AI knjigovođu: „{upitOrezan}“</span>
            </button>
          )}
        </div>
        <p className={styles.ariaLive} aria-live="polite">
          {imaUpit && !ucitavaSe ? `${sveStavke.length} rezultata` : ""}
        </p>
      </div>
    </div>
  );

  if (prikaz === "telefon") {
    return (
      <div className={styles.omot}>
        <button
          type="button"
          ref={okidacRef}
          className={styles.okidacTelefon}
          onClick={otvori}
          aria-haspopup="dialog"
          aria-expanded={otvoreno}
          aria-label="Pretraga"
        >
          <IkonaPretraga size={18} />
        </button>
        {otvoreno && (
          <div className={styles.punaStranica} role="dialog" aria-modal="true" aria-label="Pretraga">
            {sadrzaj}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={styles.omot} ref={omotRef}>
      <button
        type="button"
        ref={okidacRef}
        className={styles.okidacDesktop}
        onClick={otvori}
        aria-haspopup="dialog"
        aria-expanded={otvoreno}
      >
        <IkonaPretraga size={18} />
        Pretraži fakture, klijente, uplate
      </button>
      {otvoreno && <div className={styles.panelOmotDesktop}>{sadrzaj}</div>}
    </div>
  );
}
