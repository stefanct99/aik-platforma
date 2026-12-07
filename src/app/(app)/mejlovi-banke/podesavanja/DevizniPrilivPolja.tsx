// "Devizni priliv: šta radim sa novcem" (Mb8/PhMb8, Korak 6a) - isti razlog za radioGroupId kao
// OpstiIzborPolja (dva primerka uvek u DOM-u, Desktop+Telefon).
import type { FxMode } from "@/lib/mejl-banke-podesavanja";
import styles from "./RadioKartica.module.css";

const OPCIJE: { kljuc: FxMode; naslov: string; opis: string }[] = [
  { kljuc: "proknjizi", naslov: "Samo proknjiži, ne prodaj", opis: "Priliv ostaje na deviznom računu. Ti kasnije biraš da li i koliko prodaješ." },
  { kljuc: "prodaj_deo", naslov: "Prodaj deo priliva", opis: "Ti biraš procenat, ostatak ostaje na deviznom računu." },
  { kljuc: "prodaj_sve", naslov: "Prodaj ceo priliv automatski", opis: "Sve se odmah pretvara u dinare i dinarski račun je odmah popunjen." },
];

export function DevizniPrilivPolja({
  fxMode,
  fxSellPercent,
  onChangeFxMode,
  onChangePercent,
  radioGroupId,
  greskaProcenat,
}: {
  fxMode: FxMode;
  fxSellPercent: number;
  onChangeFxMode: (vrednost: FxMode) => void;
  onChangePercent: (vrednost: number) => void;
  radioGroupId: string;
  greskaProcenat?: string;
}) {
  return (
    <>
      {OPCIJE.map((op) => (
        <label
          key={op.kljuc}
          className={`${styles.opcija} ${fxMode === op.kljuc ? styles.opcijaIzabrana : ""}`}
          data-testid={`fx-mode-${op.kljuc}`}
        >
          <input
            type="radio"
            name={`fxMode-${radioGroupId}`}
            className={styles.radio}
            checked={fxMode === op.kljuc}
            onChange={() => onChangeFxMode(op.kljuc)}
          />
          <span className={styles.sadrzaj}>
            <span className={styles.naslovOpcije}>{op.naslov}</span>
            <span className={styles.opisOpcije}>{op.opis}</span>
            {op.kljuc === "prodaj_deo" && fxMode === "prodaj_deo" && (
              <span className={styles.poljeOmot}>
                <span className={styles.labela}>Koliko prodajem</span>
                <span className={styles.procenatOmot}>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={fxSellPercent}
                    onChange={(e) => onChangePercent(Number(e.target.value))}
                    className={styles.procenatInput}
                    data-testid="fx-sell-percent"
                  />
                  <span className={styles.procenatSufiks}>% priliva</span>
                </span>
                {greskaProcenat && <span className={styles.greska}>{greskaProcenat}</span>}
              </span>
            )}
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
