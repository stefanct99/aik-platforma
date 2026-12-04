// Detalj fakture (ispravka 10f-2, Kl5 drawer "Kasna faktura"/"Faktura" - PhKl5 donji list) - naslov
// zavisi od tipa (kasni/dospeva, zadatak). Zelena napomena + "Pregledaj podsetnik" su prikazani za OBA
// tipa (ne samo kasnu, dosledno sa redom dana - Kl2 - gde "Pošalji podsetnik" takođe postoji za oba).
// "Kasni" značka i crveni podnaslov SAMO za kasni (zadatak ih opisuje samo za kasnu fakturu - za
// 'dospeva' nema zamenskog teksta, nije izmišljen - videti izveštaj).
import Link from "next/link";
import { IkonaX } from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import { datumPun } from "@/lib/kalendar";
import { recDan } from "@/lib/invoice-display";
import type { DetaljFakture as DetaljFaktureTip } from "@/lib/kalendar-db";
import { NapomenaIskra } from "./NapomenaIskra";
import { DugmePodsetnik } from "./DugmePodsetnik";
import { DugmeOtpis } from "./DugmeOtpis";
import { DugmeOznaciFakturuPlacenom } from "./DugmeOznaciFakturuPlacenom";
import styles from "./DetaljFakture.module.css";

export function DetaljFakture({
  detalj,
  vrsta,
  zatvoriHref,
}: {
  detalj: DetaljFaktureTip;
  vrsta: "drawer" | "sheet";
  zatvoriHref: string;
}) {
  const naslov = detalj.tip === "kasni" ? "Kasna faktura" : "Faktura";
  const napomenaTekst =
    detalj.jezik === "en"
      ? "Pripremio sam uljudan podsetnik na engleskom, jer je faktura na engleskom. Pregledaš ga pre slanja."
      : "Pripremio sam uljudan podsetnik na srpskom, jer je faktura na srpskom. Pregledaš ga pre slanja.";

  return (
    <>
      {vrsta === "drawer" && (
        <div className={styles.zaglavlje}>
          <h2 className={styles.naslov}>{naslov}</h2>
          <Link href={zatvoriHref} className={styles.dugmeX} aria-label="Zatvori">
            <IkonaX size={18} />
          </Link>
        </div>
      )}
      <div className={vrsta === "drawer" ? styles.telo : `${styles.telo} ${styles.teloList}`}>
        <div className={styles.gornjiRed}>
          <div className={styles.gornjiOznakaRed}>
            <span className={`${styles.sitanTekst} ${styles.oznakaLabela}`}>{detalj.klijentNaziv}</span>
            {detalj.tip === "kasni" && <span className={styles.znackaKasni}>Kasni</span>}
          </div>
          <span className={styles.iznosVeliki}>{formatNovacPuno(detalj.iznosPara, detalj.valuta)}</span>
          {detalj.tip === "kasni" && (
            <span className={styles.kasniTekst}>
              Kasni {detalj.brojDanaKasnjenja} {recDan(detalj.brojDanaKasnjenja)}
            </span>
          )}
        </div>
        <hr className={styles.linija} />
        <div>
          <div className={styles.red}>
            <span className={styles.redLabela}>Faktura</span>
            <span className={styles.redVrednost}>
              {detalj.broj}
              <Link href={`/fakture/${detalj.invoiceId}`}>Otvori</Link>
            </span>
          </div>
          <div className={styles.red}>
            <span className={styles.redLabela}>Izdata</span>
            <span className={styles.redVrednost}>{datumPun(detalj.izdata)}</span>
          </div>
          <div className={styles.red}>
            <span className={styles.redLabela}>Rok za plaćanje</span>
            <span className={styles.redVrednost}>{datumPun(detalj.rokDatum)}</span>
          </div>
          <div className={styles.red}>
            <span className={styles.redLabela}>Poslednji podsetnik</span>
            <span className={styles.redVrednost}>
              {detalj.poslednjiPodsetnik ? datumPun(detalj.poslednjiPodsetnik) : "Nije poslat"}
            </span>
          </div>
        </div>
        <NapomenaIskra tekst={napomenaTekst} />
        {vrsta === "sheet" && (
          <div className={styles.dugmadList}>
            <DugmePodsetnik
              invoiceId={detalj.invoiceId}
              broj={detalj.broj}
              billingEmail={detalj.billingEmail}
              jezik={detalj.jezik}
              tekst="Pregledaj podsetnik"
              varijanta="primarno"
              className={styles.dugmePunaSirina}
            />
            <DugmeOznaciFakturuPlacenom
              invoiceId={detalj.invoiceId}
              broj={detalj.broj}
              varijanta="sekundarno"
              className={styles.dugmePunaSirina}
              zatvoriHref={zatvoriHref}
            />
            <DugmeOtpis
              invoiceId={detalj.invoiceId}
              broj={detalj.broj}
              nazivKlijenta={detalj.klijentNaziv}
              zatvoriHref={zatvoriHref}
            />
          </div>
        )}
      </div>
      {vrsta === "drawer" && (
        <div className={styles.podnozje}>
          <DugmeOtpis
            invoiceId={detalj.invoiceId}
            broj={detalj.broj}
            nazivKlijenta={detalj.klijentNaziv}
            zatvoriHref={zatvoriHref}
          />
          <div className={styles.podnozjeDesno}>
            <DugmeOznaciFakturuPlacenom
              invoiceId={detalj.invoiceId}
              broj={detalj.broj}
              varijanta="sekundarno"
              zatvoriHref={zatvoriHref}
            />
            <DugmePodsetnik
              invoiceId={detalj.invoiceId}
              broj={detalj.broj}
              billingEmail={detalj.billingEmail}
              jezik={detalj.jezik}
              tekst="Pregledaj podsetnik"
              varijanta="primarno"
            />
          </div>
        </div>
      )}
    </>
  );
}
