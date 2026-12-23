// PhMb27-29 telefon (Korak 9i-2, "Prodaj devize") - vidi ProdajDevizeTelefon.module.css. Isti obrazac kao
// OdobriTelefon.tsx (TopBar/BottomNav, jedna kolona).
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { IkonaFajl, IkonaPosalji, IkonaUpozorenje, IkonaX, IkonaKvacicaCista } from "@/components/ui/icons";
import { FixedThemeTogglePill } from "@/components/app-shell/FixedThemeTogglePill";
import { TopBar } from "@/components/app-shell/TopBar";
import { BottomNav } from "@/components/app-shell/BottomNav";
import type { ObavestenjeZaPrikaz } from "@/components/app-shell/Zvonce";
import { PregledObrascaSlikaCompact } from "@/components/mejlovi-banke/PregledObrascaSlika";
import { maskirajIban, tekstPotvrdeProdaje } from "@/lib/prodaja-deviza";
import dugmeStyles from "@/components/ui/Button.module.css";
import type { ZajednickoProdajaProps } from "./ProdajDevizeEkran";
import { useAutoResizeTextarea } from "../[id]/odobri/useAutoResizeTextarea";
import styles from "./ProdajDevizeTelefon.module.css";

export function ProdajDevizeTelefon(
  props: ZajednickoProdajaProps & {
    ime: string;
    firma: string;
    inicijal: string;
    mejloviBankeBrojCekaOdobrenje: number;
    obavestenja: ObavestenjeZaPrikaz[];
    imaNeprocitanih: boolean;
  },
) {
  const {
    devizniRacuni,
    racunId,
    onRacunId,
    iznosUnos,
    onIznosUnos,
    adresa,
    onAdresa,
    naslov,
    onNaslov,
    poruka,
    onPoruka,
    kopijaMeni,
    onKopijaMeni,
    greske,
    opstaGreska,
    uspesnoPoslato,
    uToku,
    onPosalji,
    onOdustani,
    onProdajJos,
    pregled,
    pregledNijeSpreman,
    inicijal,
    obavestenja,
    imaNeprocitanih,
    ime,
    firma,
    mejloviBankeBrojCekaOdobrenje,
  } = props;

  const porukaRef = useAutoResizeTextarea(poruka);
  const racun = devizniRacuni.find((r) => r.id === racunId);
  const adresaNepoznata = racun != null && !racun.predlozenaAdresa && !adresa;

  if (uspesnoPoslato) {
    return (
      <div className={styles.telefon} data-testid="prodaja-potvrda-telefon">
        <TopBar ime={ime} firma={firma} inicijal={inicijal} obavestenja={obavestenja} imaNeprocitanih={imaNeprocitanih} />
        <div className={styles.centarOmot}>
          <div className={styles.centarKartica}>
            <div className={styles.centarSadrzaj}>
              <span className={styles.ikonaKrug}>
                <IkonaKvacicaCista size={32} />
              </span>
              <div className={styles.tekstStog}>
                <span className={styles.centarNaslov}>Zahtev za prodaju deviza je poslat banci</span>
                <span className={styles.centarOpis}>
                  {tekstPotvrdeProdaje(uspesnoPoslato.iznos, uspesnoPoslato.valuta)}
                </span>
              </div>
              <div className={styles.vremenskaLinija}>
                <div className={styles.linijaStavka}>
                  <span className={styles.linijaTacka} />
                  <div className={styles.linijaSadrzaj}>
                    <span className={styles.linijaLabela}>Pripremio sam zahtev</span>
                  </div>
                </div>
                <div className={styles.linijaStavka}>
                  <span className={styles.linijaTacka} />
                  <div className={styles.linijaSadrzaj}>
                    <span className={styles.linijaLabela}>Ti si odobrio slanje</span>
                  </div>
                </div>
                <div className={styles.linijaStavka}>
                  <span className={styles.linijaTacka} />
                  <div className={styles.linijaSadrzaj}>
                    <span className={styles.linijaLabela}>Poslato na {uspesnoPoslato.adresa}</span>
                  </div>
                </div>
                <div className={styles.linijaStavka}>
                  <span className={`${styles.linijaTacka} ${styles.linijaTackaCekanje}`} />
                  <div className={styles.linijaSadrzaj}>
                    <span className={styles.linijaLabela}>Čekam potvrdu banke</span>
                    <span className={styles.linijaPodtekst}>Javiću ti čim odgovori</span>
                  </div>
                </div>
              </div>
              <div className={styles.dugmad}>
                <Link
                  href="/mejlovi-banke"
                  className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${dugmeStyles.puniRed}`}
                >
                  Nazad na mejlove
                </Link>
                <Button type="button" varijanta="sekundarno" puniRed onClick={onProdajJos}>
                  Prodaj još
                </Button>
              </div>
            </div>
          </div>
        </div>
        <BottomNav ime={ime} firma={firma} inicijal={inicijal} mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje} />
        <FixedThemeTogglePill />
      </div>
    );
  }

  return (
    <div className={styles.telefon} data-testid="prodaja-devize-telefon">
      <TopBar ime={ime} firma={firma} inicijal={inicijal} obavestenja={obavestenja} imaNeprocitanih={imaNeprocitanih} />

      <div className={styles.sadrzaj}>
        <div className={styles.gornjaTraka}>
          <button type="button" className={styles.nazadPilula} onClick={onOdustani}>
            <IkonaX size={18} /> Nazad
          </button>
        </div>

        <h1 className={styles.naslov}>Prodaj devize</h1>

        {opstaGreska && (
          <div className={styles.banerGreska}>
            <IkonaUpozorenje size={18} />
            <span>{opstaGreska}</span>
          </div>
        )}

        <div className={styles.kartica}>
          <span className={styles.karticaNaslov}>Sa kog deviznog računa prodajem?</span>
          <div className={styles.racunLista}>
            {devizniRacuni.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`${styles.racunRed} ${r.id === racunId ? styles.racunRedIzabran : ""}`}
                onClick={() => onRacunId(r.id)}
              >
                {r.currency} — Devizni račun {maskirajIban(r.iban ?? "")}
              </button>
            ))}
          </div>
          {greske.racun && <span className={styles.greskaTekst}>{greske.racun}</span>}
        </div>

        <div className={styles.poljaKartica}>
          <div className={styles.poljeOmot}>
            <span className={styles.labela}>Iznos koji prodajem</span>
            <input
              className={styles.unosPolje}
              value={iznosUnos}
              onChange={(e) => onIznosUnos(e.target.value)}
              inputMode="decimal"
            />
            {greske.iznos && <span className={styles.greskaTekst}>{greske.iznos}</span>}
            {!greske.iznos && (
              <span className={styles.pomocniTekst}>
                Upiši koliko deviza prodaješ. Stanje računa ne vidim, pa proveri da imaš dovoljno.
              </span>
            )}
          </div>

          <div className={styles.poljeOmot}>
            <span className={styles.labela}>Za</span>
            <input
              className={`${styles.unosPolje} ${adresaNepoznata ? styles.unosPoljeUpozorenje : ""}`}
              value={adresa}
              onChange={(e) => onAdresa(e.target.value)}
              placeholder={adresaNepoznata ? "ime@banka.rs" : undefined}
            />
            {greske.adresa && <span className={styles.greskaTekst}>{greske.adresa}</span>}
            {!greske.adresa && racun && racun.predlozenaAdresa && (
              <span className={styles.pomocniTekst}>Adresa iz mejla banke.</span>
            )}
            {!greske.adresa && adresaNepoznata && (
              <span className={styles.pomocniTekstUpozorenje}>
                Još nemam adresu za zahteve o prodaji deviza. Upiši je jednom, pamtim je.
              </span>
            )}
          </div>

          <div className={styles.poljeOmot}>
            <span className={styles.labela}>Naslov</span>
            <input className={styles.unosPolje} value={naslov} onChange={(e) => onNaslov(e.target.value)} />
          </div>

          <div className={styles.poljeOmot}>
            <span className={styles.labela}>Poruka</span>
            <textarea
              ref={porukaRef}
              className={styles.tekstualnoPolje}
              value={poruka}
              onChange={(e) => onPoruka(e.target.value)}
            />
          </div>

          <div className={styles.prilociOmot}>
            <span className={styles.labela}>Prilozi</span>
            <div className={styles.prilogRed}>
              <span className={styles.prilogIkona}>
                <IkonaFajl size={18} />
              </span>
              <span className={styles.prilogNaziv}>Zahtev za prodaju deviza.pdf</span>
              <span className={styles.prilogPdf}>PDF</span>
            </div>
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

        <div className={styles.dokStageKartica}>
          <span className={styles.dokNaslov}>Dokument koji šaljem</span>
          <div className={styles.tabovi}>
            <span className={styles.tab}>Zahtev</span>
          </div>
          <PregledObrascaSlikaCompact {...pregled} />
        </div>

        <div className={styles.dugmadStog}>
          <Button
            type="button"
            varijanta="primarno"
            puniRed
            className={styles.dugmeVeliko}
            disabled={uToku || pregledNijeSpreman || !adresa.trim()}
            onClick={onPosalji}
          >
            <IkonaPosalji size={18} /> {uToku ? "Šaljem..." : "Pošalji banci"}
          </Button>
          <Button type="button" varijanta="sekundarno" puniRed className={styles.dugmeVeliko} disabled={uToku} onClick={onOdustani}>
            Otkaži
          </Button>
        </div>
      </div>

      <BottomNav ime={ime} firma={firma} inicijal={inicijal} mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje} />
      <FixedThemeTogglePill />
    </div>
  );
}
