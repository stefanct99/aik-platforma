// Gornja traka (spec 5.2, 5.3): na desktopu pretraga + prekidač teme + zvonce + "Nova faktura", na
// telefonu znak + pretraga + zvonce + avatar. Zvonce (Korak 10e-13) ima stvarnu logiku (Zvonce.tsx).
// Pretraga (zadatak "Zvono, meni korisnika i pretraga") i meni korisnika (UserMenu, telefon: avatar)
// takođe sada imaju stvarnu logiku - videti GlobalnaPretraga.tsx/UserMenu.tsx.

import Link from "next/link";
import { Wordmark } from "@/components/ui/Wordmark";
import { IkonaPlus } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { TopBarTemaPrekidac } from "./TopBarTemaPrekidac";
import { Zvonce, type ObavestenjeZaPrikaz } from "./Zvonce";
import { GlobalnaPretraga } from "./GlobalnaPretraga";
import { UserMenu } from "./UserMenu";
import styles from "./TopBar.module.css";

export function TopBar({
  ime,
  firma,
  inicijal,
  obavestenja,
  imaNeprocitanih,
}: {
  ime: string;
  firma: string;
  inicijal: string;
  obavestenja: ObavestenjeZaPrikaz[];
  imaNeprocitanih: boolean;
}) {
  return (
    <div className={styles.traka}>
      <div className={styles.mobilnoLevo} data-testid="topbar-logo">
        <Link href="/pocetna">
          <Wordmark />
        </Link>
      </div>

      <div className={styles.pretraga}>
        <GlobalnaPretraga prikaz="desktop" />
      </div>

      <div className={styles.desno}>
        <div className={styles.pretragaTelefon}>
          <GlobalnaPretraga prikaz="telefon" />
        </div>
        <div className={styles.temaDesktop}>
          <TopBarTemaPrekidac />
        </div>
        <Zvonce obavestenja={obavestenja} imaNeprocitanih={imaNeprocitanih} />
        <div className={styles.korisnikTelefon}>
          <UserMenu ime={ime} firma={firma} inicijal={inicijal} prikaz="telefon" />
        </div>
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
