import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

// akcija (Korak "Porez i rokovi" uskladi sa okvirima, zadatak tačka 1) - opciono dugme desno od
// naslova/podnaslova (frejm Prz1/Prz2 "Dodaj rešenje"), bottom-aligned sa tekstom. Bez akcija prop-a
// ponašanje je NEPROMENJENO za sve ostale pozivaoce (samo naslov/podnaslov, bez reda).
export function PageHeader({
  naslov,
  opis,
  akcija,
}: {
  naslov: string;
  opis?: string;
  akcija?: ReactNode;
}) {
  const tekst = (
    <div className={styles.zaglavlje}>
      <h1 className={styles.naslov}>{naslov}</h1>
      {opis && <p className={styles.opis}>{opis}</p>}
    </div>
  );
  if (!akcija) return tekst;
  return (
    <div className={styles.red}>
      {tekst}
      <div className={styles.akcije}>{akcija}</div>
    </div>
  );
}
