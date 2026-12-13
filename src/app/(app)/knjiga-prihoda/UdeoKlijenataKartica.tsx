// Udeo klijenata u prihodu (Korak 9g, test samostalnosti - frejmovi Kp11/Kp12, PhKp11/PhKp12). Kartica se
// prikazuje SAMO kad ima prihoda u periodu (zadatak: "ako je ukupno 0, kartica i upozorenje se ne
// prikazuju") - uslov je u KnjigaPrihodaTab.tsx (koji prosleđuje redove), ne ovde.
import { formatProcenatPrirodno } from "@/lib/money";
import { PRAG_SAMOSTALNOSTI, type RedPrikazaUdela } from "@/lib/udeo-klijenata";
import styles from "./UdeoKlijenataKartica.module.css";

// "Iznos u dinarima bez decimala" (zadatak, tačka 1) - RAZLIČITO od formatNovacPuno (koji uvek ima dve
// decimale) - namerno sopstvena funkcija, ne deli se sa KnjigaPrihodaTab.tsx (čiji dinBezOznake i dalje
// NEMA decimale samo zato što tabela već prikazuje dve decimale kao deo iznosa pre skraćivanja; ovde
// nikad nisu bile ni prikazane).
function iznosBezDecimala(iznosRsd: number): string {
  return `${Math.round(iznosRsd / 100).toLocaleString("sr-RS")} din`;
}

export function UdeoKlijenataKartica({ redovi }: { redovi: RedPrikazaUdela[] }) {
  return (
    <div className={styles.kartica}>
      <div className={styles.glava}>
        <span className={styles.naslov}>Udeo klijenata u prihodu</span>
        <span className={styles.podnaslov}>Poslednjih 12 meseci, po datumu uplate.</span>
      </div>

      <div className={styles.redovi}>
        {redovi.map((red) => {
          const kljuc = red.klijentId ?? "ostali";
          const sirina = Math.min(100, red.udeo);
          return (
            <div key={`desktop-${kljuc}`} className={styles.redDesktop}>
              <span className={styles.ime} title={red.naziv}>
                {red.naziv}
              </span>
              <div className={styles.trakaOmot}>
                <div
                  className={red.prekoPraga ? styles.trakaIspunaPreko : styles.trakaIspuna}
                  style={{ width: `${sirina}%` }}
                />
                <div className={styles.markerPrag} />
              </div>
              <span className={red.prekoPraga ? styles.procenatPreko : styles.procenat}>
                {formatProcenatPrirodno(red.udeo)}%
              </span>
              <span className={styles.iznos}>{iznosBezDecimala(red.iznos)}</span>
            </div>
          );
        })}
        {redovi.map((red) => {
          const kljuc = red.klijentId ?? "ostali";
          const sirina = Math.min(100, red.udeo);
          return (
            <div key={`telefon-${kljuc}`} className={styles.redTelefon}>
              <div className={styles.redTelefonVrh}>
                <span className={styles.imeTelefon} title={red.naziv}>
                  {red.naziv}
                </span>
                <span className={red.prekoPraga ? styles.procenatTelefonPreko : undefined}>
                  {formatProcenatPrirodno(red.udeo)}%
                </span>
              </div>
              <div className={styles.trakaOmot}>
                <div
                  className={red.prekoPraga ? styles.trakaIspunaPreko : styles.trakaIspuna}
                  style={{ width: `${sirina}%` }}
                />
                <div className={styles.markerPrag} />
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.legenda}>
        <span className={styles.legendaLinija} />
        Crta na {PRAG_SAMOSTALNOSTI}% je granica jednog od 9 kriterijuma testa samostalnosti.
      </div>
    </div>
  );
}
