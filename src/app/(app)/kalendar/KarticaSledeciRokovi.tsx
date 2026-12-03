// Kartica "Sledeći rokovi" (Kl1/PhKl1, ispravka 10f-1) - deljena između desktop i telefon prikaza.
import { formatNovacKompaktno } from "@/lib/money";
import { naslovDana, type KalendarDogadjaj } from "@/lib/kalendar";
import { IKONA_TIPA } from "./tipDogadjaja";
import tipStyles from "./TipoviBoja.module.css";
import styles from "./KarticaSledeciRokovi.module.css";

export function KarticaSledeciRokovi({ dogadjaji, danas }: { dogadjaji: KalendarDogadjaj[]; danas: Date }) {
  return (
    <div className={styles.kartica}>
      <span className={styles.naslov}>Sledeći rokovi</span>
      {dogadjaji.length === 0 ? (
        <span className={styles.prazno}>Nema predstojećih rokova.</span>
      ) : (
        <ul className={styles.lista}>
          {dogadjaji.map((d) => {
            const Ikona = IKONA_TIPA[d.tip];
            return (
              <li key={d.kljuc} className={styles.red}>
                <span className={`${styles.ikonaKrug} ${tipStyles[`bg${kapitalizuj(d.tip)}`]}`}>
                  <Ikona size={18} className={tipStyles[`text${kapitalizuj(d.tip)}`]} />
                </span>
                <span className={styles.tekst}>
                  <span className={styles.rokNaslov}>{d.naslov}</span>
                  <span className={styles.rokDatum}>{naslovDana(d.datum, danas)}</span>
                </span>
                <span className={styles.iznos}>{d.iznosPara == null ? "—" : formatNovacKompaktno(d.iznosPara, d.valuta)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function kapitalizuj<T extends string>(s: T): Capitalize<T> {
  return (s.charAt(0).toUpperCase() + s.slice(1)) as Capitalize<T>;
}
