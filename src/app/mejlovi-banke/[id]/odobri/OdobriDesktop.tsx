// Mb4/Mb12 desktop (Korak "Mejlovi banke 4") - vidi OdobriDesktop.module.css za tačne vrednosti iz
// frejmova. Ovaj ekran je BEZ okvira aplikacije (nema Sidebar/TopBar), isto kao /fakture/nova.
import { Button } from "@/components/ui/Button";
import { IkonaFajl, IkonaX, IkonaPosalji, IkonaUpozorenje } from "@/components/ui/icons";
import { FixedThemeTogglePill } from "@/components/app-shell/FixedThemeTogglePill";
import { StatusPilula } from "@/app/(app)/mejlovi-banke/StatusPilula";
import { InvoiceDoc } from "@/components/invoice/InvoiceDoc";
import { InvoiceDocPreview } from "@/components/invoice/InvoiceDocPreview";
import { PregledObrascaSlika } from "@/components/mejlovi-banke/PregledObrascaSlika";
import { NAZIV_TABA } from "@/lib/mejl-banke-odobri";
import { formatNovacPunoKod } from "@/lib/money";
import type { ZajednickoProps } from "./OdobriEkran";
import { useAutoResizeTextarea } from "./useAutoResizeTextarea";
import styles from "./OdobriDesktop.module.css";

