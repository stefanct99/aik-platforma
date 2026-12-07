// "Šta radim kad stigne mejl banke" (Mb8/PhMb8, Korak 6a) - deljeno između Desktop/Telefon (koje su UVEK
// oba u DOM-u, videti PodesavanjaSlanjaDesktop/Telefon.tsx), zato name mora biti jedinstven PO PRIMERKU
// (radioGroupId dolazi od useId() u pozivaocu - isti obrazac kao StaDaUradimKartica, Korak 5).
import type { AutoSendMode } from "@/lib/mejl-banke-podesavanja";
import styles from "./RadioKartica.module.css";

const OPCIJE: { kljuc: AutoSendMode; naslov: string; opis: string }[] = [
  { kljuc: "ask", naslov: "Tražim tvoje odobrenje", opis: "Pripremim dokumenta, a ti pregledaš i odobriš. Preporučeno." },
  { kljuc: "auto", naslov: "Šaljem automatski, bez pitanja", opis: "Pripremim i odmah vratim banci. Obavestim te kad je poslato." },
];

export function OpstiIzborPolja({
  vrednost,
  onChange,
  radioGroupId,
}: {
  vrednost: AutoSendMode;
  onChange: (vrednost: AutoSendMode) => void;
  radioGroupId: string;
}) {
  return (
    <>
      {OPCIJE.map((op) => (
        <label
          key={op.kljuc}
          className={`${styles.opcija} ${vrednost === op.kljuc ? styles.opcijaIzabrana : ""}`}
          data-testid={`opsti-izbor-${op.kljuc}`}
        >
          <input
            type="radio"
            name={`opstiIzbor-${radioGroupId}`}
            className={styles.radio}
            checked={vrednost === op.kljuc}
            onChange={() => onChange(op.kljuc)}
          />
          <span className={styles.sadrzaj}>
            <span className={styles.naslovOpcije}>{op.naslov}</span>
            <span className={styles.opisOpcije}>{op.opis}</span>
          </span>
        </label>
      ))}
    </>
  );
}
