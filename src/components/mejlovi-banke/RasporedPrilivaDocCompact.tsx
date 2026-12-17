// "Raspored priliva" na papiru, kompaktna varijanta za telefon (PhMb4, Korak "Mejlovi banke 4") - ISTI
// podaci (RasporedPrilivaPodaci iz src/lib/mejl-banke-dokumenti.ts) kao desktop RasporedPrilivaDoc.tsx,
// drugačiji raspored (videti DokumentPapirCompact.module.css).
import type { RasporedPrilivaPodaci } from "@/lib/mejl-banke-dokumenti";
import styles from "./DokumentPapirCompact.module.css";

function Red({ kljuc, vrednost }: { kljuc: string; vrednost: string }) {
  return (
    <div className={styles.red}>
      <span className={styles.redKljuc}>{kljuc}</span>
      <span className={styles.redVrednost}>{vrednost}</span>
    </div>
  );
}

export function RasporedPrilivaDocCompact({ podaci }: { podaci: RasporedPrilivaPodaci }) {
  return (
    <div className={styles.papir}>
      <div className={styles.zaglavljeRed}>
        <span className={styles.naslov}>OBAVEŠTENJE O PRILIVU</span>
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
          {podaci.jeDinarski ? "Račun" : "IBAN"}: {podaci.iban}
        </div>
      </div>
      <div className={styles.tabela}>
        <Red kljuc="Iznos priliva" vrednost={podaci.iznosPriliva} />
        <Red kljuc="Pošiljalac" vrednost={podaci.posiljalac} />
        <Red kljuc="Faktura br." vrednost={podaci.brojFakture} />
        <Red kljuc="Osnov priliva" vrednost={podaci.osnovPriliva} />
        <Red kljuc="Šifra osnova" vrednost={podaci.sifraOsnova} />
        {podaci.partijaKnjizenja != null && <Red kljuc="Partija knjiženja" vrednost={podaci.partijaKnjizenja} />}
      </div>
      <div className={styles.potpis}>Potpis: {podaci.potpis}</div>
    </div>
  );
}
