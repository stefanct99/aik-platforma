import { formatStigloMeta } from "@/lib/bank-emails";
import type { IstorijaStavka } from "@/lib/bank-emails-db";
import kartice from "./DetaljKartice.module.css";
import styles from "./IstorijaKartica.module.css";

export function IstorijaKartica({ stavke }: { stavke: IstorijaStavka[] }) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Istorija</span>
      <div className={styles.lista}>
        {stavke.map((s, i) => (
          <div key={i} className={styles.stavka}>
            <span className={styles.tacka} />
            <div className={styles.sadrzaj}>
              <span className={styles.labela}>{s.label}</span>
              <span className={styles.vreme}>{formatStigloMeta(new Date(s.at))}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
