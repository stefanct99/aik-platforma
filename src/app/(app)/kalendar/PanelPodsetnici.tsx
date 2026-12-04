// Panel "Podsetnici" (Korak 10f-4, Kl7 drawer desktop / PhKl7 donji list telefon, ispravka) - mere su date
// direktno u zadatku (frejmovi nisu dostupni u ovom repozitorijumu, videti izveštaj). Sva 4 "radeća"
// prekidača ("Obaveštenje u aplikaciji" + "7 dana ranije"/"3 dana ranije"/"Na dan roka") se sad čitaju/čuvaju
// preko NotificationSettings (rokoviPush + rokoviSedamDana/rokoviTriDana/rokoviNaDan, migracija
// korak_10f4_rokovi_po_ponudi) - "Sačuvaj" šalje sva 4 u JEDNOM pozivu (sacuvajPodsetnikeAction).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import dugmeStyles from "@/components/ui/Button.module.css";
import { Toggle } from "@/components/ui/Toggle";
import { IkonaX, IkonaUpozorenje } from "@/components/ui/icons";
import { sacuvajPodsetnikeAction } from "./actions";
import styles from "./PanelPodsetnici.module.css";

function Red({
  naslov,
  opis,
  on,
  onChange,
  uskoro,
}: {
  naslov: string;
  opis: string;
  on: boolean;
  onChange: (vrednost: boolean) => void;
  uskoro?: boolean;
}) {
  return (
    <div className={styles.red}>
      <div className={`${styles.redTekst} ${uskoro ? styles.redTekstUskoro : ""}`}>
        <span className={styles.redNaslovRed}>
          <span className={styles.redNaslov}>{naslov}</span>
          {uskoro && <span className={styles.pilulaUskoro}>Uskoro</span>}
        </span>
        <span className={styles.redOpis}>{opis}</span>
      </div>
      <Toggle
        on={on}
        onChange={onChange}
        label={naslov}
        disabled={uskoro}
        className={uskoro ? styles.prekidacUskoro : undefined}
      />
    </div>
  );
}

export type PocetnoStanjePodsetnika = {
  obavestenjeUAplikaciji: boolean;
  sedamDana: boolean;
  triDana: boolean;
  naDan: boolean;
};

export function PanelPodsetnici({
  vrsta,
  zatvoriHref,
  pocetnoStanje,
}: {
  vrsta: "drawer" | "sheet";
  zatvoriHref: string;
  pocetnoStanje: PocetnoStanjePodsetnika;
}) {
  const router = useRouter();
  const [obavestenjeUAplikaciji, setObavestenjeUAplikaciji] = useState(pocetnoStanje.obavestenjeUAplikaciji);
  const [sedamDana, setSedamDana] = useState(pocetnoStanje.sedamDana);
  const [triDana, setTriDana] = useState(pocetnoStanje.triDana);
  const [naDan, setNaDan] = useState(pocetnoStanje.naDan);
  const [uToku, setUToku] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  async function sacuvaj() {
    setUToku(true);
    setGreska(null);
    const rezultat = await sacuvajPodsetnikeAction({ obavestenjeUAplikaciji, sedamDana, triDana, naDan });
    if (!rezultat.ok) {
      setGreska(rezultat.razlog);
      setUToku(false);
      return;
    }
    router.push(zatvoriHref);
  }

  const greskaElement = greska && (
    <span className={styles.greska}>
      <IkonaUpozorenje size={14} />
      {greska}
    </span>
  );

  return (
    <>
      {vrsta === "drawer" && (
        <div className={styles.zaglavlje}>
          <h2 className={styles.naslov}>Podsetnici</h2>
          <Link href={zatvoriHref} className={styles.dugmeX} aria-label="Zatvori">
            <IkonaX size={18} />
          </Link>
        </div>
      )}
      <div className={vrsta === "drawer" ? styles.telo : `${styles.telo} ${styles.teloList}`}>
        <section className={styles.sekcija}>
          <span className={styles.oznakaSekcije}>Kako te podsećam</span>
          <Red
            naslov="Obaveštenje u aplikaciji"
            opis="Zvonce i obaveštenje na telefonu"
            on={obavestenjeUAplikaciji}
            onChange={setObavestenjeUAplikaciji}
          />
          <Red naslov="Mejl" opis="Na adresu tvog naloga" on={false} onChange={() => {}} uskoro />
        </section>
        <section className={styles.sekcija}>
          <span className={styles.oznakaSekcije}>Kada</span>
          <Red naslov="7 dana ranije" opis="Za rokove prema državi" on={sedamDana} onChange={setSedamDana} />
          <Red naslov="3 dana ranije" opis="Za rokove prema državi" on={triDana} onChange={setTriDana} />
          <Red naslov="Na dan roka" opis="Ujutru u 09:00" on={naDan} onChange={setNaDan} />
          <Red naslov="Kad faktura kasni" opis="Svakih 7 dana dok se ne plati" on={false} onChange={() => {}} uskoro />
        </section>
        {vrsta === "sheet" && (
          <>
            {greskaElement}
            <Button
              type="button"
              varijanta="primarno"
              className={styles.dugmePunaSirina}
              disabled={uToku}
              onClick={() => void sacuvaj()}
            >
              {uToku ? "Čuvam..." : "Sačuvaj"}
            </Button>
          </>
        )}
      </div>
      {vrsta === "drawer" && (
        <div className={styles.podnozje}>
          {greskaElement}
          <Link
            href={zatvoriHref}
            className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugmeMali} ${styles.linkDugme}`}
          >
            Odustani
          </Link>
          <Button
            type="button"
            varijanta="primarno"
            className={styles.dugmeMali}
            disabled={uToku}
            onClick={() => void sacuvaj()}
          >
            {uToku ? "Čuvam..." : "Sačuvaj"}
          </Button>
        </div>
      )}
    </>
  );
}
