import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { formatNovacPuno } from "@/lib/money";
import { formatStigloLista, nazivPlatiocaIliZamena, statusAdreseTekst, type MejloviFilter } from "@/lib/bank-emails";
import type { MejlRed } from "@/lib/bank-emails-db";
import { AdresaKartica } from "./AdresaKartica";
import { PraznoStanjeKartica } from "./PraznoStanjeKartica";
import { FilterPilule } from "./FilterPilule";
import { StatusPilula } from "./StatusPilula";
import styles from "./MejloviBankeTelefon.module.css";

export function MejloviBankeTelefon({
  adresa,
  mejlovi,
  praznoUkupno,
  poslednjiMejl,
  aktivanFilter,
  brojevi,
  sada,
}: {
  adresa: string;
  mejlovi: MejlRed[];
  praznoUkupno: boolean;
  poslednjiMejl: Date | null;
  aktivanFilter: MejloviFilter;
  brojevi: Record<MejloviFilter, number>;
  sada: Date;
}) {
  return (
    <div className={styles.telefon} data-testid="mejlovi-telefon">
      <div className={styles.naslovBlok}>
        <h1 className={styles.naslov}>Mejlovi banke</h1>
        <p className={styles.opis}>Banka mi šalje obrasce, ja ih popunim i vratim.</p>
      </div>

      {/* Korak 9j (PhMb31): radi i bez ijednog primljenog mejla banke (videti MejloviBankeDesktop.tsx). */}
      <Link
        href="/mejlovi-banke/prodaj-devize"
        className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${dugmeStyles.puniRed}`}
      >
        Prodaj devize
      </Link>

      {praznoUkupno ? (
        <PraznoStanjeKartica adresa={adresa} isMobile={true} />
      ) : (
        <>
          <AdresaKartica adresa={adresa} statusTekst={statusAdreseTekst(poslednjiMejl, sada, true)} isMobile={true} />
          <FilterPilule aktivan={aktivanFilter} brojevi={brojevi} isMobile={true} />
          {mejlovi.length === 0 ? (
            <p className={styles.bezRezultata}>Nema mejlova za ovaj filter.</p>
          ) : (
            <div className={styles.lista}>
              {mejlovi.map((m) => (
                <Link key={m.id} href={`/mejlovi-banke/${m.id}`} className={styles.kartica}>
                  <span className={styles.subjekat}>{m.subject}</span>
                  <div className={styles.klijentRed}>
                    <span>{nazivPlatiocaIliZamena(m.kind, m.clientNaziv, m.posiljaocNaziv)}</span>
                    <span>{m.amount != null && m.currency ? formatNovacPuno(m.amount, m.currency) : "–"}</span>
                  </div>
                  <div className={styles.statusRed}>
                    <StatusPilula status={m.status} />
                    <span>{formatStigloLista(m.receivedAt, sada)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
