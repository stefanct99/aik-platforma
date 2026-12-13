// Baner "Jedan klijent čini X% tvog prihoda" (Korak 9g, frejm Kp12/PhKp12) - isti tokeni/boje kao
// postojeći LimitBaner (Korak 9f): uvoženi stilovi iz LimitBaner.module.css, ne kopija vrednosti.
// Razlika od LimitBanera je SAMO raspored (link je treća kolona na desktopu, ne deo teksta) - u
// UdeoKlijenataBaner.module.css.
import Link from "next/link";
import { IkonaUpozorenje } from "@/components/ui/icons";
import limitStyles from "./LimitBaner.module.css";
import styles from "./UdeoKlijenataBaner.module.css";

export function UdeoKlijenataBaner({
  klijentIme,
  procenat,
}: {
  klijentIme: string;
  procenat: string;
}) {
  const naslov = `Jedan klijent čini ${procenat}% tvog prihoda`;
  const poruka = `${klijentIme} je u poslednjih 12 meseci doneo ${procenat}% prihoda, a to je jedan od 9 kriterijuma testa samostalnosti. Ako je ispunjeno 5 ili više kriterijuma, prihod od tog klijenta se oporezuje kao drugi prihod.`;

  return (
    <div className={`${limitStyles.baner} ${limitStyles.upozorenje}`}>
      <IkonaUpozorenje className={limitStyles.ikonica} />
      <div className={`${limitStyles.tekst} ${styles.tekstKolona}`}>
        <span className={limitStyles.naslov}>{naslov}</span>
        <span className={limitStyles.poruka}>{poruka}</span>
        <span className={styles.linkTelefon}>
          <Link href="/ai" className={limitStyles.link}>
            Pitaj AI
          </Link>
        </span>
      </div>
      <span className={styles.linkDesktop}>
        <Link href="/ai" className={limitStyles.link}>
          Pitaj AI
        </Link>
      </span>
    </div>
  );
}
