// "Počni ovde" (frejm Poc1/PhPoc1) - 5 koraka iz src/lib/pocetna-pocni-ovde.ts.
import Link from "next/link";
import { IkonaKvacica } from "@/components/ui/icons";
import type { KorakPocniOvde } from "@/lib/pocetna-pocni-ovde";
import { brojZavrsenihKoraka } from "@/lib/pocetna-pocni-ovde";
import { KakoDoResenjaLink } from "./KakoDoResenjaLink";
import styles from "./PocniOvdeKartica.module.css";

export function PocniOvdeKartica({ koraci }: { koraci: KorakPocniOvde[] }) {
  const zavrseno = brojZavrsenihKoraka(koraci);
  const napredak = Math.round((zavrseno / koraci.length) * 100);

  return (
    <div className={styles.kartica} data-testid="pocni-ovde-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Počni ovde</span>
        <span className={styles.pilula}>
          {zavrseno} od {koraci.length} koraka
        </span>
      </div>
      <div className={styles.traka}>
        <div className={styles.trakaIspuna} style={{ width: `${napredak}%` }} />
      </div>
      <div className={styles.lista}>
        {koraci.map((korak, indeks) => (
          <div
            key={korak.kljuc}
            className={`${styles.red} ${korak.stanje === "sledece" ? styles.redIstaknut : ""}`}
          >
            <div className={styles.redGornji}>
              <span className={korak.stanje === "zavrseno" ? styles.krugZavrseno : styles.krug}>
                {korak.stanje === "zavrseno" ? <IkonaKvacica size={14} /> : indeks + 1}
              </span>
              <div className={styles.tekst}>
                <span className={korak.stanje === "zavrseno" ? styles.naslovKorakaMuted : styles.naslovKoraka}>
                  {korak.naslov}
                </span>
                <span className={styles.opisKoraka}>
                  {korak.opis}
                  {korak.link && (
                    <>
                      {" "}
                      <KakoDoResenjaLink className={styles.opisLink} />
                    </>
                  )}
                </span>
              </div>
            </div>
            {korak.cta && korak.ruta && (
              <Link
                href={korak.ruta}
                className={korak.stanje === "sledece" ? styles.dugmePrimarno : styles.dugmeSekundarno}
              >
                {korak.cta}
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
