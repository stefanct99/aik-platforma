import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import {
  formatStigloDetalj,
  naslovDetalja,
  naslovKratak,
  nazivPlatiocaIliZamena,
  type PrikazDetalja,
} from "@/lib/bank-emails";
import { formatNovacPunoKod } from "@/lib/money";
import type { DetaljMejla } from "@/lib/bank-emails-db";
import type { NeplacenaFaktura } from "@/lib/invoices";
import {
  DETALJ_UPOZORENJA_DODATNI_DOKUMENT,
  DETALJ_UPOZORENJA_NEPOZNATO,
  NASLOV_UPOZORENJA_DODATNI_DOKUMENT,
  NASLOV_UPOZORENJA_NEPOZNATO,
  NASLOV_UPOZORENJA_PRILIV,
  podrazumevaniOdgovorBanci,
  tekstUpozorenjaPriliv,
} from "@/lib/mejl-banke-pomoc";
import { StatusPilula } from "./StatusPilula";
import { DugmeUskoro } from "./DugmeUskoro";
import { MejlBankeKartica } from "./MejlBankeKartica";
import { StaSamUradioKartica } from "./StaSamUradioKartica";
import { KomeVracamKartica } from "./KomeVracamKartica";
import { SlanjeKartica } from "./SlanjeKartica";
import { PoslatoBanciKartica } from "./PoslatoBanciKartica";
import { IstorijaKartica } from "./IstorijaKartica";
import { ProdajaDevizaKartica } from "./ProdajaDevizaKartica";
import { PrilivUpozorenjeBaner } from "./PrilivUpozorenjeBaner";
import { StaDaUradimKartica } from "./StaDaUradimKartica";
import { OdgovoriBanciKartica } from "./OdgovoriBanciKartica";
import { IgnorisiMejlKartica } from "./IgnorisiMejlKartica";
import styles from "./DetaljMejlaDesktop.module.css";

export function DetaljMejlaDesktop({
  mejl,
  prikaz,
  sada,
  klijenti,
  fakture,
  ownerName,
}: {
  mejl: DetaljMejla;
  prikaz: PrikazDetalja;
  sada: Date;
  klijenti: { id: string; name: string }[];
  fakture: NeplacenaFaktura[];
  ownerName: string;
}) {
  const iznosTekst = mejl.amount != null && mejl.currency ? formatNovacPunoKod(mejl.amount, mejl.currency) : null;
  // Naslov (h1) pokazuje platioca SAMO kad je stvarno poznat (naslovDetalja ga inače izostavlja) - za
  // razliku od "platilac" ispod, koji za "Slanje" karticu UVEK treba neki tekst (uključujući zamene kao
  // "Nepoznat pošiljalac").
  const platilacNaslov = mejl.client?.name ?? mejl.posiljaocNaziv ?? null;
  const platilac = nazivPlatiocaIliZamena(mejl.kind, mejl.client?.name ?? null, mejl.posiljaocNaziv);

  return (
    <div className={styles.desktop} data-testid="mejl-detalj-desktop">
      <div className={styles.mrvice}>
        <Link href="/mejlovi-banke">Mejlovi banke</Link>
        <span>/</span>
        <span className={styles.mrvicaAktivna}>{naslovKratak(mejl.kind, iznosTekst, mejl.subject)}</span>
      </div>

      <div className={styles.glava}>
        <div className={styles.glavaTekst}>
          <h1 className={styles.naslov}>
            {naslovDetalja(mejl.kind, iznosTekst, platilacNaslov, mejl.subject)}
            <span className={styles.pilula}>
              <StatusPilula status={mejl.status} />
            </span>
          </h1>
          <p className={styles.opis}>
            {mejl.senderName}, {formatStigloDetalj(mejl.receivedAt, sada)}
          </p>
        </div>
        <div className={styles.akcije}>
          {prikaz === "ceka" && (
            <>
              <DugmeUskoro varijanta="sekundarno">Odbaci</DugmeUskoro>
              <Link
                href={`/mejlovi-banke/${mejl.id}/odobri`}
                className={`${dugmeStyles.dugme} ${dugmeStyles.primarno}`}
              >
                Pregledaj dokumenta
              </Link>
            </>
          )}
          {prikaz === "poslato_dinarski" && mejl.status !== "poslato_banci" && mejl.invoice && (
            <Link
              href={`/fakture/${mejl.invoice.id}`}
              className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}
            >
              Otvori fakturu {mejl.invoice.number}
            </Link>
          )}
          {prikaz === "poslato_devizni" && mejl.status !== "poslato_banci" && (
            <DugmeUskoro varijanta="sekundarno">Promeni podešavanje</DugmeUskoro>
          )}
        </div>
      </div>

      <div className={styles.telo}>
        <div className={styles.levo}>
          <MejlBankeKartica
            senderName={mejl.senderName}
            senderEmail={mejl.senderEmail}
            receivedAt={mejl.receivedAt}
            subject={mejl.subject}
            body={mejl.body}
            replyTo={mejl.replyTo}
            attachments={mejl.attachments}
          />
          {prikaz === "poslato_devizni" && mejl.istorija && <IstorijaKartica stavke={mejl.istorija} />}
        </div>
        <div className={styles.desno}>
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
          {prikaz === "poslato_devizni" && mejl.fxProdatoAmount != null && mejl.fxKurs != null && mejl.fxDobijenoRsd != null && (
            <ProdajaDevizaKartica
              prodatoAmount={mejl.fxProdatoAmount}
              prodatoValuta={mejl.currency ?? "EUR"}
              kurs={mejl.fxKurs}
              dobijenoRsd={mejl.fxDobijenoRsd}
            />
          )}
          {prikaz === "treba_pomoc_priliv" && mejl.amount != null && mejl.currency && (
            <>
              <PrilivUpozorenjeBaner
                naslov={NASLOV_UPOZORENJA_PRILIV}
                detalj={tekstUpozorenjaPriliv({ amount: mejl.amount, currency: mejl.currency, posiljalac: platilac })}
              />
              <StaDaUradimKartica
                mejlId={mejl.id}
                currency={mejl.currency}
                posiljalac={platilac}
                klijenti={klijenti}
                fakture={fakture}
              />
            </>
          )}
          {prikaz === "treba_pomoc_nepoznato" && (
            <>
              <PrilivUpozorenjeBaner naslov={NASLOV_UPOZORENJA_NEPOZNATO} detalj={DETALJ_UPOZORENJA_NEPOZNATO} />
              <IgnorisiMejlKartica mejlId={mejl.id} />
            </>
          )}
          {prikaz === "treba_pomoc_dokument" && (
            <>
              <PrilivUpozorenjeBaner
                naslov={NASLOV_UPOZORENJA_DODATNI_DOKUMENT}
                detalj={DETALJ_UPOZORENJA_DODATNI_DOKUMENT}
              />
              <OdgovoriBanciKartica
                mejlId={mejl.id}
                replyTo={mejl.replyTo}
                podrazumevaniTekst={podrazumevaniOdgovorBanci(ownerName)}
              />
            </>
          )}
          {prikaz === "ignorisano" && (
            <p className={styles.opis}>Obeleženo je da ovo nije tvoj priliv. Ništa nije poslato banci.</p>
          )}
          {prikaz === "poslato_dokument" && mejl.sentAt && (
            <PoslatoBanciKartica replyTo={mejl.replyTo} invoiceNumber={null} sentAt={mejl.sentAt} />
          )}
          {prikaz === "neopisano" && (
            <p className={styles.opis}>Detalji za ovaj status dolaze u sledećem koraku.</p>
          )}
        </div>
      </div>
    </div>
  );
}
