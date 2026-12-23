// Udeo klijenata u prihodu (zadatak "uskladi Knjiga prihoda sa okvirima", frejmovi PnK1/PnK2/PhPnK1/PhPnK2)
// - kružni grafikon (donut) zamenjuje raniju komponentu sa trakama da bi se gornji red uskladio sa glavnim
// frejmom (glavna kartica limita + ova kartica, iste visine). Prag od 70% (test samostalnosti) i dalje
// računa src/lib/udeo-klijenata.ts (KnjigaPrihodaTab.tsx/UdeoKlijenataBaner.tsx) - ovde se samo iscrtava već
// izračunat udeo po klijentu (redoviZaPrikazUdela - najveći klijenti + "Ostali", nepromenjeno, "funkcionalnost
// ostaje ista"). Frejm ne prikazuje iznos po klijentu u legendi (samo tačka boje + ime + procenat) - za
// razliku od ranije komponente, "iznos" polje tipa RedPrikazaUdela ostaje nekorišćeno ovde (nije obrisano iz
// lib-a).
import { formatProcenatPrirodno } from "@/lib/money";
import type { RedPrikazaUdela } from "@/lib/udeo-klijenata";
import styles from "./UdeoKlijenataKartica.module.css";

const R = 52;
const OBIM = 2 * Math.PI * R;
// Konstantan razmak (u px na obimu kruga) između segmenata - potvrđeno frejmovima (desktop r=52 i telefon
// r=45 u PnK1/PhPnK1 imaju isti ~3px razmak, nezavisno od poluprečnika).
const RAZMAK = 3;
const BOJE = [
  styles.boja0,
  styles.boja1,
  styles.boja2,
  styles.boja3,
  styles.boja4,
];

function segmentiDonuta(redovi: RedPrikazaUdela[]) {
  let kumulativ = 0;
  return redovi.map((red) => {
    const idealna = (red.udeo / 100) * OBIM;
    const duzina = Math.max(0, idealna - RAZMAK);
    const seg = {
      dasharray: `${duzina.toFixed(1)} ${(OBIM - duzina).toFixed(1)}`,
      dashoffset: (-kumulativ).toFixed(1),
    };
    kumulativ += idealna;
    return seg;
  });
}

export function UdeoKlijenataKartica({ redovi }: { redovi: RedPrikazaUdela[] }) {
  const segmenti = segmentiDonuta(redovi);
  const centar = R + 8;

  return (
    <div className={styles.kartica}>
      <div className={styles.glava}>
        <span className={styles.naslov}>Udeo klijenata u prihodu</span>
        <span className={styles.podnaslov}>Poslednjih 12 meseci, po datumu uplate.</span>
      </div>

      <div className={styles.red}>
        <svg
          className={styles.donut}
          viewBox={`0 0 ${centar * 2} ${centar * 2}`}
          role="img"
          aria-label="Prihod po klijentu"
        >
          {redovi.map((red, i) => (
            <circle
              key={red.klijentId ?? "ostali"}
              cx={centar}
              cy={centar}
              r={R}
              fill="none"
              strokeWidth={16}
              className={BOJE[i % BOJE.length]}
              strokeDasharray={segmenti[i].dasharray}
              strokeDashoffset={segmenti[i].dashoffset}
              transform={`rotate(-90 ${centar} ${centar})`}
            />
          ))}
        </svg>

        <div className={styles.legenda}>
          {redovi.map((red, i) => (
            <div key={red.klijentId ?? "ostali"} className={styles.legendaRed}>
              <span className={`${styles.tacka} ${BOJE[i % BOJE.length]}`} />
              <span className={styles.ime} title={red.naziv}>
                {red.naziv}
              </span>
              <span className={styles.procenat}>
                {formatProcenatPrirodno(red.udeo)} %
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
