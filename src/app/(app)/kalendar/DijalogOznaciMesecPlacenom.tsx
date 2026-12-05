// Dijalog "Označi kao plaćeno" za državni rok (ispravka 10f-3b, Kl6 desktop / PhKl6 telefon) - sad
// MEĐUKORAK pre same radnje (ranije - 10f-3 - je dugme plaćalo direktno, bez dijaloga). Desktop koristi
// POSTOJEĆI Modal (centriran, esc/scrim/fokus-zamka/fokus-povratak već rešeni tamo, isti obrazac kao
// OznaciPlacenomDialog.tsx za fakture), samo sa drugačijom veličinom (550/20/36 - frejm, ne isto kao
// default 440/16/28 ostalih dijaloga potvrde). Telefon NEMA deljenu komponentu za donji list vođen
// LOKALNIM stanjem (PanelDetalja.tsx je vođen URL-om/Link-om, ne odgovara ovom prolaznom potvrdnom
// dijalogu) - DonjiList ispod je bespoke, isti princip ponašanja (esc/scrim/fokus-zamka/fokus-povratak)
// kao Modal.tsx i PanelDetalja.tsx, svaki svoju kopiju (ustaljeno u ovom projektu za različite "oblike"
// dijaloga - videti i jedan i drugi fajl).
"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Polje } from "@/components/ui/Polje";
import { formatDatumSrpski } from "@/lib/datum";
import { formatNovacPuno } from "@/lib/money";
import { oznaciMesecPlacenimAction, type OznaciMesecPlacenimStanje } from "./actions";
import styles from "./DijalogOznaciMesecPlacenom.module.css";

const POCETNO_STANJE: OznaciMesecPlacenimStanje = { greska: null, sacuvano: false };

function fokusabilniElementi(kontejner: HTMLElement): HTMLElement[] {
  return Array.from(
    kontejner.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}

// Donji list (telefon) - ISTO ponašanje kao Modal.tsx (esc, klik na zatamnjenje, fokus-zamka, fokus se
// vraća na dugme koje ga je otvorilo), samo prikačen za dno ekrana (radius 20 20 0 0 + ručka 40x4, isti
// recept kao PanelDetalja.module.css ".sheet"/".rucka" - vrednosti ponovljene ovde jer su CSS moduli
// lokalno skopirani, isti princip kao što taj fajl i Modal.tsx već ne dele svoj CSS).
function DonjiList({ naslov, children, onClose }: { naslov: string; children: ReactNode; onClose: () => void }) {
  const naslovId = "dijalog-oznaci-placeno-telefon-naslov";
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prethodniFokus = document.activeElement as HTMLElement | null;
    listRef.current?.focus();

    function naTaster(dogadjaj: KeyboardEvent) {
      if (dogadjaj.key === "Escape") {
        onClose();
        return;
      }
      if (dogadjaj.key !== "Tab" || !listRef.current) return;
      const elementi = fokusabilniElementi(listRef.current);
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
        ref={listRef}
        className={styles.list}
        role="dialog"
        aria-modal="true"
        aria-labelledby={naslovId}
        tabIndex={-1}
        onMouseDown={(dogadjaj) => dogadjaj.stopPropagation()}
      >
        <span className={styles.rucka} aria-hidden="true" />
        <h2 id={naslovId} className={styles.naslovList}>
          {naslov}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function DijalogOznaciMesecPlacenom({
  mesec,
  mesecUslugeNaziv,
  iznosPara,
  prikaz,
  zatvoriHref,
  onClose,
  onSacuvano,
}: {
  mesec: string;
  mesecUslugeNaziv: string;
  iznosPara: number;
  prikaz: "desktop" | "telefon";
  /** Kad postoji, akcija sama zatvara panel (redirect na serveru) - videti napomenu u actions.ts. */
  zatvoriHref?: string;
  onClose: () => void;
  onSacuvano: () => void;
}) {
  const action = oznaciMesecPlacenimAction.bind(null, mesec, zatvoriHref);
  const [stanje, formAction, uToku] = useActionState(action, POCETNO_STANJE);

  useEffect(() => {
    if (stanje.sacuvano) {
      onSacuvano();
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stanje.sacuvano]);

  const iznosFormatiran = formatNovacPuno(iznosPara, "RSD");

  const telo = (
    <form action={formAction} className={styles.forma}>
      <p className={styles.tekst}>
        Porez i doprinosi za {mesecUslugeNaziv}, {iznosFormatiran}.
        {prikaz === "desktop" && " Rok prelazi u istoriju i podsetnik se gasi."}
      </p>
      <Polje
        label="Datum plaćanja"
        name="datumPlacanja"
        defaultValue={formatDatumSrpski(new Date())}
        placeholder="dd.mm.gggg."
        disabled={uToku}
        error={stanje.greska ?? undefined}
      />
      {/* Ispravka 10f-3b (runda 2): samo za čitanje - TaxPayment nema polje za iznos (videti actions.ts),
          polje je OVDE čisto prikazno pa ne sme da izgleda kao unos. Bez "name" (ništa se ne šalje
          serveru), readOnly+disabled je POSTOJEĆI obrazac za ovakvo polje (isti kao PodsetnikDialog.tsx -
          Polje sa readOnly disabled - .unos:disabled u Polje.module.css), aria-readonly dodat eksplicitno
          (zadatak), cursor:not-allowed dodat lokalno (poljeReadonly, ispod) jer .unos:disabled nema cursor. */}
      <Polje
        label="Plaćeni iznos"
        id="placeniIznos"
        defaultValue={iznosFormatiran}
        readOnly
        disabled
        aria-readonly="true"
        tabIndex={-1}
        className={styles.poljeReadonly}
      />
      <div className={styles.dugmad}>
        <Button type="submit" varijanta="primarno" className={styles.dugmePunaSirina} disabled={uToku}>
          {uToku ? "Označavam..." : "Označi kao plaćeno"}
        </Button>
        <Button
          type="button"
          varijanta="sekundarno"
          className={styles.dugmePunaSirina}
          disabled={uToku}
          onClick={onClose}
        >
          Odustani
        </Button>
      </div>
    </form>
  );

  if (prikaz === "telefon") {
    return (
      <DonjiList naslov="Označi kao plaćeno" onClose={onClose}>
        {telo}
      </DonjiList>
    );
  }

  return (
    <Modal naslov="Označi kao plaćeno" onClose={onClose} sirina={550} radijus={20} padding={36}>
      {telo}
    </Modal>
  );
}
