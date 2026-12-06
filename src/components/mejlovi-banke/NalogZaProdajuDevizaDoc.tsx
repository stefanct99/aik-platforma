// "Nalog za prodaju deviza" na papiru (Mb12, desni panel "Dokumenta koja šaljem") - Korak "Mejlovi banke
// 3". Isti princip kao RasporedPrilivaDoc.tsx (papir uvek svetao, nezavisno od teme) - čist prikaz, sva
// logika je već urađena u NalogZaProdajuDevizaPodaci (src/lib/mejl-banke-dokumenti.ts).
import type { NalogZaProdajuDevizaPodaci } from "@/lib/mejl-banke-dokumenti";
import styles from "./DokumentPapir.module.css";

function Red({ kljuc, vrednost }: { kljuc: string; vrednost: string }) {
  return (
    <div className={styles.red}>
      <span>{kljuc}</span>
      <b className={styles.redVrednost}>{vrednost}</b>
    </div>
  );
}

export function NalogZaProdajuDevizaDoc({ podaci }: { podaci: NalogZaProdajuDevizaPodaci }) {
  return (
    <div className={styles.papir}>
      <div className={styles.zaglavljeRed}>
        <b className={styles.naslov}>NALOG ZA PRODAJU DEVIZA</b>
        <span>Datum: {podaci.datum}</span>
      </div>
      <div className={styles.dvaStupca}>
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
      <span className={styles.potpis}>Potpis: {podaci.potpis}</span>
    </div>
  );
}
