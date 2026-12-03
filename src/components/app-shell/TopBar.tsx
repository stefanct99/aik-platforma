// Gornja traka (spec 5.2, 5.3): na desktopu pretraga + prekidač teme + zvonce + "Nova faktura", na
// telefonu znak + zvonce + avatar. Pretraga je u frejmu, ali bez prave logike (nema pretrage), zato je
// onemogućena, bez izmišljenog sadržaja. Zvonce (Korak 10e-13) ima stvarnu logiku (Zvonce.tsx).

import Link from "next/link";
import { Wordmark } from "@/components/ui/Wordmark";
import { IkonaPlus, IkonaPretraga } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { TopBarTemaPrekidac } from "./TopBarTemaPrekidac";
import { Zvonce, type ObavestenjeZaPrikaz } from "./Zvonce";
import styles from "./TopBar.module.css";

export function TopBar({
  inicijal,
  obavestenja,
  imaNeprocitanih,
}: {
  inicijal: string;
  obavestenja: ObavestenjeZaPrikaz[];
  imaNeprocitanih: boolean;
}) {
  return (
    <div className={styles.traka}>
      <div className={styles.mobilnoLevo}>
        <Link href="/pocetna">
          <Wordmark />
        </Link>
      </div>

      <div className={styles.pretraga} aria-disabled="true">
        <IkonaPretraga size={18} />
        Pretraži fakture, klijente, uplate
      </div>

      <div className={styles.desno}>
        <div className={styles.temaDesktop}>
          <TopBarTemaPrekidac />
        </div>
        <Zvonce obavestenja={obavestenja} imaNeprocitanih={imaNeprocitanih} />
        <Link href="/podesavanja" className={styles.avatarMobilni} aria-label="Podešavanja i profil">
          {inicijal}
        </Link>
        <Link
          href="/fakture/nova"
          className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${styles.novaFakturaDesktop}`}
        >
          <IkonaPlus size={18} /> Nova faktura
        </Link>
      </div>
    </div>
  );
}
