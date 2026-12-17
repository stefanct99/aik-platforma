// "Raspored priliva" na papiru (Mb4, desni panel "Dokumenta koja šaljem") - Korak "Mejlovi banke 3".
// Papir je UVEK svetao (bg #fff/#111), nezavisno od teme aplikacije - isti princip kao InvoiceDoc.tsx
// (potvrđeno: i u frejmovoj tamnoj varijanti papir ostaje belog teksta na nameri, ne crta se ponovo
// tamno). Čist prikaz - sva logika (formatiranje, "Nije uneto") je već urađena u RasporedPrilivaPodaci
// (src/lib/mejl-banke-dokumenti.ts), ova komponenta samo crta.
import type { RasporedPrilivaPodaci } from "@/lib/mejl-banke-dokumenti";
import styles from "./DokumentPapir.module.css";

function Red({ kljuc, vrednost }: { kljuc: string; vrednost: string }) {
  return (
    <div className={styles.red}>
      <span>{kljuc}</span>
      <b className={styles.redVrednost}>{vrednost}</b>
    </div>
  );
}

export function RasporedPrilivaDoc({ podaci }: { podaci: RasporedPrilivaPodaci }) {
  return (
    <div className={styles.papir}>
      <div className={styles.zaglavljeRed}>
        <b className={styles.naslov}>OBAVEŠTENJE O PRILIVU</b>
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
      <span className={styles.potpis}>Potpis: {podaci.potpis}</span>
    </div>
  );
}
