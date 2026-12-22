"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { IkonaUcitavanje } from "@/components/auth-shell/auth-icons";
import { PrviUlazKorak } from "../PrviUlazKorak";
import { IzborRed } from "../IzborRed";
import { sacuvajKorak1Action } from "../actions";
import styles from "../PrviUlaz.module.css";

// Korak 1 (frejmovi BgB1/BgB2/PhBgB1/PhBgB2): bez "Nazad" dugmeta (prvi korak), oba izbora vode na
// Korak 2 (zadatak tačka 1) - izbor se samo čuva za kasniju upotrebu u Delu 2 (uvoz podataka).
export function PocetakForm({ initial }: { initial: boolean }) {
  const [izbor, setIzbor] = useState<boolean>(initial);
  const [uToku, pokreni] = useTransition();

  return (
    <PrviUlazKorak
      korak={1}
      naslov="Imaš li fakture i uplate iz ove godine?"
      podnaslov="Ako ih uvezeš, nalog izgleda kao da radiš sa nama od 1. januara. Limit, uplate, kursevi i rokovi su tačni od prvog dana."
    >
      <div className={styles.izborOmot}>
        <IzborRed
          naslov="Da, uvešću ih"
          opis="Excel, CSV ili PDF. Ja pročitam fajlove, ti proveriš pre nego što se išta upiše."
          preporuceno
          izabran={izbor === true}
          onClick={() => setIzbor(true)}
        />
        <IzborRed
          naslov="Ne, krećem od nule"
          opis="Možeš da uvezeš podatke i kasnije u Podešavanjima."
          izabran={izbor === false}
          onClick={() => setIzbor(false)}
        />
      </div>
      <div className={styles.navRedBezNazad}>
        <Button
          type="button"
          varijanta="primarno"
          disabled={uToku}
          onClick={() => pokreni(async () => sacuvajKorak1Action(izbor))}
        >
          {uToku ? (
            <>
              <IkonaUcitavanje size={20} className={styles.spiner} />
              Čuvam...
            </>
          ) : (
            "Nastavi"
          )}
        </Button>
      </div>
    </PrviUlazKorak>
  );
}
