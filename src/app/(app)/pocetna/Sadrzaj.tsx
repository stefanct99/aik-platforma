// Raspored kartica Početne - dva moguća prikaza (ne 5 odvojenih, videti izveštaj):
// - "Počni ovde" (frejm Poc1): PocniOvdeKartica + Limit + Poslednje uplate, BEZ Čeka tebe/Nadolazeći
//   rokovi (onboarding još nije ni blizu gotov).
// - Redovno stanje (frejm Poc2/Dash4_auto/Dash4_ima/Dash4_norez/Dash4_press): Limit (+ upozorenje banera
//   80/90/100%) / Čeka tebe u prvom redu, Poslednje uplate / Nadolazeći rokovi (ili "Dodaj rešenje" kad
//   nema TaxDecision) u drugom - IDENTIČNO za sva četiri Dash4_* stanja, razlika je samo u podacima.
import type { KorakPocniOvde } from "@/lib/pocetna-pocni-ovde";
import type { StavkaCekaTebe } from "@/lib/pocetna-ceka-tebe";
import type { UplataZaPrikaz } from "@/lib/pocetna-uplate";
import type { PoreskiPregled } from "@/lib/porez-pregled-db";
import { PocniOvdeKartica } from "./PocniOvdeKartica";
import { LimitKartica } from "./LimitKartica";
import { LimitUpozorenjeBaner } from "./LimitUpozorenjeBaner";
import { CekaTebeKartica } from "./CekaTebeKartica";
import { PoslednjeUplateKartica } from "./PoslednjeUplateKartica";
import { NadolazeciRokoviKartica } from "./NadolazeciRokoviKartica";
import styles from "./Sadrzaj.module.css";

export type LimitPodaci = { ukupno: number; procenat: number; preostalo: number; projekcija: string | null };

export function Sadrzaj({
  prikaziPocniOvde,
  koraci,
  limit,
  cekaTebe,
  uplate,
  pregled,
  danas,
}: {
  prikaziPocniOvde: boolean;
  koraci: KorakPocniOvde[];
  limit: LimitPodaci;
  cekaTebe: StavkaCekaTebe[];
  uplate: UplataZaPrikaz[];
  pregled: PoreskiPregled | null;
  danas: Date;
}) {
  if (prikaziPocniOvde) {
    return (
      <div className={styles.sadrzaj}>
        <div className={styles.red} data-testid="pocetna-red">
          <div
            className={`${styles.kolonaLeva} ${styles.stavka} ${styles.stavkaPocniOvde}`}
            data-testid="pocetna-kolona"
          >
            <PocniOvdeKartica koraci={koraci} />
          </div>
          <div className={styles.kolonaDesna} data-testid="pocetna-kolona">
            <div className={`${styles.stavka} ${styles.stavkaLimit}`}>
              <LimitKartica {...limit} />
            </div>
            <div className={`${styles.stavka} ${styles.stavkaPoslednjeUplate}`}>
              <PoslednjeUplateKartica uplate={uplate} danas={danas} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.sadrzaj}>
      <LimitUpozorenjeBaner procenat={limit.procenat} preostalo={limit.preostalo} />
      <div className={styles.red} data-testid="pocetna-red">
        <div
          className={`${styles.kolonaLeva} ${styles.stavka} ${styles.stavkaLimit}`}
          data-testid="pocetna-kolona"
        >
          <LimitKartica {...limit} />
        </div>
        <div
          className={`${styles.kolonaDesna} ${styles.stavka} ${styles.stavkaCekaTebe}`}
          data-testid="pocetna-kolona"
        >
          <CekaTebeKartica stavke={cekaTebe} />
        </div>
      </div>
      <div className={styles.red} data-testid="pocetna-red">
        <div
          className={`${styles.kolonaLeva} ${styles.stavka} ${styles.stavkaPoslednjeUplate}`}
          data-testid="pocetna-kolona"
        >
          <PoslednjeUplateKartica uplate={uplate} danas={danas} />
        </div>
        <div
          className={`${styles.kolonaDesna} ${styles.stavka} ${styles.stavkaRokovi}`}
          data-testid="pocetna-kolona"
        >
          <NadolazeciRokoviKartica pregled={pregled} danas={danas} />
        </div>
      </div>
    </div>
  );
}
