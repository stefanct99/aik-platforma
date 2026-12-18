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
import type { OtvorenaFakturaZaPovezivanje } from "@/lib/invoices";
import {
  DETALJ_IGNORISANO_ODGOVOR_BANKE_NEUPAREN,
  DETALJ_IGNORISANO_ODGOVOR_BANKE_UPAREN,
  DETALJ_UPOZORENJA_DODATNI_DOKUMENT,
  DETALJ_UPOZORENJA_NEPOZNATO,
  DETALJ_UPOZORENJA_ODGOVOR_BANKE,
  NASLOV_UPOZORENJA_DODATNI_DOKUMENT,
  NASLOV_UPOZORENJA_NEPOZNATO,
  NASLOV_UPOZORENJA_ODGOVOR_BANKE,
  NASLOV_UPOZORENJA_PRILIV,
  podrazumevaniOdgovorBanci,
  tekstUpozorenjaPriliv,
} from "@/lib/mejl-banke-pomoc";
import { izracunajPrilozi, nazivFajlaPriloga } from "@/lib/mejl-banke-odobri";
import { odrediKompozicijuAutomatskogSlanja, odrediKompozicijuProdajeDeviza } from "@/lib/mejl-banke-detalj-automatski";
import {
  pronadjiBankaOdgovorilaAt,
  pronadjiMejlOdgovoraId,
  pronadjiProcitaneVrednosti,
  recenicaUparen,
} from "@/lib/mejl-banke-odgovor-banke";
import { StatusPilula } from "./StatusPilula";
import { DugmeUskoro } from "./DugmeUskoro";
import { MejlBankeKartica } from "./MejlBankeKartica";
import { StaSamUradioKartica } from "./StaSamUradioKartica";
import { KomeVracamKartica } from "./KomeVracamKartica";
import { SlanjeKartica } from "./SlanjeKartica";
import { PoslatoBanciKartica } from "./PoslatoBanciKartica";
import { IstorijaProdajeDevizaKartica } from "./IstorijaProdajeDevizaKartica";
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
  fakture: OtvorenaFakturaZaPovezivanje[];
  ownerName: string;
}) {
  const iznosTekst = mejl.amount != null && mejl.currency ? formatNovacPunoKod(mejl.amount, mejl.currency) : null;
  // Naslov (h1) pokazuje platioca SAMO kad je stvarno poznat (naslovDetalja ga inače izostavlja) - za
  // razliku od "platilac" ispod, koji za "Slanje" karticu UVEK treba neki tekst (uključujući zamene kao
  // "Nepoznat pošiljalac").
  const platilacNaslov = mejl.client?.name ?? mejl.posiljaocNaziv ?? null;
  const platilac = nazivPlatiocaIliZamena(mejl.kind, mejl.client?.name ?? null, mejl.posiljaocNaziv);
  // Korak 6d: kompozicija (uzrok/"Slanje" kartica) SAMO za poslato_automatski - ručno odobravanje nema
  // "uzrok" (korisnik je sam kliknuo). Korak 7a: deo "Prodaja deviza" VIŠE NIJE ekskluzivno automatski -
  // poslato_banci sa fxProdatoAmount (prikaz "poslato_devizni") koristi ISTU kompoziciju ispod
  // (kompozicijaProdaje), jer kurs nikad nije poznat u trenutku slanja ni tu ni tamo.
  const kompozicija =
    mejl.status === "poslato_automatski"
      ? odrediKompozicijuAutomatskogSlanja(mejl, mejl.client?.autoSendMode ?? "nasledi")
      : null;
  const kompozicijaProdaje =
    prikaz === "poslato_devizni" && mejl.status === "poslato_banci" ? odrediKompozicijuProdajeDeviza(mejl) : null;
  const bankaOdgovorilaAt = pronadjiBankaOdgovorilaAt(mejl.istorija);
  const procitano = pronadjiProcitaneVrednosti(mejl.istorija);
  const procitanoUspesno = procitano.kurs != null && procitano.dinari != null;
  const mejlOdgovoraId = pronadjiMejlOdgovoraId(mejl.istorija);
  const kursZabelezenAt = mejl.fxKursZabelezenAt ?? mejl.updatedAt;
  const poslatoBanciPrilozi = izracunajPrilozi({
    invoiceNumber: mejl.invoice?.number ?? null,
    jeDinarski: mejl.currency === "RSD",
    // Korak 9i-2 - fxProdatoAmount non-null znači, za sve podatke od ovog koraka nadalje, da je Zahtev
    // zaista i sačinjen/poslat (videti izveštaj za objašnjenje ove veze).
    posaljiZahtev: mejl.fxProdatoAmount != null,
  }).map((vrsta) => nazivFajlaPriloga(vrsta, mejl.invoice?.number ?? null));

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
          {kompozicija && kompozicija.uzrok === "opste" && mejl.invoice && (
            <Link
              href={`/fakture/${mejl.invoice.id}`}
              className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}
            >
              Otvori fakturu {mejl.invoice.number}
            </Link>
          )}
          {kompozicija && kompozicija.uzrok === "izuzetak" && (
            <Link href="/mejlovi-banke/podesavanja" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}>
              Promeni podešavanje
            </Link>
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
          {kompozicijaProdaje && mejl.sentAt && (
            <IstorijaProdajeDevizaKartica
              sentAt={mejl.sentAt}
              kursPoznat={kompozicijaProdaje.kursPoznat}
              kursZabelezenAt={kursZabelezenAt}
              bankaOdgovorilaAt={bankaOdgovorilaAt}
              procitanoUspesno={procitanoUspesno}
            />
          )}
          {kompozicija && kompozicija.imaFxProdaju && mejl.sentAt && (
            <IstorijaProdajeDevizaKartica
              sentAt={mejl.sentAt}
              kursPoznat={kompozicija.kursPoznat}
              kursZabelezenAt={kursZabelezenAt}
              bankaOdgovorilaAt={bankaOdgovorilaAt}
              procitanoUspesno={procitanoUspesno}
            />
          )}
        </div>
        <div className={styles.desno}>
          {mejl.staSamUradio.length > 0 && <StaSamUradioKartica stavke={mejl.staSamUradio} />}
          {prikaz === "ceka" && (
            <>
              <KomeVracamKartica replyTo={mejl.replyTo} senderEmail={mejl.senderEmail} />
              <SlanjeKartica cekaOdobrenje platilac={platilac} clientId={mejl.client?.id} />
            </>
          )}
          {prikaz === "poslato_dinarski" && mejl.status === "poslato_banci" && mejl.sentAt && (
            <>
              <PoslatoBanciKartica
                replyTo={mejl.replyTo}
                prilozi={mejl.invoice ? [`Faktura ${mejl.invoice.number.replace(/\//g, "-")}.pdf`] : []}
                sentAt={mejl.sentAt}
              />
              <SlanjeKartica cekaOdobrenje={false} platilac={platilac} clientId={mejl.client?.id} />
            </>
          )}
          {kompozicija && !kompozicija.imaFxProdaju && mejl.sentAt && (
            <PoslatoBanciKartica replyTo={mejl.replyTo} prilozi={poslatoBanciPrilozi} sentAt={mejl.sentAt} />
          )}
          {kompozicija?.prikaziSlanjeKarticu && (
            <SlanjeKartica cekaOdobrenje={false} platilac={platilac} clientId={mejl.client?.id} />
          )}
          {kompozicijaProdaje && mejl.fxProdatoAmount != null && (
            <ProdajaDevizaKartica
              mejlId={mejl.id}
              prodatoAmount={mejl.fxProdatoAmount}
              prodatoValuta={mejl.currency ?? "EUR"}
              kurs={mejl.fxKurs}
              dobijenoRsd={mejl.fxDobijenoRsd}
              procitaniKurs={procitano.kurs}
              procitanoDinari={procitano.dinari}
              mejlOdgovoraId={mejlOdgovoraId}
              bankaOdgovorilaAt={bankaOdgovorilaAt}
            />
          )}
          {kompozicija && kompozicija.imaFxProdaju && mejl.fxProdatoAmount != null && (
            <ProdajaDevizaKartica
              mejlId={mejl.id}
              prodatoAmount={mejl.fxProdatoAmount}
              prodatoValuta={mejl.currency ?? "EUR"}
              kurs={mejl.fxKurs}
              dobijenoRsd={mejl.fxDobijenoRsd}
              procitaniKurs={procitano.kurs}
              procitanoDinari={procitano.dinari}
              mejlOdgovoraId={mejlOdgovoraId}
              bankaOdgovorilaAt={bankaOdgovorilaAt}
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
                amount={mejl.amount}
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
          {prikaz === "treba_pomoc_odgovor_banke" && (
            <>
              <PrilivUpozorenjeBaner
                naslov={NASLOV_UPOZORENJA_ODGOVOR_BANKE}
                detalj={DETALJ_UPOZORENJA_ODGOVOR_BANKE}
              />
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
            <p className={styles.opis}>
              {mejl.kind === "odgovor_na_prodaju"
                ? mejl.staSamUradio.includes(recenicaUparen())
                  ? DETALJ_IGNORISANO_ODGOVOR_BANKE_UPAREN
                  : DETALJ_IGNORISANO_ODGOVOR_BANKE_NEUPAREN
                : "Obeleženo je da ovo nije tvoj priliv. Ništa nije poslato banci."}
            </p>
          )}
          {prikaz === "poslato_dokument" && mejl.sentAt && (
            <PoslatoBanciKartica replyTo={mejl.replyTo} prilozi={[]} sentAt={mejl.sentAt} />
          )}
          {prikaz === "neopisano" && (
            <p className={styles.opis}>Detalji za ovaj status dolaze u sledećem koraku.</p>
          )}
        </div>
      </div>
    </div>
  );
}
