import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

// akcija (Korak "Porez i rokovi" uskladi sa okvirima, zadatak tačka 1) - opciono dugme desno od
// naslova/podnaslova (frejm Prz1/Prz2 "Dodaj rešenje"), bottom-aligned sa tekstom. Bez akcija prop-a
// ponašanje je NEPROMENJENO za sve ostale pozivaoce (samo naslov/podnaslov, bez reda).
// nivo (zadatak "uskladi zaglavlje i segment sa okvirima", tačka A) - SAMO menja HTML tag (h1/h2), ne i
// izgled: /podesavanja/* podstranice su već koristile h2 (odvojen SettingsPageHeader) jer "Podešavanja"
// sam ima sopstveni h1 na pregledu - ta hijerarhija ostaje, samo se tipografija ujednačava sa ostatkom.
export function PageHeader({
  naslov,
  opis,
  akcija,
  nivo = 1,
}: {
  naslov: string;
  opis?: string;
  akcija?: ReactNode;
  nivo?: 1 | 2;
}) {
  const NaslovOznaka = nivo === 2 ? "h2" : "h1";
  const tekst = (
    <div className={styles.zaglavlje}>
      <NaslovOznaka className={styles.naslov}>{naslov}</NaslovOznaka>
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
