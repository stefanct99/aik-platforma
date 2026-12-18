import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { KopirajPolje } from "@/components/ui/KopirajPolje";
import { KopirajLink } from "../../KopirajLink";
import styles from "./PodesiUBankiDesktop.module.css";

export function PodesiUBankiDesktop({ adresa }: { adresa: string }) {
  const tekstZahteva = `Poštovani, molim vas da adresu za elektronsku komunikaciju naše firme promenite na ${adresa}, kako bi svi obrasci, zahtevi i obaveštenja ubuduće stizali na tu adresu.`;
  return (
    <div className={styles.desktop} data-testid="podesi-u-banci-desktop">
      <div className={styles.zaglavljeRed}>
        <div className={styles.naslovBlok}>
          <h1 className={styles.naslov}>Mejlovi banke</h1>
          <p className={styles.opis}>Banka mi šalje obrasce, ja ih popunim i vratim.</p>
        </div>
        <Link href="/mejlovi-banke" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}>
          Nazad na mejlove banke
        </Link>
      </div>

      <div className={styles.okvir}>
        <div className={styles.kolona}>
          <div className={styles.naslovBlok}>
            <h2 className={styles.naslov2}>Podesi u banci</h2>
            <p className={styles.opis}>Banka sama menja adresu na koju šalje mejlove tvoje firme.</p>
          </div>

          <div className={styles.korak}>
            <span className={styles.brojKrug}>1</span>
            <div className={styles.korakSadrzaj}>
              <span className={styles.korakNaslov}>Kopiraj našu adresu</span>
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
              <span className={styles.korakNaslov}>Podnesi banci zahtev za promenu adrese</span>
              <span className={styles.korakOpis}>
                U filijali ili preko internet bankarstva, ako banka to nudi. Zatraži da se adresa za
                elektronsku komunikaciju firme promeni na našu.
              </span>
              <div className={styles.tekstPredloga}>{tekstZahteva}</div>
              <span>
                <KopirajLink vrednost={tekstZahteva}>Kopiraj tekst</KopirajLink>
              </span>
            </div>
          </div>

          <div className={styles.korak}>
            <span className={styles.brojKrug}>3</span>
            <div className={styles.korakSadrzaj}>
              <span className={styles.korakNaslov}>Čekaj prvi mejl</span>
              <span className={styles.korakOpis}>
                Posle promene mejlovi banke stižu samo ovde, ne i u tvoj Gmail ili Outlook. Ako želiš da ih
                dobijaš i kod sebe, izaberi automatsko prosleđivanje.
              </span>
              <span>
                <Link href="/mejlovi-banke/uputstvo/prosledjivanje" className={styles.link}>
                  Otvori automatsko prosleđivanje
                </Link>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
