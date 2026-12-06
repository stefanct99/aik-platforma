// "Nalog za prodaju deviza" na papiru, kompaktna varijanta za telefon (PhMb12, Korak "Mejlovi banke 4") -
// ISTI podaci (NalogZaProdajuDevizaPodaci) kao desktop NalogZaProdajuDevizaDoc.tsx, drugačiji raspored
// (videti DokumentPapirCompact.module.css).
import type { NalogZaProdajuDevizaPodaci } from "@/lib/mejl-banke-dokumenti";
import styles from "./DokumentPapirCompact.module.css";

function Red({ kljuc, vrednost }: { kljuc: string; vrednost: string }) {
  return (
    <div className={styles.red}>
      <span className={styles.redKljuc}>{kljuc}</span>
      <span className={styles.redVrednost}>{vrednost}</span>
    </div>
  );
}

export function NalogZaProdajuDevizaDocCompact({ podaci }: { podaci: NalogZaProdajuDevizaPodaci }) {
  return (
    <div className={styles.papir}>
      <div className={styles.zaglavljeRed}>
        <span className={styles.naslov}>NALOG ZA PRODAJU DEVIZA</span>
        <span className={styles.datum}>{podaci.datum}</span>
      </div>
      <div className={styles.nalogBanka}>
        <div>
          <b>Nalogodavac:</b>
          <br />
          {podaci.nalogodavac}
          <br />
          PIB: {podaci.pib}
        </div>
        <div>
          <b>Banka:</b>
          <br />
          {podaci.banka}
          <br />
          IBAN: {podaci.iban}
        </div>
      </div>
      <div className={styles.tabela}>
        <Red kljuc="Valuta" vrednost={podaci.valuta} />
        <Red kljuc="Priliv" vrednost={podaci.priliv} />
        <Red kljuc={podaci.naslovProdaje} vrednost={podaci.prodaja} />
        <Red kljuc="Ostaje na deviznom računu" vrednost={podaci.ostaje} />
        <Red kljuc="Račun za priliv dinara" vrednost={podaci.racunDinara} />
        <Red kljuc="Kurs" vrednost={podaci.kurs} />
      </div>
      <div className={styles.potpis}>Potpis: {podaci.potpis}</div>
    </div>
  );
}
