// "Tvoja adresa za prijem" (Mb8/PhMb8, Korak 6a) - SAMO prikaz i kopiranje, bez forme (adresa se ne
// menja ovde). Razlikuje se od AdresaKartica.tsx (Mb1): na desktopu (Mb8) adresa PRELAMA red
// (word-break: break-all, min-height 44px), a na telefonu (PhMb8) je fiksne visine 44px i skraćena tri
// tačkice (overflow:hidden/text-overflow:ellipsis/white-space:nowrap) - potvrđeno u oba raw HTML-a,
// zato nova (ne deljena) kartica, sa razlikom rešenom preko CSS media querija na 1280px.
import { KopirajPolje } from "@/components/ui/KopirajPolje";
import kartice from "../DetaljKartice.module.css";
import styles from "./AdresaZaPrijemKartica.module.css";

export function AdresaZaPrijemKartica({ adresa }: { adresa: string }) {
  return (
    <>
      <div className={kartice.naslovRed}>
        <span className={kartice.naslov}>Tvoja adresa za prijem</span>
      </div>
      <div className={styles.adresaBox}>
        <span className={styles.adresaTekst}>{adresa}</span>
        <KopirajPolje vrednost={adresa} />
      </div>
      <p className={styles.opis}>Banka treba da šalje obrasce i na ovu adresu. Odgovaram na adresu koju banka napiše u mejlu.</p>
    </>
  );
}
