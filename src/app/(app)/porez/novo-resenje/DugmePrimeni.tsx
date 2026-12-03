// "Primeni nove iznose" (Korak 10e-12, PorNov) - isti obrazac kao EkranProvere.potvrdi()
// (DodajResenjeForm.tsx, Korak 10e-3): akcija se poziva direktno (ne kao <form action>), uspeh baca
// redirect unutar akcije (ovaj kod se tad ne izvršava), neuspeh prikazuje grešku na istom mestu i vraća
// dugme u normalno stanje. Zajedničko za OBE grane (upload/mejl preko postojeće potvrdiResenjeAction,
// ručni unos preko primeniNacrtNovogResenjaAction) - obe vraćaju isti oblik (SacuvajRucniUnosRezultat).
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { IkonaUpozorenje } from "@/components/ui/icons";
import styles from "./NovoResenjeEkran.module.css";

type RezultatPrimene = { ok: true; decisionId: string; jePrvoResenje: boolean } | { ok: false; razlog: string };

export function DugmePrimeni({ primeni }: { primeni: () => Promise<RezultatPrimene> }) {
  const [greska, setGreska] = useState<string | null>(null);
  const [uToku, setUToku] = useState(false);

  async function onClick() {
    setUToku(true);
    setGreska(null);
    const rezultat = await primeni();
    // Uspeh preusmerava (redirect baca unutar akcije) - ovaj kod se tada ne izvršava.
    if (!rezultat.ok) {
      setGreska(rezultat.razlog);
      setUToku(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        varijanta="primarno"
        puniRed
        className={styles.dugme}
        disabled={uToku}
        onClick={() => void onClick()}
      >
        {uToku ? "Primenjujem..." : "Primeni nove iznose"}
      </Button>
      {greska && (
        <span className={styles.greska}>
          <IkonaUpozorenje size={16} />
          {greska}
        </span>
      )}
    </>
  );
}
