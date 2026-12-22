// "Počni ovde" (Korak Početna v2, frejm Pn1/Pn2/PhPn1/PhPn2) - 5 koraka iz src/lib/pocetna-pocni-ovde.ts,
// prikazani kao vertikalni koraci sa linijom koja ih povezuje (razlika od v1 - amber kutija postaje
// svetlozelena, "Kako do rešenja" postaje poseban link pored dugmeta, ne tekst unutar opisa). Tekstovi
// koraka OSTAJU iz src/lib/pocetna-pocni-ovde.ts (zadatak tačka 3 - ne menjati sam, razlike od frejma su
// prijavljene u izveštaju).
import Link from "next/link";
import { IkonaKvacica } from "@/components/ui/icons";
import type { KorakPocniOvde } from "@/lib/pocetna-pocni-ovde";
import { brojZavrsenihKoraka } from "@/lib/pocetna-pocni-ovde";
import { KakoDoResenjaLink } from "./KakoDoResenjaLink";
import styles from "./PocniOvdeKartica.module.css";

function Krug({ indeks, stanje }: { indeks: number; stanje: KorakPocniOvde["stanje"] }) {
  if (stanje === "zavrseno") {
    return (
      <span className={styles.krugZavrseno}>
        <IkonaKvacica size={14} />
      </span>
    );
  }
  if (stanje === "sledece") return <span className={styles.krugTrenutno}>{indeks + 1}</span>;
  return <span className={styles.krugNaredno}>{indeks + 1}</span>;
}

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
          <div key={korak.kljuc} className={styles.korak}>
            <div className={styles.linijaDeo}>
              <Krug indeks={indeks} stanje={korak.stanje} />
              {indeks < koraci.length - 1 && (
                <span
                  className={`${styles.linija} ${korak.stanje === "zavrseno" ? styles.linijaZavrsena : styles.linijaNezavrsena}`}
                />
              )}
            </div>
            <div className={`${styles.sadrzajKoraka} ${korak.stanje === "sledece" ? styles.sadrzajIstaknut : ""}`}>
              <span className={korak.stanje === "zavrseno" ? styles.naslovKorakaMuted : styles.naslovKoraka}>
                {korak.naslov}
              </span>
              <span className={styles.opisKoraka}>{korak.opis}</span>
              {(korak.cta || korak.link) && (
                <div className={styles.akcije}>
                  {korak.cta && korak.ruta && (
                    <Link
                      href={korak.ruta}
                      className={korak.stanje === "sledece" ? styles.dugmePrimarno : styles.dugmeSekundarno}
                    >
                      {korak.cta}
                    </Link>
                  )}
                  {korak.link && <KakoDoResenjaLink className={styles.opisLink} />}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
