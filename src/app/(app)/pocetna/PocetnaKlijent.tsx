// Zaglavlje (datum/pozdrav/rečenica stanja + dugme "Prilagodi početnu") + Sadrzaj - u JEDNOJ klijentskoj
// komponenti zato što dugme/panel "Prilagodi početnu" (Korak Početna v2) menja raspored koji Sadrzaj
// treba odmah da primeni (bez učitavanja stranice iznova) - oboje moraju da dele isto stanje. Sadrzaj.tsx
// sam ostaje obična (ne-"use client") komponenta - radi i ovde bez izmena, pošto ne radi ništa
// server-only (samo prikazuje prosleđene podatke).
"use client";

import { useState } from "react";
import { pozdravPoDobuDana } from "@/lib/pocetna-status";
import type { SekcijaRasporeda } from "@/lib/pocetna-raspored";
import { naslovDanaPun } from "@/lib/kalendar";
import { Sadrzaj, type PodaciSadrzaja } from "./Sadrzaj";
import { PrilagodiPocetnuPanel } from "./PrilagodiPocetnuPanel";
import styles from "./page.module.css";

export type PodaciZaglavlja = {
  danas: Date;
  ime: string;
  prikaziPocniOvde: boolean;
  recenica: { tekst: string; upozorenje: boolean };
};

export function PocetnaKlijent({
  zaglavlje,
  sadrzaj,
}: {
  zaglavlje: PodaciZaglavlja;
  sadrzaj: Omit<PodaciSadrzaja, "raspored"> & { raspored: SekcijaRasporeda[] };
}) {
  const [raspored, setRaspored] = useState(sadrzaj.raspored);

  return (
    <>
      <div className={styles.zaglavlje}>
        <span className={styles.datum}>{naslovDanaPun(zaglavlje.danas)}</span>
        <div className={styles.pozdravRed}>
          <h1 className={styles.pozdrav}>
            {zaglavlje.prikaziPocniOvde ? "Dobro došao" : pozdravPoDobuDana(zaglavlje.danas.getHours())}
            {zaglavlje.ime ? `, ${zaglavlje.ime}` : ""}
          </h1>
          {!zaglavlje.prikaziPocniOvde && <PrilagodiPocetnuPanel raspored={raspored} onSacuvano={setRaspored} />}
        </div>
        <p className={styles.stanje}>
          <span className={`${styles.tackica} ${zaglavlje.recenica.upozorenje ? styles.tackicaUpozorenje : ""}`} />
          {zaglavlje.recenica.tekst}
        </p>
      </div>
      <Sadrzaj {...sadrzaj} raspored={raspored} />
    </>
  );
}
