// "Prihod po klijentu" (Korak Početna v2, frejm Po1/PhPo1) - udeo svakog klijenta u prihodu od početka
// tekuće godine, prikazan kao prsten (donut) + legenda. Donut je CSS conic-gradient (bez nove
// biblioteke, isti minimalistički pristup kao traka limita - obične CSS trake/krugovi).
import type { StavkaPrihodaPoKlijentu } from "@/lib/pocetna-prihod-po-klijentu";
import styles from "./PrihodPoKlijentuKartica.module.css";

const BOJE = [styles.bojaA, styles.bojaB, styles.bojaC, styles.bojaD, styles.bojaOstali];

function gradijent(stavke: StavkaPrihodaPoKlijentu[]): string {
  let ugao = 0;
  const delovi = stavke.map((s, i) => {
    const pocetak = ugao;
    ugao += (s.procenat / 100) * 360;
    return `var(--boja-${i}) ${pocetak}deg ${ugao}deg`;
  });
  if (ugao < 360) delovi.push(`var(--color-border) ${ugao}deg 360deg`);
  return `conic-gradient(${delovi.join(", ")})`;
}

export function PrihodPoKlijentuKartica({ stavke, godina }: { stavke: StavkaPrihodaPoKlijentu[]; godina: number }) {
  return (
    <div className={styles.kartica} data-testid="prihod-po-klijentu-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Prihod po klijentu</span>
      </div>
      {stavke.length === 0 ? (
        <div className={styles.prazno}>
          <span className={styles.praznoTekst}>Nema prihoda od početka {godina}. godine.</span>
        </div>
      ) : (
        <>
          <div className={styles.sadrzaj}>
            <div
              className={styles.prsten}
              style={
                {
                  "--boja-0": "var(--color-forest-900)",
                  "--boja-1": "var(--color-forest-700)",
                  "--boja-2": "var(--color-lime-400)",
                  "--boja-3": "#d9cdb3",
                  "--boja-4": "var(--color-border)",
                  background: gradijent(stavke),
                } as React.CSSProperties
              }
            />
            <ul className={styles.legenda}>
              {stavke.map((s, i) => (
                <li key={s.naziv} className={styles.legendaRed}>
                  <span className={`${styles.tacka} ${BOJE[Math.min(i, BOJE.length - 1)]}`} />
                  <span className={styles.legendaNaziv}>{s.naziv}</span>
                  <span className={styles.legendaProcenat}>{s.procenat} %</span>
                </li>
              ))}
            </ul>
          </div>
          <span className={styles.napomena}>Od početka {godina}. godine</span>
        </>
      )}
    </div>
  );
}
