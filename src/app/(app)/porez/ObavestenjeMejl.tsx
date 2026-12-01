// Obaveštenje "Rešenje je stiglo mejlom" (Korak 10e-10, okvir "Porez i rokovi: rešenje stiglo mejlom") -
// čisto prikazna komponenta (bez sopstvenog stanja, bez "use client") - prikazuje se SAMO kad
// imaMejlObavestenje (porez-pregled-db.ts) vrati true. Dugme vodi na POSTOJEĆI ekran za pregled/potvrdu
// (/porez/dodaj-resenje, koji već spaja nepotvrđene uploade - Korak 10e-7c) - ništa novo tamo.
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { IkonaMejlovi } from "@/components/ui/icons";
import styles from "./ObavestenjeMejl.module.css";

export function ObavestenjeMejl() {
  return (
    <div className={styles.obavestenje}>
      <div className={styles.gornjiRed}>
        <span className={styles.ikona}>
          <IkonaMejlovi size={20} />
        </span>
        <div className={styles.tekst}>
          <span className={styles.naslov}>Rešenje je stiglo mejlom</span>
          <span className={styles.opis}>
            {/* Desktop/tablet: pun opis. Telefon (CSS ispod): kraći, bez "da ih uvedem u mesečne
                obaveze" - zadatak, dva različita teksta po širini ekrana. */}
            <span className={styles.opisPuno}>
              Pročitao sam ga. Proveri iznose pa potvrdi, da ih uvedem u mesečne obaveze.
            </span>
            <span className={styles.opisKratko}>Pročitao sam ga. Proveri iznose pa potvrdi.</span>
          </span>
        </div>
      </div>
      <Link
        href="/porez/dodaj-resenje"
        className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${styles.dugme}`}
      >
        Proveri i potvrdi
      </Link>
    </div>
  );
}
