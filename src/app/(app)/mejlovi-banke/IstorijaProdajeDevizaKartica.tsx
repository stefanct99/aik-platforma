import { formatStigloMeta } from "@/lib/bank-emails";
import { istorijaProdajeDeviza } from "@/lib/mejl-banke-detalj-automatski";
import kartice from "./DetaljKartice.module.css";
import styles from "./IstorijaProdajeDevizaKartica.module.css";

// "Istorija" kartica kad je naložena prodaja deviza (Korak 6d, Mb11) - POSEBNA od IstorijaKartica.tsx
// (deljena sa ručnim odobravanjem, ne dirana ovde): dok kurs nije poznat (uvek odmah posle automatskog
// slanja), druga stavka ima PRAZAN (neispunjen) kružić i bez vremena ("Čekam kurs od banke").
export function IstorijaProdajeDevizaKartica({
  sentAt,
  kursPoznat,
  kursZabelezenAt,
}: {
  sentAt: Date;
  kursPoznat: boolean;
  kursZabelezenAt: Date;
}) {
  const stavke = istorijaProdajeDeviza({ sentAt, kursPoznat, kursZabelezenAt });
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Istorija</span>
      <div className={styles.lista}>
        {stavke.map((s, i) => (
          <div key={i} className={styles.stavka}>
            <span className={s.popunjeno ? styles.tacka : styles.tackaPrazna} />
            <div className={styles.sadrzaj}>
              <span className={styles.labela}>{s.label}</span>
              {s.at && <span className={styles.vreme}>{formatStigloMeta(new Date(s.at))}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
