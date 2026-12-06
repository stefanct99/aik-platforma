// PhMb5 (Korak "Mejlovi banke 4", ekran potvrde, telefon) - ISTA istorija kao desktop, samo se stavka
// "Poslato na {adresa}" ovde prikazuje kao "Poslato banci" (istorijaLabelaZaTelefon - odobreno odstupanje
// iz CITAJ_ME.md). Nema TopBar/BottomNav (potvrđeno sirovim HTML-om PhMb5 - za razliku od PhMb4/PhMb12).
import Link from "next/link";
import { formatStigloMeta } from "@/lib/bank-emails";
import type { IstorijaStavka } from "@/lib/bank-emails-db";
import { istorijaLabelaZaTelefon } from "@/lib/mejl-banke-odobri";
import { IkonaKvacicaCista } from "@/components/ui/icons";
import { FixedThemeTogglePill } from "@/components/app-shell/FixedThemeTogglePill";
import istorijaStyles from "@/app/(app)/mejlovi-banke/IstorijaKartica.module.css";
import dugmeStyles from "@/components/ui/Button.module.css";
import styles from "./PoslatoTelefon.module.css";

export function PoslatoTelefon({
  istorija,
  tekst,
  faktura,
}: {
  istorija: IstorijaStavka[];
  tekst: string;
  faktura: { id: string; number: string } | null;
}) {
  return (
    <div className={styles.telefon} data-testid="poslato-telefon">
      <div className={styles.omot}>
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
                      <span className={istorijaStyles.labela}>{istorijaLabelaZaTelefon(s.label)}</span>
                      <span className={istorijaStyles.vreme}>{formatStigloMeta(new Date(s.at))}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className={styles.dugmad}>
              <Link
                href="/mejlovi-banke"
                className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${styles.dugmeVelikoPuno}`}
              >
                Nazad na mejlove
              </Link>
              {faktura && (
                <Link
                  href={`/fakture/${faktura.id}`}
                  className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugmeVelikoPuno}`}
                >
                  Otvori fakturu {faktura.number}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
      <FixedThemeTogglePill />
    </div>
  );
}