export function OdobriDesktop(props: ZajednickoProps) {
  const {
    mejl,
    fakturaDoc,
    prodajaPodaci,
    prilozi,
    aktivniTab,
    onTab,
    adresa,
    onAdresa,
    naslov,
    onNaslov,
    poruka,
    onPoruka,
    jeDinarski,
    partijaKnjizenja,
    onPartijaKnjizenja,
    kopijaMeni,
    onKopijaMeni,
    greske,
    opstaGreska,
    uToku,
    onOdobriIPosalji,
    onOdlozi,
    fxIzbor,
    onFxIzbor,
    fxIznosUnos,
    onFxIznosUnos,
    fxIznosGreska,
    ostajeTekst,
    nazivFajla,
    pregledRaspored,
    pregledProdaja,
    pregledNijeSpreman,
  } = props;

  const porukaRef = useAutoResizeTextarea(poruka);

  return (
    <div className={styles.desktop} data-testid="odobri-desktop">
      <div className={styles.red}>
        <div className={styles.formaKolona}>
          <div className={styles.gornjaTraka}>
            <button type="button" className={styles.nazadPilula} onClick={onOdlozi}>
              <IkonaX size={18} /> Nazad
            </button>
            <StatusPilula status="ceka_odobrenje" />
          </div>

          <div className={styles.telo}>
            <h1 className={styles.naslov}>Odobri i pošalji banci</h1>

            {opstaGreska && (
              <div className={styles.banerGreska}>
                <IkonaUpozorenje size={18} />
                <span>{opstaGreska}</span>
              </div>
            )}

            {!jeDinarski && prodajaPodaci && (
              <div className={styles.fxKartica} data-testid="fx-izbor-kartica">
                <span className={styles.fxNaslov}>Šta radimo sa devizama?</span>
                <div className={styles.fxOpcije}>
                  <button
                    type="button"
                    className={`${styles.fxOpcija} ${fxIzbor === "proknjizi" ? styles.fxOpcijaIzabrana : ""}`}
                    onClick={() => onFxIzbor("proknjizi")}
                  >
                    <span className={styles.fxOpcijaGornjiRed}>
                      <span className={`${styles.fxRadio} ${fxIzbor === "proknjizi" ? styles.fxRadioIzabran : ""}`}>
                        {fxIzbor === "proknjizi" && <span className={styles.fxRadioTacka} />}
                      </span>
                      <span className={styles.fxOpcijaNaslov}>Samo proknjiži</span>
                    </span>
                    <span className={styles.fxOpcijaOpis}>Šaljem fakturu i obaveštenje. Devize ostaju na deviznom računu.</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.fxOpcija} ${fxIzbor === "prodaj_sve" ? styles.fxOpcijaIzabrana : ""}`}
                    onClick={() => onFxIzbor("prodaj_sve")}
                  >
                    <span className={styles.fxOpcijaGornjiRed}>
                      <span className={`${styles.fxRadio} ${fxIzbor === "prodaj_sve" ? styles.fxRadioIzabran : ""}`}>
                        {fxIzbor === "prodaj_sve" && <span className={styles.fxRadioTacka} />}
                      </span>
                      <span className={styles.fxOpcijaNaslov}>Prodaj ceo iznos</span>
                    </span>
                    <span className={styles.fxOpcijaOpis}>
                      Šaljem i zahtev za prodaju celog priliva
                      {mejl.amount != null && mejl.currency ? `, ${formatNovacPunoKod(mejl.amount, mejl.currency)}.` : "."}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.fxOpcija} ${fxIzbor === "prodaj_deo" ? styles.fxOpcijaIzabrana : ""}`}
                    onClick={() => onFxIzbor("prodaj_deo")}
                  >
                    <span className={styles.fxOpcijaGornjiRed}>
                      <span className={`${styles.fxRadio} ${fxIzbor === "prodaj_deo" ? styles.fxRadioIzabran : ""}`}>
                        {fxIzbor === "prodaj_deo" && <span className={styles.fxRadioTacka} />}
                      </span>
                      <span className={styles.fxOpcijaNaslov}>Prodaj deo</span>
                    </span>
                    <span className={styles.fxOpcijaOpis}>Šaljem zahtev za iznos koji upišeš.</span>
                  </button>
                </div>
                {fxIzbor === "prodaj_deo" && (
                  <div className={styles.poljeOmot}>
                    <span className={styles.labela}>Iznos koji prodajem</span>
                    <input
                      className={styles.unosPolje}
                      value={fxIznosUnos}
                      onChange={(e) => onFxIznosUnos(e.target.value)}
                      inputMode="decimal"
                    />
                    {fxIznosGreska && <span className={styles.greskaTekst}>{fxIznosGreska}</span>}
                    {!fxIznosGreska && mejl.amount != null && mejl.currency && (
                      <span className={styles.pomocniTekst}>
                        Najviše {formatNovacPunoKod(mejl.amount, mejl.currency)}.
                        {ostajeTekst ? ` Ostaje ${ostajeTekst}.` : ""}
                      </span>
                    )}
                  </div>
                )}
                <span className={styles.fxNapomena}>
                  Zahtev za prodaju deviza možeš da pošalješ i kasnije: Mejlovi banke, Prodaj devize.
                </span>
              </div>
            )}

            <div className={styles.poljeOmot}>
              <span className={styles.labela}>Za</span>
              <input className={styles.unosPolje} value={adresa} onChange={(e) => onAdresa(e.target.value)} />
              {greske.adresa && <span className={styles.greskaTekst}>{greske.adresa}</span>}
            </div>
            <span className={styles.pomocniTekst}>Adresa iz mejla banke. Pošiljalac je bio {mejl.senderEmail}.</span>

            {jeDinarski && (
              <div className={styles.poljeOmot}>
                <span className={styles.labela}>Partija knjiženja</span>
                <input
                  className={styles.unosPolje}
                  value={partijaKnjizenja}
                  onChange={(e) => onPartijaKnjizenja(e.target.value)}
                />
                {greske.partijaKnjizenja && <span className={styles.greskaTekst}>{greske.partijaKnjizenja}</span>}
              </div>
            )}

            <div className={styles.poljeOmot}>
              <span className={styles.labela}>Naslov</span>
              <input className={styles.unosPolje} value={naslov} onChange={(e) => onNaslov(e.target.value)} />
              {greske.naslov && <span className={styles.greskaTekst}>{greske.naslov}</span>}
            </div>

            <div className={styles.poljeOmot}>
              <span className={styles.labela}>Poruka</span>
              <textarea
                ref={porukaRef}
                className={styles.tekstualnoPolje}
                value={poruka}
                onChange={(e) => onPoruka(e.target.value)}
              />
              {greske.poruka && <span className={styles.greskaTekst}>{greske.poruka}</span>}
            </div>

            <div className={styles.prilociOmot}>
              <span className={styles.labela}>Prilozi</span>
              {prilozi.map((vrsta) => (
                <div key={vrsta} className={styles.prilogRed}>
                  <span className={styles.prilogIkona}>
                    <IkonaFajl size={18} />
                  </span>
                  <span className={styles.prilogNaziv}>{nazivFajla(vrsta)}</span>
                  <span className={styles.prilogPdf}>PDF</span>
                </div>
              ))}
            </div>

            <label className={styles.kvacicaRed}>
              <input
                type="checkbox"
                className={styles.kvacicaInput}
                checked={kopijaMeni}
                onChange={(e) => onKopijaMeni(e.target.checked)}
              />
              Pošalji kopiju i meni
            </label>
          </div>

          <div className={styles.podnozje}>
            <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={onOdlozi}>
              Odloži
            </Button>
            <Button
              type="button"
              varijanta="primarno"
              disabled={uToku || pregledNijeSpreman}
              onClick={onOdobriIPosalji}
            >
              <IkonaPosalji size={18} /> {uToku ? "Šaljem..." : "Odobri i pošalji banci"}
            </Button>
          </div>
        </div>

        <div className={styles.desno}>
          <div className={styles.dokStage}>
            <span className={styles.dokNaslov}>Dokumenta koja šaljem</span>
            <div className={styles.tabovi}>
              {prilozi.map((vrsta) => (
                <button
                  key={vrsta}
                  type="button"
                  className={`${styles.tab} ${aktivniTab === vrsta ? styles.tabAktivan : ""}`}
                  onClick={() => onTab(vrsta)}
                >
                  {NAZIV_TABA[vrsta]}
                </button>
              ))}
            </div>
            <div className={styles.papirBox}>
              <InvoiceDocPreview>
                {aktivniTab === "faktura" && fakturaDoc && <InvoiceDoc {...fakturaDoc} />}
                {aktivniTab === "raspored" && <PregledObrascaSlika {...pregledRaspored} />}
                {aktivniTab === "prodaja" && prodajaPodaci && pregledProdaja && (
                  <PregledObrascaSlika {...pregledProdaja} />
                )}
              </InvoiceDocPreview>
            </div>
          </div>
        </div>
      </div>
      <FixedThemeTogglePill />
    </div>
  );
}
