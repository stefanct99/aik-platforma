// "Čeka tebe" (frejm Poc2/Dash4_*, spec 7.2 tačka 3) - stavke iz src/lib/pocetna-ceka-tebe.ts.
import Link from "next/link";
import { IkonaSat, IkonaZastavica, IkonaKvacicaKrug } from "@/components/ui/icons";
import type { StavkaCekaTebe } from "@/lib/pocetna-ceka-tebe";
import styles from "./CekaTebeKartica.module.css";

function klasaIkonice(ton: StavkaCekaTebe["ton"]): string {
  if (ton === "crvena") return styles.ikonicaCrvena;
  if (ton === "cilibar") return styles.ikonicaCilibar;
  return styles.ikonicaLimeta;
}

export function CekaTebeKartica({ stavke }: { stavke: StavkaCekaTebe[] }) {
  return (
    <div className={styles.kartica} data-testid="ceka-tebe-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Čeka tebe</span>
        {stavke.length > 0 && <span className={styles.znacka}>{stavke.length}</span>}
      </div>
      {stavke.length === 0 ? (
        <div className={styles.prazno}>
          <span className={styles.praznoIkona}>
            <IkonaKvacicaKrug size={20} />
          </span>
          <span className={styles.praznoTekst}>Nema ničega što čeka tebe.</span>
        </div>
      ) : (
        <div className={styles.lista}>
          {stavke.map((stavka, indeks) => (
            <div key={stavka.kljuc} className={styles.red} data-testid="ceka-red">
              <span className={klasaIkonice(stavka.ton)}>
                {stavka.vrsta === "rok" ? <IkonaSat size={18} /> : <IkonaZastavica size={18} />}
              </span>
              <div className={styles.tekst}>
                <span className={styles.redNaslov}>{stavka.naslov}</span>
                <span className={styles.redOpis}>{stavka.opis}</span>
              </div>
              <Link href={stavka.ruta} className={indeks === 0 ? styles.dugmePrimarno : styles.dugmeSekundarno}>
                {stavka.cta}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
