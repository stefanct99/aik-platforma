import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { formatNovacPuno } from "@/lib/money";
import { formatStigloLista, nazivPlatiocaIliZamena, statusAdreseTekst, type MejloviFilter } from "@/lib/bank-emails";
import type { MejlRed } from "@/lib/bank-emails-db";
import { AdresaKartica } from "./AdresaKartica";
import { PraznoStanjeKartica } from "./PraznoStanjeKartica";
import { FilterPilule } from "./FilterPilule";
import { StatusPilula } from "./StatusPilula";
import styles from "./MejloviBankeDesktop.module.css";

export function MejloviBankeDesktop({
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
    <div className={styles.desktop} data-testid="mejlovi-desktop">
      <div className={styles.zaglavljeRed}>
        <div className={styles.naslovBlok}>
          <h1 className={styles.naslov}>Mejlovi banke</h1>
          <p className={styles.opis}>Banka mi šalje obrasce, ja ih popunim i vratim.</p>
        </div>
        <div className={styles.dugmadZaglavlja}>
          {/* Korak 9j (Mb31): za razliku od "Podešavanja slanja" (i dalje skriveno dok nema nijednog
              mejla), "Prodaj devize" radi i bez ijednog primljenog mejla banke - prodaja priliva nikad
              nije zavisila od toga da li je mejl banke ikad stigao. */}
          {!praznoUkupno && (
            <Link href="/mejlovi-banke/podesavanja" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}>
              Podešavanja slanja
            </Link>
          )}
          <Link href="/mejlovi-banke/prodaj-devize" className={`${dugmeStyles.dugme} ${dugmeStyles.primarno}`}>
            Prodaj devize
          </Link>
        </div>
      </div>

      {praznoUkupno ? (
        <PraznoStanjeKartica adresa={adresa} isMobile={false} />
      ) : (
        <>
          <AdresaKartica adresa={adresa} statusTekst={statusAdreseTekst(poslednjiMejl, sada, false)} isMobile={false} />
          <FilterPilule aktivan={aktivanFilter} brojevi={brojevi} isMobile={false} />
          <div className={styles.tabela}>
            <div className={styles.zaglavljeTabele}>
              <span className={styles.kolMejl}>Mejl</span>
              <span className={styles.kolKlijent}>Klijent i iznos</span>
              <span className={styles.kolAdresa}>Vraćam na adresu</span>
              <span className={styles.kolStatus}>Status</span>
              <span className={styles.kolStiglo}>Stiglo</span>
            </div>
            {mejlovi.length === 0 ? (
              <div className={styles.bezRezultata}>Nema mejlova za ovaj filter.</div>
            ) : (
              mejlovi.map((m) => (
                <Link key={m.id} href={`/mejlovi-banke/${m.id}`} className={styles.red}>
                  <div className={styles.redMejl}>
                    <span className={styles.redSubjekat}>{m.subject}</span>
                    <span className={styles.redBanka}>{m.senderName}</span>
                  </div>
                  <div className={styles.redKlijent}>
                    <span
                      className={styles.redKlijentNaziv}
                      title={nazivPlatiocaIliZamena(m.kind, m.clientNaziv, m.posiljaocNaziv)}
                    >
                      {nazivPlatiocaIliZamena(m.kind, m.clientNaziv, m.posiljaocNaziv)}
                    </span>
                    <span className={styles.redIznos}>
                      {m.amount != null && m.currency ? formatNovacPuno(m.amount, m.currency) : "–"}
                    </span>
                  </div>
                  <span className={styles.redAdresa}>{m.replyTo}</span>
                  <span className={styles.kolStatus}>
                    <StatusPilula status={m.status} />
                  </span>
                  <span className={styles.redStiglo}>{formatStigloLista(m.receivedAt, sada)}</span>
                </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
