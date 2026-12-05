import { KopirajPolje } from "@/components/ui/KopirajPolje";
import { KopirajLink } from "./KopirajLink";
import styles from "./AdresaKartica.module.css";

// "Tvoja adresa za prijem" (Mb1 desktop / PhMb1 telefon). "Kako da javim banci" postoji SAMO na
// desktopu (potvrđeno: 0 pojavljivanja na PhMb1 raw HTML) - kopira predlog teksta banci, isti princip
// kao "Kopiraj tekst" u praznom stanju (nema toast u aplikaciji, videti KopirajPolje.tsx).
export function AdresaKartica({
  adresa,
  statusTekst,
  isMobile,
}: {
  adresa: string;
  statusTekst: string;
  isMobile: boolean;
}) {
  if (isMobile) {
    return (
      <div className={styles.telefon}>
        <span className={styles.telefonNaslov}>Tvoja adresa za prijem</span>
        <div className={styles.adresaBox}>
          <span className={styles.adresaTekst}>{adresa}</span>
          <KopirajPolje vrednost={adresa} />
        </div>
        <div className={styles.status}>
          <span className={styles.tacka} />
          {statusTekst}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.desktop}>
      <div className={styles.desktopNaslovBlok}>
        <span className={styles.naslov}>Tvoja adresa za prijem</span>
        <div className={styles.status}>
          <span className={styles.tacka} />
          {statusTekst}
        </div>
      </div>
      <div className={styles.desktopAdresaBlok}>
        <div className={styles.adresaBox}>
          <span className={styles.adresaTekst}>{adresa}</span>
          <KopirajPolje vrednost={adresa} />
        </div>
      </div>
      <KopirajLink vrednost={`Molim da obrasce šalje i na ${adresa}.`}>Kako da javim banci</KopirajLink>
    </div>
  );
}
