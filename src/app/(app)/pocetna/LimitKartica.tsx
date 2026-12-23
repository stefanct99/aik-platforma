// "Prihod u poslednjih 12 meseci" / limit paušala (frejmovi Poc1/Poc2/Dash4_*).
import { formatNovacBezDecimala, formatNovacKompaktno, formatProcenat } from "@/lib/money";
import { LIMIT_PAUSALACA } from "@/lib/pausalni-limit";
import styles from "./LimitKartica.module.css";

export function LimitKartica({
  ukupno,
  procenat,
  preostalo,
  projekcija,
  naCekanjuLinija,
  prikaziProcenatKaoTekst,
}: {
  ukupno: number;
  procenat: number;
  preostalo: number;
  projekcija: string | null;
  // "Prihod na čekanju" (zadatak, frejm PnK1) - treći red u podnožju, SAMO kad ima prihoda na čekanju
  // (zadatak tačka 5: "samo kad ima stavki"). Opciono (undefined/null) - Početna ovu karticu i dalje
  // koristi bez njega, ništa se tamo ne menja.
  naCekanjuLinija?: string | null;
  // "Prihod na čekanju" (zadatak, frejm PnK1 - raw HTML doslovno ima i "Limit za paušalce 79,6%" kao
  // tekst, pored trake) - OPCIONO (undefined na Početnoj, njen frejm Poc1/Poc2 NEMA ovaj tekst, samo
  // traku - ne menja se ovde, samo Knjiga prihoda ga uključuje da ne izgubi procenat kao tekst koji su
  // postojeći e2e testovi (limit-baner.spec.ts, obrisi-prihod.spec.ts) već proveravali pre ovog zadatka).
  prikaziProcenatKaoTekst?: boolean;
}) {
  const upozorenje = procenat >= 80;
  const varijanta = ukupno === 0 ? styles.novo : upozorenje ? styles.upozorenje : styles.normalno;

  return (
    <div className={`${styles.kartica} ${varijanta}`} data-testid="limit-kartica">
      <span className={styles.labela}>Prihod u poslednjih 12 meseci</span>
      <span className={styles.broj} data-testid="limit-broj">
        {(ukupno / 100).toLocaleString("sr-RS", { maximumFractionDigits: 0 })}
        <span className={styles.odLimita}>od {formatNovacKompaktno(LIMIT_PAUSALACA, "RSD")}</span>
      </span>
      <div className={styles.traka}>
        <div
          className={`${styles.trakaIspuna} ${upozorenje ? styles.trakaAmber : ""}`}
          style={{ width: `${Math.min(100, procenat)}%` }}
        />
      </div>
      {prikaziProcenatKaoTekst && (
        <div className={styles.podnozje} data-testid="limit-procenat-tekst">
          <span>Limit za paušalce {formatProcenat(procenat)}%</span>
        </div>
      )}
      <div className={styles.podnozje}>
        <span>Do limita ostaje {formatNovacBezDecimala(preostalo, "RSD")}</span>
        {projekcija && <span>{projekcija}</span>}
      </div>
      {naCekanjuLinija && <div className={styles.podnozje}>{naCekanjuLinija}</div>}
    </div>
  );
}
