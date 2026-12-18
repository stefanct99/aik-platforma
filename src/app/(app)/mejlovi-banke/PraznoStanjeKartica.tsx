import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { KopirajPolje } from "@/components/ui/KopirajPolje";
import styles from "./PraznoStanjeKartica.module.css";

// Prazno stanje (Mb31/PhMb31, Korak 9j) - nijedan mejl banke još nije stigao. Nema ni "Tvoja adresa za
// prijem" kartice ni filtera ni "Podešavanja slanja" dugmeta u ovom stanju (0 pojavljivanja u oba raw
// HTML-a) - ovo je JEDINI sadržaj stranice. Korak 2 ("Javi banci") je PROMENJEN u odnosu na stariju verziju
// (bio je jedan predloženi tekst + "Kopiraj tekst") - sad nudi dve kartice ("Podesi u banci" i "Automatsko
// prosleđivanje"), svaka sa sopstvenim uputstvom (videti mejlovi-banke/uputstvo/*).
function Sadrzaj({ adresa, kolonaKlasa }: { adresa: string; kolonaKlasa: string }) {
  return (
    <div className={kolonaKlasa}>
      <div className={styles.naslovBlok}>
        <span className={styles.naslov}>Još nije stigao nijedan mejl banke</span>
        <p className={styles.opis}>Da bih radio umesto tebe, banka treba da šalje obrasce i na moju adresu.</p>
      </div>

      <div className={styles.korak}>
        <span className={styles.brojKrug}>1</span>
        <div className={styles.korakSadrzaj}>
          <span className={styles.korakNaslov}>Kopiraj svoju adresu</span>
          <span className={styles.korakOpis}>Ovo je adresa na koju banka treba da šalje.</span>
          <div className={styles.adresaBox}>
            <span className={styles.adresaTekst}>{adresa}</span>
            <KopirajPolje vrednost={adresa} />
          </div>
        </div>
      </div>

      <div className={styles.korak}>
        <span className={styles.brojKrug}>2</span>
        <div className={styles.korakSadrzaj}>
          <span className={styles.korakNaslov}>Javi banci</span>
          <span className={styles.korakOpis}>Izaberi kako će banka da šalje mejlove na moju adresu.</span>
          <div className={styles.javiBankiRed}>
            <div className={styles.javiBankiKartica}>
              <span className={styles.korakNaslov}>Podesi u banci</span>
              <span className={styles.korakOpis}>Banka menja adresu firme, mejlovi stižu samo ovde.</span>
              <Link
                href="/mejlovi-banke/uputstvo/podesi-u-banci"
                className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}
              >
                Otvori uputstvo
              </Link>
            </div>
            <div className={styles.javiBankiKartica}>
              <span className={styles.korakNaslov}>Automatsko prosleđivanje</span>
              <span className={styles.korakOpis}>Mejlovi i dalje stižu tebi, a kopija ide meni.</span>
              <Link
                href="/mejlovi-banke/uputstvo/prosledjivanje"
                className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}
              >
                Otvori uputstvo
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.korak}>
        <span className={styles.brojKrug}>3</span>
        <div className={styles.korakSadrzaj}>
          <span className={styles.korakNaslov}>Čekaj prvi mejl</span>
          <span className={styles.korakOpis}>Čim stigne, pročitam ga i pripremim dokumenta. Obavestiću te.</span>
        </div>
      </div>
    </div>
  );
}

export function PraznoStanjeKartica({ adresa, isMobile }: { adresa: string; isMobile: boolean }) {
  if (isMobile) {
    return (
      <div className={styles.okvirTelefon}>
        <Sadrzaj adresa={adresa} kolonaKlasa={styles.kolonaTelefon} />
      </div>
    );
  }
  return (
    <div className={styles.okvirDesktop}>
      <Sadrzaj adresa={adresa} kolonaKlasa={styles.kolona} />
    </div>
  );
}
