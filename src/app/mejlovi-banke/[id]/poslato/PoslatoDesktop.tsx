// Mb5 desktop (Korak "Mejlovi banke 4", ekran potvrde) - vidi PoslatoDesktop.module.css za tačne
// vrednosti. Istorija koristi ISTE CSS klase kao postojeća IstorijaKartica.module.css (lista/stavka/
// tacka/sadrzaj/labela/vreme - identične vrednosti frejmu), ali BEZ njenog kartica-omota i naslova
// "Istorija" (Mb5 panel je bez naslova, drugačija pozadina/padding od DetaljKartice - videti izveštaj).
import Link from "next/link";
import { formatStigloMeta } from "@/lib/bank-emails";
import type { IstorijaStavka } from "@/lib/bank-emails-db";
import { IkonaKvacicaCista } from "@/components/ui/icons";
import { FixedThemeTogglePill } from "@/components/app-shell/FixedThemeTogglePill";
import istorijaStyles from "@/app/(app)/mejlovi-banke/IstorijaKartica.module.css";
import dugmeStyles from "@/components/ui/Button.module.css";
import styles from "./PoslatoDesktop.module.css";

export function PoslatoDesktop({
  istorija,
  tekst,
  faktura,
}: {
  istorija: IstorijaStavka[];
  tekst: string;
  faktura: { id: string; number: string } | null;
}) {
  return (
    <div className={styles.desktop} data-testid="poslato-desktop">
      <div className={styles.kartica}>
        <div className={styles.sadrzaj}>
          <span className={styles.ikonaKrug}>
            <IkonaKvacicaCista size={32} />
          </span>
          <div className={styles.tekstStog}>
            <span className={styles.naslov}>Dokumenta su poslata banci</span>
            <span className={styles.opis}>{tekst}</span>
          </div>
          <div className={styles.istorijaKartica}>
            <div className={istorijaStyles.lista}>
              {istorija.map((s, i) => (
                <div key={i} className={istorijaStyles.stavka}>
                  <span className={istorijaStyles.tacka} />
                  <div className={istorijaStyles.sadrzaj}>
                    <span className={istorijaStyles.labela}>{s.label}</span>
                    <span className={istorijaStyles.vreme}>{formatStigloMeta(new Date(s.at))}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className={styles.dugmad}>
            <Link href="/mejlovi-banke" className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${styles.dugmeMalo}`}>
              Nazad na mejlove
            </Link>
            {faktura && (
              <Link
                href={`/fakture/${faktura.id}`}
                className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugmeMalo}`}
              >
                Otvori fakturu {faktura.number}
              </Link>
            )}
          </div>
        </div>
      </div>
      <FixedThemeTogglePill />
    </div>
  );
}
