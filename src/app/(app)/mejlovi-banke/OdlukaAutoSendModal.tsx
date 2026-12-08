"use client";

// Mejlovi banke, Korak 6b ("Kako da obrađujem mejlove banke?", Mb9/PhMb9) - prvi ulazak u modul, prikazan
// SAMO kad Business.autoSendOdlukaDonetaAt (6a) je null (page.tsx/MejloviBankeEkran.tsx). SAMO čuva odluku
// (zadatak) - ne menja ponašanje obrade mejlova.
//
// Sopstveni fokus-trap (NE deljeni src/components/ui/Modal.tsx): taj komponent zatvara na Escape/klik van
// kartice, a OVDE je namerno odlučeno da se prozor NE zatvara ni na jedan od ta dva načina - samo klikom
// na "Uključi automatsku obradu" ili "Ostavi odobravanje" (videti izveštaj: odluka je tražena, ne
// opciona informacija, zato nema "tihog" zatvaranja). filter(offsetParent) ispod isključuje SAKRIVENI
// red dugmadi (desktop/telefon varijanta dugmadi su UVEK obe u DOM-u, CSS prelom bira koja se vidi -
// isti princip kao ostatak modula) iz Tab zamke, da fokus ne "upadne" u nevidljivo dugme.
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { AutoSendMode, FxMode } from "@/lib/mejl-banke-podesavanja";
import { tekstPregledaOdluke } from "@/lib/mejl-banke-podesavanja";
import { odluciAutoSendAction, type OdlukaStanje } from "./actions";
import { OpstiIzborPolja } from "./podesavanja/OpstiIzborPolja";
import { DevizniPrilivOdlukaPolja } from "./DevizniPrilivOdlukaPolja";
import kartice from "./DetaljKartice.module.css";
import styles from "./OdlukaAutoSendModal.module.css";

type FxModeOdluka = Exclude<FxMode, "prodaj_deo">;

function fokusabilniElementi(kontejner: HTMLElement): HTMLElement[] {
  return Array.from(
    kontejner.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
}

export function OdlukaAutoSendModal() {
  const radioGroupId = useId();
  const naslovId = useId();
  const karticaRef = useRef<HTMLDivElement>(null);

  const pocetnoStanje: OdlukaStanje = { greske: {}, zatvoreno: false };
  const [stanje, action, uToku] = useActionState(odluciAutoSendAction, pocetnoStanje);

  const [autoSendMode, setAutoSendMode] = useState<AutoSendMode>("auto");
  const [fxMode, setFxMode] = useState<FxModeOdluka>("prodaj_sve");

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

  if (stanje.zatvoreno) return null;

  const pregled = tekstPregledaOdluke(autoSendMode, fxMode);

  return (
    <div className={styles.overlay}>
      <div
        ref={karticaRef}
        className={styles.kartica}
        role="dialog"
        aria-modal="true"
        aria-labelledby={naslovId}
        tabIndex={-1}
      >
        <form action={action} className={styles.forma}>
          <div className={styles.naslovGrupa}>
            <span id={naslovId} className={styles.naslov}>
              Kako da obrađujem mejlove banke?
            </span>
            <span className={styles.opis}>Izaberi jednom, a možeš da promeniš kad god hoćeš.</span>
          </div>

          {Object.keys(stanje.greske).length > 0 && (
            <p className={styles.greska} role="alert">
              Nešto nije u redu, pokušaj ponovo.
            </p>
          )}

          <input type="hidden" name="autoSendMode" value={autoSendMode} />
          <input type="hidden" name="fxMode" value={fxMode} />

          <div className={styles.kolone}>
            <div className={styles.kolona}>
              <div className={`${kartice.kartica} ${styles.kartica6b}`}>
                <div className={kartice.naslovRed}>
                  <span className={kartice.naslov}>Kad stigne mejl banke</span>
                </div>
                <OpstiIzborPolja vrednost={autoSendMode} onChange={setAutoSendMode} radioGroupId={radioGroupId} />
              </div>
            </div>
            <div className={styles.kolona}>
              <div className={`${kartice.kartica} ${styles.kartica6b}`}>
                <div className={kartice.naslovRed}>
                  <span className={kartice.naslov}>Devizni priliv: šta radim sa novcem</span>
                </div>
                <DevizniPrilivOdlukaPolja fxMode={fxMode} onChange={setFxMode} radioGroupId={radioGroupId} />
              </div>
            </div>
          </div>

          <div className={styles.pregled}>
            <span>{pregled}</span>
            <span className={styles.pregledNapomena}>Za pojedinog klijenta ovo možeš da promeniš kasnije.</span>
          </div>

          <div className={styles.dugmadTelefon}>
            <Button
              type="submit"
              name="akcija"
              value="ukljuci"
              varijanta="primarno"
              puniRed
              disabled={uToku}
              className={styles.dugmeTelefon}
              data-testid="odluka-ukljuci"
            >
              Uključi automatsku obradu
            </Button>
            <Button
              type="submit"
              name="akcija"
              value="ostavi"
              varijanta="sekundarno"
              puniRed
              disabled={uToku}
              className={styles.dugmeTelefon}
              data-testid="odluka-ostavi"
            >
              Ostavi odobravanje
            </Button>
          </div>

          <div className={styles.dugmadDesktop}>
            <Button type="submit" name="akcija" value="ostavi" varijanta="sekundarno" disabled={uToku} data-testid="odluka-ostavi-desktop">
              Ostavi odobravanje
            </Button>
            <Button type="submit" name="akcija" value="ukljuci" varijanta="primarno" disabled={uToku} data-testid="odluka-ukljuci-desktop">
              Uključi automatsku obradu
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
