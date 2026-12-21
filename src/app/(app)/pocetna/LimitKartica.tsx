// "Prihod u poslednjih 12 meseci" / limit paušala (frejmovi Poc1/Poc2/Dash4_*).
import { formatNovacBezDecimala, formatNovacKompaktno } from "@/lib/money";
import { LIMIT_PAUSALACA } from "@/lib/pausalni-limit";
import styles from "./LimitKartica.module.css";

export function LimitKartica({
  ukupno,
  procenat,
  preostalo,
  projekcija,
}: {
  ukupno: number;
  procenat: number;
  preostalo: number;
  projekcija: string | null;
}) {
  const upozorenje = procenat >= 80;
  const varijanta = ukupno === 0 ? styles.novo : upozorenje ? styles.upozorenje : styles.normalno;

  return (
    <div className={`${styles.kartica} ${varijanta}`} data-testid="limit-kartica">
      <span className={styles.labela}>Prihod u poslednjih 12 meseci</span>
      <span className={styles.broj}>
        {(ukupno / 100).toLocaleString("sr-RS", { maximumFractionDigits: 0 })}
        <span className={styles.odLimita}>od {formatNovacKompaktno(LIMIT_PAUSALACA, "RSD")}</span>
      </span>
      <div className={styles.traka}>
        <div
          className={`${styles.trakaIspuna} ${upozorenje ? styles.trakaAmber : ""}`}
          style={{ width: `${Math.min(100, procenat)}%` }}
        />
      </div>
      <div className={styles.podnozje}>
        <span>Do limita ostaje {formatNovacBezDecimala(preostalo, "RSD")}</span>
        {projekcija && <span>{projekcija}</span>}
      </div>
    </div>
  );
}
