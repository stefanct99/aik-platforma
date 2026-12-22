"use client";

import { useRef, useState, useTransition } from "react";
import type { ImportInvoiceRow, ImportPaymentRow } from "../../../../../generated/prisma/client";
import { Button } from "@/components/ui/Button";
import { IkonaUcitavanje } from "@/components/auth-shell/auth-icons";
import { IkonaUpozorenje } from "@/components/ui/icons";
import { UvozKorak } from "../UvozKorak";
import { azurirajUkljucenostRedaAction, nazadNaUbacivanjeAction, potvrdiUvozAction } from "../actions";
import { MESECI_SR_KRATKO } from "@/lib/obavestenja-vreme";
import prviUlazStyles from "../../PrviUlaz.module.css";
import styles from "../Uvoz.module.css";

const NAJVISE_PRIKAZANIH = 10;

// NE toLocaleDateString("sr-RS", ...) - u ovom okruženju "sr-RS" daje ćirilicu ("1. нов"), frejm (14. jan)
// traži latinicu, zato se koristi POSTOJEĆI spisak (obavestenja-vreme.ts, isti obrazac kao tamo).
function formatDatum(d: Date | null): string {
  if (!d) return "—";
  const datum = new Date(d);
  return `${datum.getUTCDate()}. ${MESECI_SR_KRATKO[datum.getUTCMonth()]}`;
}

function formatIznos(amount: number | null, currency: string | null): string {
  if (amount === null || !currency) return "—";
  const glavnaJedinica = amount / 100;
  return `${glavnaJedinica.toLocaleString("sr-RS", { maximumFractionDigits: 2 })} ${currency}`;
}

function duplikatTekst(razlog: string | null): string {
  if (razlog === "broj_fakture") return "duplikat (postojeći broj fakture)";
  if (razlog === "klijent_datum_iznos") return "duplikat (ista uplata već postoji)";
  return "duplikat";
}

// Kraća verzija SAMO za telefon (zadatak, ispravka tačka 2) - puna varijanta iznad se u koloni klijenta
// (~170px na telefonu) ne uklapa bez sečenja na tri tačke, zato ovde nema zagrada/"već postoji" deo.
function duplikatTekstTelefon(razlog: string | null): string {
  if (razlog === "broj_fakture") return "duplikat broja fakture";
  if (razlog === "klijent_datum_iznos") return "duplikat uplate";
  return "duplikat";
}

type TabKljuc = "fakture" | "uplate" | "ponavljaju";

function RedTabela({
  tip,
  red,
  ukljuceno,
  naOznaci,
}: {
  tip: "faktura" | "uplata";
  red: {
    id: string;
    invoiceNumber: string | null;
    clientName: string | null;
    datum: Date | null;
    amount: number | null;
    currency: string | null;
    isDuplicate: boolean;
    duplicateReason: string | null;
    parseError: string | null;
  };
  ukljuceno: boolean;
  naOznaci: (included: boolean) => void;
}) {
  // Broj/datum su ODVOJENE kolone na desktopu (frejm BgIm21: fiksne širine, isti red za sve), ali na
  // telefonu (frejm PhBgIm21) "broj · datum" je DRUGI red ISPOD imena klijenta, unutar iste kolone kao
  // ime - zato klijent/broj/datum dele JEDAN "kolona" kontejner, ne odvojene flex stavke. Duplikat/greška
  // (frejm nema primer) je iz istog razloga TREĆI red u toj koloni, nikad posle iznosa na istom redu -
  // bez ovoga bi dodatna stavka u flex redu krala prostor od .redPregledaKlijent (flex:1) i pomerala
  // datum/iznos ULEVO baš na redovima sa duplikatom/greškom, razlog zašto kolone nisu bile poravnate
  // (zadatak, tačka 4b).
  const brojIDatum = [red.invoiceNumber, formatDatum(red.datum)].filter(Boolean).join(" · ");
  return (
    <div className={styles.redPregleda} data-testid={`uvoz-red-${tip}`}>
      <input
        type="checkbox"
        className={styles.kvacica}
        checked={ukljuceno}
        onChange={(e) => naOznaci(e.target.checked)}
        aria-label={`Uključi ${red.clientName ?? red.invoiceNumber ?? "red"}`}
      />
      <span className={`${styles.redPregledaBroj} ${styles.samoDesktop}`}>{red.invoiceNumber ?? "—"}</span>
      <span className={styles.redPregledaKlijentKolona}>
        <span className={styles.redPregledaKlijent}>{red.clientName ?? "—"}</span>
        <span className={`${styles.redPregledaBrojDatumTelefon} ${styles.samoTelefon}`}>{brojIDatum || "—"}</span>
        {red.parseError ? (
          <span className={styles.redPregledaGreska}>
            <IkonaUpozorenje size={14} /> {red.parseError}
          </span>
        ) : red.isDuplicate ? (
          <span className={styles.redPregledaDuplikatOznaka}>
            <span className={styles.samoDesktop}>{duplikatTekst(red.duplicateReason)}</span>
            <span className={styles.samoTelefon}>{duplikatTekstTelefon(red.duplicateReason)}</span>
          </span>
        ) : null}
      </span>
      <span className={`${styles.redPregledaDatum} ${styles.samoDesktop}`}>{formatDatum(red.datum)}</span>
      <span className={styles.redPregledaIznos}>{formatIznos(red.amount, red.currency)}</span>
    </div>
  );
}

