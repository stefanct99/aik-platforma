import { KopirajPolje } from "@/components/ui/KopirajPolje";
import { KopirajLink } from "./KopirajLink";
import styles from "./PraznoStanjeKartica.module.css";

// Prazno stanje (Mb2/PhMb2) - nijedan mejl banke još nije stigao. Nema ni "Tvoja adresa za prijem"
// kartice ni filtera ni "Podešavanja slanja" dugmeta u ovom stanju (potvrđeno: 0 pojavljivanja u oba
// raw HTML-a) - ovo je JEDINI sadržaj stranice.
function Sadrzaj({ adresa, kolonaKlasa }: { adresa: string; kolonaKlasa: string }) {
  const tekstPredloga = `Poštovani, molim vas da sve obrasce i zahteve za devizne priliv šaljete i na adresu ${adresa}.`;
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
          <span className={styles.korakOpis}>
            Pošalji banci ovaj tekst, ili podesi prosleđivanje u internet bankarstvu.
          </span>
          <div className={styles.tekstPredloga}>{tekstPredloga}</div>
          <span>
            <KopirajLink vrednost={tekstPredloga}>Kopiraj tekst</KopirajLink>
          </span>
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
