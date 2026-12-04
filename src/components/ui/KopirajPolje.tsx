// Dugme "kopiraj" po polju (izvučeno iz PlacanjeMeseca.tsx u Koraku 10f-2, da ga drawer Kalendara - Kl4 -
// deli sa postojećim "Trajni nalog u banci" tabom, bez duplirane clipboard logike). Povratna informacija
// je inline kvačica na dugmetu (isti obrazac kao svuda u aplikaciji) - NE toast (aplikacija ga nema).
"use client";

import { useState } from "react";
import { IkonaKopiraj, IkonaKvacica } from "./icons";
import styles from "./KopirajPolje.module.css";

export function KopirajPolje({ vrednost, className }: { vrednost: string; className?: string }) {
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
    <button
      type="button"
      className={`${styles.dugme} ${className ?? ""}`}
      onClick={kopiraj}
      aria-label={kopirano ? "Kopirano" : "Kopiraj"}
    >
      {kopirano ? <IkonaKvacica size={16} /> : <IkonaKopiraj size={16} />}
    </button>
  );
}