// Pregled "Evo šta sam pronašla" (BgIm21/22, PhBgIm21/22 - zadatak tačka 3). Tabovi/redovi/checkbox
// menjaju SAMO klijentski state (optimistički) - azurirajUkljucenostRedaAction se zove u pozadini, bez
// čekanja da bi klik na checkbox delovao trenutno (iste prirode kao DodajResenjeForm.tsx EkranProvere).
export function PregledForm({
  batchId,
  fakture,
  uplate,
  ponavljaju,
}: {
  batchId: string;
  fakture: ImportInvoiceRow[];
  uplate: ImportPaymentRow[];
  ponavljaju: ImportInvoiceRow[];
}) {
  const [tab, setTab] = useState<TabKljuc>("fakture");
  const [ukljucenostFakture, setUkljucenostFakture] = useState<Record<string, boolean>>(
    Object.fromEntries(fakture.map((f) => [f.id, f.included])),
  );
  const [ukljucenostUplate, setUkljucenostUplate] = useState<Record<string, boolean>>(
    Object.fromEntries(uplate.map((u) => [u.id, u.included])),
  );
  const [greska, setGreska] = useState<string | null>(null);
  const [uToku, pokreni] = useTransition();
  // Checkbox se upisuje u pozadini (optimistički, bez čekanja - zadatak tačka 3), ALI "Nazad"/"Uvezi sve"
  // moraju da SAČEKAJU sve još-neispisane izmene pre nego što nastave (bez ovoga: brz klik na checkbox pa
  // odmah "Nazad"/"Uvezi sve" bi mogao da stigne na server PRE upisa tog checkbox-a i izgubi ga).
  const ceka = useRef<Promise<void>[]>([]);

  function naOzanciFakturu(rowId: string, included: boolean) {
    setUkljucenostFakture((trenutno) => ({ ...trenutno, [rowId]: included }));
    ceka.current.push(azurirajUkljucenostRedaAction(batchId, "faktura", rowId, included));
  }
  function naOznaciUplatu(rowId: string, included: boolean) {
    setUkljucenostUplate((trenutno) => ({ ...trenutno, [rowId]: included }));
    ceka.current.push(azurirajUkljucenostRedaAction(batchId, "uplata", rowId, included));
  }
  async function sacekajCheckboxove() {
    await Promise.all(ceka.current);
  }

  const devizneUplate = uplate.filter((u) => u.currency && u.currency !== "RSD").length;
  const devizneSve =
    devizneUplate + fakture.filter((f) => f.currency && f.currency !== "RSD").length;

  // nazivTelefon (ispravka, zadatak tačka 1): "Ponavljaju se (N)" + "Fakture (N)" + "Uplate (N)" ne staju
  // u 365px na telefonu bez sečenja zatvorene zagrade (293px raspoloživo u kartici, graničan slučaj i sa
  // manjim razmakom) - kraći "Ponavljaju" bez "se" na telefonu daje dovoljno rezerve, desktop zadržava
  // pun tekst iz frejma BgIm21/22 (ima dosta prostora, 880px kartica).
  const spisak: { kljuc: TabKljuc; naziv: string; nazivTelefon?: string; broj: number }[] = [
    { kljuc: "fakture", naziv: "Fakture", broj: fakture.length },
    { kljuc: "uplate", naziv: "Uplate", broj: uplate.length },
    { kljuc: "ponavljaju", naziv: "Ponavljaju se", nazivTelefon: "Ponavljaju", broj: ponavljaju.length },
  ];

  const aktivniRedovi =
    tab === "fakture" ? fakture : tab === "uplate" ? uplate : ponavljaju;
  const prikazani = aktivniRedovi.slice(0, NAJVISE_PRIKAZANIH);
  const preostalo = aktivniRedovi.length - prikazani.length;

  async function potvrdi() {
    setGreska(null);
    await sacekajCheckboxove();
    const rezultat = await potvrdiUvozAction(batchId);
    if (!rezultat.ok) setGreska(rezultat.razlog);
  }

  async function nazad() {
    await sacekajCheckboxove();
    await nazadNaUbacivanjeAction(batchId);
  }

  return (
    <UvozKorak
      naslov="Evo šta sam pronašla"
      podnaslov="Pročitala sam tvoje fajlove. Proveri pre nego što uvezem, ništa se ne upisuje dok ne potvrdiš."
    >
      <div className={styles.statRed}>
        <div className={styles.statStavka}>
          <span className={styles.statBroj}>{fakture.length}</span>
          <span className={styles.statLabela}>faktura</span>
        </div>
        <div className={styles.statStavka}>
          <span className={styles.statBroj}>{uplate.length}</span>
          <span className={styles.statLabela}>uplata</span>
        </div>
        <div className={styles.statStavka}>
          <span className={styles.statBroj}>{ponavljaju.length}</span>
          {/* Kraća etiketa na telefonu (frejm PhBgIm21/22) - puna se ne uklapa u 2 kolone bez prelamanja. */}
          <span className={`${styles.statLabela} ${styles.samoDesktop}`}>fakture se ponavljaju</span>
          <span className={`${styles.statLabela} ${styles.samoTelefon}`}>se ponavljaju</span>
        </div>
        <div className={styles.statStavka}>
          <span className={styles.statBroj}>{devizneSve}</span>
          <span className={`${styles.statLabela} ${styles.samoDesktop}`}>uplate u devizama</span>
          <span className={`${styles.statLabela} ${styles.samoTelefon}`}>u devizama</span>
        </div>
      </div>

      <div className={styles.tabRed}>
        {spisak.map((t) => (
          <button
            key={t.kljuc}
            type="button"
            className={`${styles.tab} ${tab === t.kljuc ? styles.tabAktivan : ""}`}
            onClick={() => setTab(t.kljuc)}
          >
            <span className={styles.samoDesktop}>
              {t.naziv} ({t.broj})
            </span>
            <span className={styles.samoTelefon}>
              {t.nazivTelefon ?? t.naziv} ({t.broj})
            </span>
          </button>
        ))}
      </div>

      <div data-testid={`uvoz-tabela-${tab}`}>
        {prikazani.map((red) =>
          tab === "uplate" ? (
            <RedTabela
              key={red.id}
              tip="uplata"
              red={{ ...red, datum: (red as ImportPaymentRow).paymentDate }}
              ukljuceno={ukljucenostUplate[red.id] ?? true}
              naOznaci={(included) => naOznaciUplatu(red.id, included)}
            />
          ) : (
            <RedTabela
              key={red.id}
              tip="faktura"
              red={{ ...red, datum: (red as ImportInvoiceRow).issueDate }}
              ukljuceno={ukljucenostFakture[red.id] ?? true}
              naOznaci={(included) => naOzanciFakturu(red.id, included)}
            />
          ),
        )}
        {preostalo > 0 && (
          <p className={styles.footerTrunc}>
            i još {preostalo} {tab === "uplate" ? "uplata" : "faktura"}
          </p>
        )}
      </div>

      {devizneUplate > 0 && (
        <div className={styles.napomenaBanner}>
          <IkonaUpozorenje size={16} />
          <span>
            Za {devizneUplate} {devizneUplate === 1 ? "uplatu" : "uplate"} u devizama kurs za dan uplate
            povlačim sama, ne moraš ništa da unosiš.
          </span>
        </div>
      )}

      {greska && (
        <span className={prviUlazStyles.podnaslov} role="alert">
          <IkonaUpozorenje size={16} /> {greska}
        </span>
      )}

      <div className={prviUlazStyles.navRed}>
        <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={() => pokreni(async () => nazad())}>
          Nazad
        </Button>
        <Button type="button" varijanta="primarno" disabled={uToku} onClick={() => pokreni(async () => potvrdi())}>
          {uToku ? (
            <>
              <IkonaUcitavanje size={20} className={prviUlazStyles.spiner} />
              Uvozim...
            </>
          ) : (
            "Uvezi sve"
          )}
        </Button>
      </div>
    </UvozKorak>
  );
}
