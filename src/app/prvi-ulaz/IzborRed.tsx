"use client";

import type { ReactNode } from "react";
import { IkonaKvacicaCista } from "@/components/ui/icons";
import styles from "./IzborRed.module.css";

// Red za izbor na koracima "Prvi ulaza" (frejmovi BgB1/BgOb21/BgOb31) - kružić sa kvačicom kad je
// izabran, naslov, opis, opciona "Preporučeno" značka i opcioni dodatni sadržaj ispod opisa (npr.
// "Kako do rešenja" na Koraku 2).
export function IzborRed({
  naslov,
  opis,
  preporuceno,
  izabran,
  onClick,
  extra,
}: {
  naslov: string;
  opis: string;
  preporuceno?: boolean;
  izabran: boolean;
  onClick: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className={`${styles.red} ${izabran ? styles.izabran : ""}`} data-testid="izbor-red">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={izabran}
        className={styles.dugme}
      >
        <span className={`${styles.krug} ${izabran ? styles.izabran : ""}`}>
          {izabran && <IkonaKvacicaCista size={12} strokeWidth={1.6} />}
        </span>
        <span className={styles.sadrzaj}>
          <span className={styles.naslovRed}>
            <span className={styles.naslov} data-testid="bez-preloma">{naslov}</span>
            {preporuceno && (
              <span className={styles.znacka} data-testid="bez-preloma">
                Preporučeno
              </span>
            )}
          </span>
          <span className={styles.opis}>{opis}</span>
        </span>
      </button>
      {extra && <div className={styles.extraOmot}>{extra}</div>}
    </div>
  );
}
