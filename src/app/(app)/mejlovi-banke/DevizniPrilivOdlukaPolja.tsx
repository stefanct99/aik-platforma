// "Devizni priliv: šta radim sa novcem" u prozoru "Kako da obrađujem mejlove banke?" (Mb9/PhMb9, Korak
// 6b) - SUŽEN izbor od DevizniPrilivPolja.tsx (podesavanja/): prozor NEMA polje za procenat, zato nudi
// SAMO "Samo proknjiži, ne prodaj" i "Prodaj ceo priliv automatski" (zadatak - "Prodaj deo priliva" se u
// prozoru ne nudi). Ista RadioKartica.module.css (podesavanja/) - identični pikseli u Mb9 kao u Mb8.
import type { FxMode } from "@/lib/mejl-banke-podesavanja";
import styles from "./podesavanja/RadioKartica.module.css";

type FxModeOdluka = Exclude<FxMode, "prodaj_deo">;

const OPCIJE: { kljuc: FxModeOdluka; naslov: string; opis: string }[] = [
  { kljuc: "proknjizi", naslov: "Samo proknjiži, ne prodaj", opis: "Priliv ostaje na deviznom računu. Ti kasnije biraš da li i koliko prodaješ." },
  { kljuc: "prodaj_sve", naslov: "Prodaj ceo priliv automatski", opis: "Sve se odmah pretvara u dinare i dinarski račun je odmah popunjen." },
];

export function DevizniPrilivOdlukaPolja({
  fxMode,
  onChange,
  radioGroupId,
}: {
  fxMode: FxModeOdluka;
  onChange: (vrednost: FxModeOdluka) => void;
  radioGroupId: string;
}) {
  return (
    <>
      {OPCIJE.map((op) => (
        <label
          key={op.kljuc}
          className={`${styles.opcija} ${fxMode === op.kljuc ? styles.opcijaIzabrana : ""}`}
          data-testid={`odluka-fx-${op.kljuc}`}
        >
          <input
            type="radio"
            name={`odlukaFxMode-${radioGroupId}`}
            className={styles.radio}
            checked={fxMode === op.kljuc}
            onChange={() => onChange(op.kljuc)}
          />
          <span className={styles.sadrzaj}>
            <span className={styles.naslovOpcije}>{op.naslov}</span>
            <span className={styles.opisOpcije}>{op.opis}</span>
          </span>
        </label>
      ))}
      <p className={styles.napomena}>
        Kad se prodaje, banci šaljem i nalog za prodaju deviza. Kod dinarskog priliva nema prodaje: radim
        samo ono što piše u mejlu banke i ceo iznos se knjiži u dinarima.
      </p>
    </>
  );
}
