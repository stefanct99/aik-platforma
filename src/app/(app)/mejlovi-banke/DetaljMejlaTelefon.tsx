import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { IkonaStrelicaDesno } from "@/components/ui/icons";
import {
  formatStigloDetalj,
  naslovDetalja,
  nazivPlatiocaIliZamena,
  type PrikazDetalja,
} from "@/lib/bank-emails";
import { formatNovacPunoKod } from "@/lib/money";
import type { DetaljMejla } from "@/lib/bank-emails-db";
import { StatusPilula } from "./StatusPilula";
import { DugmeUskoro } from "./DugmeUskoro";
import { MejlBankeKartica } from "./MejlBankeKartica";
import { StaSamUradioKartica } from "./StaSamUradioKartica";
import { KomeVracamKartica } from "./KomeVracamKartica";
import { SlanjeKartica } from "./SlanjeKartica";
import { PoslatoBanciKartica } from "./PoslatoBanciKartica";
import { IstorijaKartica } from "./IstorijaKartica";
import { ProdajaDevizaKartica } from "./ProdajaDevizaKartica";
import styles from "./DetaljMejlaTelefon.module.css";

// Telefon redosled (PhMb3 raw HTML): sadržaj desne kolone desktopa IDE PRE "Mejl banke" kartice (obrnuto
// od desktopa). Mb10/Mb11 nemaju sopstveni telefon frejm u ovom koraku - isti princip primenjen i na
// njih (videti izveštaj, otvoreno pitanje).
export function DetaljMejlaTelefon({ mejl, prikaz, sada }: { mejl: DetaljMejla; prikaz: PrikazDetalja; sada: Date }) {
  const iznosTekst = mejl.amount != null && mejl.currency ? formatNovacPunoKod(mejl.amount, mejl.currency) : null;
  const platilacNaslov = mejl.client?.name ?? mejl.posiljaocNaziv ?? null;
  const platilac = nazivPlatiocaIliZamena(mejl.kind, mejl.client?.name ?? null, mejl.posiljaocNaziv);

  return (
    <div className={styles.telefon} data-testid="mejl-detalj-telefon">
      <Link href="/mejlovi-banke" className={styles.nazad}>
        <span className={styles.strelica}>
          <IkonaStrelicaDesno size={16} />
        </span>
        Mejlovi banke
      </Link>

      <div className={styles.zaglavljeTekst}>
        <h1 className={styles.naslov}>{naslovDetalja(mejl.kind, iznosTekst, platilacNaslov, mejl.subject)}</h1>
        <p className={styles.opis}>
          {mejl.senderName}, {formatStigloDetalj(mejl.receivedAt, sada)}
        </p>
      </div>
      <div>
        <StatusPilula status={mejl.status} />
      </div>

      {prikaz === "ceka" && (
        <Link
          href={`/mejlovi-banke/${mejl.id}/odobri`}
          className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${dugmeStyles.puniRed}`}
        >
          Pregledaj dokumenta
        </Link>
      )}
      {prikaz === "poslato_dinarski" && mejl.status !== "poslato_banci" && mejl.invoice && (
        <Link
          href={`/fakture/${mejl.invoice.id}`}
          className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${dugmeStyles.puniRed}`}
        >
          Otvori fakturu {mejl.invoice.number}
        </Link>
      )}
      {prikaz === "poslato_devizni" && mejl.status !== "poslato_banci" && (
        <DugmeUskoro varijanta="sekundarno" puniRed>
          Promeni podešavanje
        </DugmeUskoro>
      )}

      <div className={styles.kartice}>
        {mejl.staSamUradio.length > 0 && <StaSamUradioKartica stavke={mejl.staSamUradio} />}

        {prikaz === "ceka" && (
          <>
            <KomeVracamKartica replyTo={mejl.replyTo} senderEmail={mejl.senderEmail} />
            <SlanjeKartica cekaOdobrenje platilac={platilac} />
          </>
        )}
        {prikaz === "poslato_dinarski" && mejl.sentAt && (
          <>
            <PoslatoBanciKartica
              replyTo={mejl.replyTo}
              invoiceNumber={mejl.invoice?.number ?? null}
              sentAt={mejl.sentAt}
            />
            <SlanjeKartica cekaOdobrenje={false} platilac={platilac} />
          </>
        )}
        {prikaz === "poslato_devizni" &&
          mejl.fxProdatoAmount != null &&
          mejl.fxKurs != null &&
          mejl.fxDobijenoRsd != null && (
            <ProdajaDevizaKartica
              prodatoAmount={mejl.fxProdatoAmount}
              prodatoValuta={mejl.currency ?? "EUR"}
              kurs={mejl.fxKurs}
              dobijenoRsd={mejl.fxDobijenoRsd}
            />
          )}
        {prikaz === "poslato_devizni" && mejl.istorija && <IstorijaKartica stavke={mejl.istorija} />}
        {prikaz === "neopisano" && <p className={styles.opis}>Detalji za ovaj status dolaze u sledećem koraku.</p>}

        <MejlBankeKartica
          senderName={mejl.senderName}
          senderEmail={mejl.senderEmail}
          receivedAt={mejl.receivedAt}
          subject={mejl.subject}
          body={mejl.body}
          replyTo={mejl.replyTo}
          attachments={mejl.attachments}
        />
      </div>
    </div>
  );
}
