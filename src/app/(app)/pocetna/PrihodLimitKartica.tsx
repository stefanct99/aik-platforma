// "Prihod i limit" (Korak Početna v2, frejm Po1/PhPo1) - veliki tamnozeleni prikaz koji spaja "Prihod u
// [godina]. godini" (levo) + "Limit za paušalce" (desno) + grafikon prihoda po mesecima (Godina/6 meseci)
// ispod, SAMO u redovnom stanju (ne u "Počni ovde" - tamo ostaje stara LimitKartica, frejm Pn1 je potvrdio
// IDENTIČAN tekst/izgled staroj kartici). Klijentska komponenta zbog tabova Godina/6 meseci + hover
// tooltip na grafikonu.
"use client";

import { useState } from "react";
import { formatNovacBezDecimala, formatProcenat } from "@/lib/money";
import { LIMIT_PAUSALACA } from "@/lib/pausalni-limit";
import type { PrihodGodisnje, TackaGrafikonaPrihoda } from "@/lib/pocetna-prihod-godisnje";
import styles from "./PrihodLimitKartica.module.css";

export type LimitPodaci = { ukupno: number; procenat: number; preostalo: number; projekcija: string | null };

function formatBrojDinara(iznosRsd: number): string {
  return Math.round(iznosRsd / 100).toLocaleString("sr-RS");
}

function Grafikon({ tacke }: { tacke: TackaGrafikonaPrihoda[] }) {
  const [hoverIndeks, setHoverIndeks] = useState<number | null>(null);

  if (tacke.length === 0) return null;
  const max = Math.max(...tacke.map((t) => t.iznosRsd), 0);
  const min = Math.min(...tacke.map((t) => t.iznosRsd), 0);
  const raspon = max - min || 1;

  const tackeXY = tacke.map((t, i) => ({
    x: tacke.length === 1 ? 50 : (i / (tacke.length - 1)) * 100,
    y: 90 - ((t.iznosRsd - min) / raspon) * 80,
  }));

  const linija = tackeXY.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x},${p.y}`).join(" ");
  const povrsina = `${linija} L ${tackeXY[tackeXY.length - 1].x},100 L ${tackeXY[0].x},100 Z`;
  const sirinaTrake = 100 / tacke.length;
  const hover = hoverIndeks !== null ? { tacka: tacke[hoverIndeks], xy: tackeXY[hoverIndeks] } : null;

  return (
    <div className={styles.grafikon}>
      {hover && (
        <div
          className={styles.tooltip}
          style={{ left: `${hover.xy.x}%`, top: `${hover.xy.y}%` }}
        >
          <span className={styles.tooltipVrednost}>{formatBrojDinara(hover.tacka.iznosRsd)} din</span>
          <span className={styles.tooltipMesec}>za {hover.tacka.nazivMeseca}</span>
        </div>
      )}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={styles.svg} aria-hidden="true">
        <path d={povrsina} className={styles.povrsina} />
        <path d={linija} className={styles.linija} fill="none" />
        {hover && <circle cx={hover.xy.x} cy={hover.xy.y} r={1.8} className={styles.tacka} />}
      </svg>
      <div className={styles.trakeZaHover}>
        {tacke.map((t, i) => (
          <button
            key={t.kljucMeseca}
            type="button"
            className={styles.trakaZaHover}
            style={{ width: `${sirinaTrake}%` }}
            onMouseEnter={() => setHoverIndeks(i)}
            onMouseLeave={() => setHoverIndeks(null)}
            onFocus={() => setHoverIndeks(i)}
            onBlur={() => setHoverIndeks(null)}
            aria-label={`${formatBrojDinara(t.iznosRsd)} din za ${t.nazivMeseca}`}
          />
        ))}
      </div>
      <div className={styles.oznakeOsaX}>
        {tacke.map((t) => (
          <span key={t.kljucMeseca} className={styles.oznakaOseX}>
            {t.nazivMeseca}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PrihodLimitKartica({
  limit,
  prihodGodisnje,
  grafikonGodina,
  grafikonSestMeseci,
}: {
  limit: LimitPodaci;
  prihodGodisnje: PrihodGodisnje;
  grafikonGodina: TackaGrafikonaPrihoda[];
  grafikonSestMeseci: TackaGrafikonaPrihoda[];
}) {
  const [opseg, setOpseg] = useState<"godina" | "sest-meseci">("godina");
  const upozorenje = limit.procenat >= 80;
  const tacke = opseg === "godina" ? grafikonGodina : grafikonSestMeseci;

  return (
    <div className={`${styles.kartica} ${upozorenje ? styles.upozorenje : styles.normalno}`} data-testid="prihod-limit-kartica">
      <div className={styles.gornjiDeo}>
        <div className={styles.prihodDeo}>
          <span className={styles.labela}>Prihod u {prihodGodisnje.godina}. godini</span>
          <span className={styles.broj}>
            {Math.trunc(prihodGodisnje.iznosRsd / 100).toLocaleString("sr-RS")}
            <span className={styles.decimale}>,{String(Math.round(prihodGodisnje.iznosRsd % 100)).padStart(2, "0")}</span>{" "}
            <span className={styles.jedinica}>din</span>
          </span>
          {prihodGodisnje.promenaProcenat !== null && (
            <span className={styles.promena}>
              {prihodGodisnje.promenaProcenat >= 0 ? "↗" : "↘"} {formatProcenat(Math.abs(prihodGodisnje.promenaProcenat))} % {prihodGodisnje.promenaProcenat >= 0 ? "više" : "manje"} nego {prihodGodisnje.godinaProsla}.
            </span>
          )}
        </div>
        <div className={styles.limitDeo}>
          <div className={styles.limitZaglavlje}>
            <span className={styles.labela}>Limit za paušalce</span>
            <span className={styles.procenat}>{formatProcenat(limit.procenat)} %</span>
          </div>
          <div className={styles.traka}>
            <div
              className={`${styles.trakaIspuna} ${upozorenje ? styles.trakaAmber : ""}`}
              style={{ width: `${Math.min(100, limit.procenat)}%` }}
            />
          </div>
          <span className={styles.ostalo}>
            Ostalo {formatNovacBezDecimala(limit.preostalo, "RSD")} od {formatNovacBezDecimala(LIMIT_PAUSALACA, "RSD")}
          </span>
        </div>
      </div>
      <div className={styles.tabovi}>
        <button type="button" className={`${styles.tab} ${opseg === "godina" ? styles.tabAktivan : ""}`} onClick={() => setOpseg("godina")}>
          Godina
        </button>
        <button type="button" className={`${styles.tab} ${opseg === "sest-meseci" ? styles.tabAktivan : ""}`} onClick={() => setOpseg("sest-meseci")}>
          6 meseci
        </button>
      </div>
      <Grafikon tacke={tacke} />
    </div>
  );
}
