"use client";

import { useState } from "react";
import styles from "./KopirajLink.module.css";

export function KopirajLink({ vrednost, children }: { vrednost: string; children: React.ReactNode }) {
  const [kopirano, setKopirano] = useState(false);
  function kopiraj() {
    navigator.clipboard
      .writeText(vrednost)
      .then(() => {
        setKopirano(true);
        setTimeout(() => setKopirano(false), 1800);
      })
      .catch(() => {});
  }
  return (
    <button type="button" className={styles.link} onClick={kopiraj}>
      {kopirano ? "Kopirano" : children}
    </button>
  );
}
