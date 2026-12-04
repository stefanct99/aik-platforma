// Kalendar - desktop raspored (Kl1/Kl3/Kl9, ispravka 10f-1). Vrednosti izmerene iz frejma (korisnik ih je
// dao direktno u zadatku) - videti izveštaj za tačke koje NISU bile navedene (frejmovi Kl1/Kl3/Kl9 sami
// nisu dostupni u ovom repozitorijumu) i odluke koje su morale biti donete same.
import Link from "next/link";
import { IkonaPlus, IkonaStrelicaDesno, IkonaX, IkonaZvonce } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { Button } from "@/components/ui/Button";
import { formatNovacPuno } from "@/lib/money";
import { nazivMesecaUsluge } from "@/lib/porez-rokovi";
import {
  DANI_SR_KRATKO,
  SVI_TIPOVI,
  danKljuc,
  filtrirajZaListaFilter,
  isteDatumi,
  kratakDatum,
  napomenaPomerenogRoka,
  naslovDanaPun,
  nazivIGodinaMeseca,
  nedeljeMeseca,
  oznakaDana,
  razvrstajZaListu,
  type KalendarDogadjaj,
} from "@/lib/kalendar";
import type { PodaciMeseca, DetaljDrzave, DetaljFakture as DetaljFaktureTip } from "@/lib/kalendar-db";
import type { Pogled, ListaFilter, PodsetniciStanje } from "./KalendarEkran";
import { NAZIV_TIPA, IKONA_TIPA } from "./tipDogadjaja";
import { KarticaKasneFakture } from "./KarticaKasneFakture";
import { KarticaSledeciRokovi } from "./KarticaSledeciRokovi";
import { KarticaPrazno } from "./KarticaPrazno";
import { NapomenaIskra } from "./NapomenaIskra";
import { PanelDetalja } from "./PanelDetalja";
import { DetaljPoreza } from "./DetaljPoreza";
import { DetaljFakture } from "./DetaljFakture";
import { PanelPodsetnici } from "./PanelPodsetnici";
import { DugmePodsetnik } from "./DugmePodsetnik";
import { DugmeOznaciMesecPlacenim } from "./DugmeOznaciMesecPlacenim";
import tipStyles from "./TipoviBoja.module.css";
import styles from "./KalendarDesktop.module.css";

function kljucMeseca(godina: number, mesecIndeks: number): string {
  return `${godina}-${String(mesecIndeks + 1).padStart(2, "0")}`;
}
function susedniMesec(godina: number, mesecIndeks: number, delta: number): { godina: number; mesecIndeks: number } {
  const d = new Date(godina, mesecIndeks + delta, 1);
  return { godina: d.getFullYear(), mesecIndeks: d.getMonth() };
}
function hrefMesec(godina: number, mesecIndeks: number, pogled: Pogled): string {
  return `/kalendar?mesec=${kljucMeseca(godina, mesecIndeks)}&pogled=${pogled}`;
}
function hrefPogled(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}`;
}
function hrefListaFilter(filter: ListaFilter): string {
  return `/kalendar?pogled=lista&filter=${filter}`;
}
// Izbor dana (Kl2, ispravka 10f-2) - klik na VEĆ izabran dan ga uklanja (zadatak: "ponovni klik...
// zatvara"), što automatski zatvara i otvoren detalj (nema "dan" u URL-u bez koga "detalj" nema smisla).
function hrefDan(mesec: string, datum: Date, izabraniDanKljuc: string | null): string {
  const kljuc = danKljuc(datum);
  if (izabraniDanKljuc === kljuc) return hrefMesec2(mesec);
  return `/kalendar?mesec=${mesec}&pogled=mesec&dan=${kljuc}`;
}
function hrefMesec2(mesec: string): string {
  return `/kalendar?mesec=${mesec}&pogled=mesec`;
}
function hrefZatvoriDan(mesec: string): string {
  return hrefMesec2(mesec);
}
// "pogled" se prosleđuje (ispravka 10f-2) - ne hardkodovano "mesec": otvaranje/zatvaranje detalja iz
// Liste mora da OSTANE na Listi (ranije je zatvaranje drawer-a otvorenog iz Liste vraćalo na Mesec
// pregled, jer je href bio hardkodovan - stvarna regresija koju je ova ispravka otkrila).
function hrefOtvoriDetalj(mesec: string, pogled: Pogled, danKljucVrednost: string, detaljKljuc: string): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&dan=${danKljucVrednost}&detalj=${detaljKljuc}`;
}
function hrefZatvoriDetalj(mesec: string, pogled: Pogled, danKljucVrednost: string): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&dan=${danKljucVrednost}`;
}
// Panel "Podsetnici" (Korak 10f-4) - nezavisan od "dan"/"detalj" (zadatak), zato čuva SAMO mesec/pogled/
// filter koji su već u URL-u (ne "dan", ne "detalj" - otvaranje Podsetnika namerno zatvara bilo koji
// otvoren drawer dana, isti princip kao što hrefOtvoriDetalj ispod nikad ne nosi "podsetnici").
function hrefOtvoriPodsetnici(mesec: string, pogled: Pogled, filter: ListaFilter): string {
  const dodatno = pogled === "lista" ? `&filter=${filter}` : "";
  return `/kalendar?mesec=${mesec}&pogled=${pogled}${dodatno}&podsetnici=1`;
}
function hrefZatvoriPodsetnici(mesec: string, pogled: Pogled, filter: ListaFilter): string {
  const dodatno = pogled === "lista" ? `&filter=${filter}` : "";
  return `/kalendar?mesec=${mesec}&pogled=${pogled}${dodatno}`;
}
function kapitalizuj<T extends string>(s: T): Capitalize<T> {
  return (s.charAt(0).toUpperCase() + s.slice(1)) as Capitalize<T>;
}

function Zaglavlje({ hrefPodsetnici }: { hrefPodsetnici: string }) {
  return (
    <div className={styles.zaglavljeRed}>
      <div className={styles.naslovBlok}>
        <h1 className={styles.naslov}>Kalendar</h1>
        <p className={styles.opis}>Rokovi za državu, fakture i ponavljajuće fakture na jednom mestu.</p>
      </div>
      <div className={styles.zaglavljeDugmad}>
        <Link id="desktop-otvori-podsetnici" href={hrefPodsetnici} className={styles.dugmeSporedno}>
          <IkonaZvonce size={18} />
          Podsetnici
        </Link>
        <button type="button" className={styles.dugmePrimarno} title="Dolazi u koraku 10f-6">
          <IkonaPlus size={18} />
          Dodaj događaj
        </button>
      </div>
    </div>
  );
}

function Segment({ mesec, pogled }: { mesec: string; pogled: Pogled }) {
  return (
    <div className={styles.segment}>
      <Link href={hrefPogled(mesec, "mesec")} className={`${styles.deoSegmenta} ${pogled === "mesec" ? styles.deoSegmentaAktivan : ""}`}>
        Mesec
      </Link>
      <Link href={hrefPogled(mesec, "lista")} className={`${styles.deoSegmenta} ${pogled === "lista" ? styles.deoSegmentaAktivan : ""}`}>
        Lista
      </Link>
      <span className={`${styles.deoSegmenta} ${styles.deoSegmentaOnemogucen}`} title="Dolazi u koraku 10f-5">
        Godina
      </span>
    </div>
  );
}

function Legenda() {
  return (
    <div className={styles.legenda}>
      {SVI_TIPOVI.map((tip) => (
        <span key={tip} className={styles.legendaStavka}>
          <span className={`${styles.legendaTacka} ${tipStyles[`dot${kapitalizuj(tip)}`]}`} />
          {NAZIV_TIPA[tip]}
        </span>
      ))}
    </div>
  );
}

function Dogadjaj({ dogadjaj }: { dogadjaj: KalendarDogadjaj }) {
  return (
    <span
      className={`${styles.dogadjaj} ${tipStyles[`bg${kapitalizuj(dogadjaj.tip)}`]} ${tipStyles[`text${kapitalizuj(dogadjaj.tip)}`]}`}
    >
      <span className={`${styles.dogadjajTacka} ${tipStyles[`dot${kapitalizuj(dogadjaj.tip)}`]}`} />
      {dogadjaj.celijaTekst}
    </span>
  );
}

function Mreza({
  godina,
  mesecIndeks,
  danas,
  dogadjaji,
  mesec,
  izabraniDanKljuc,
}: {
  godina: number;
  mesecIndeks: number;
  danas: Date;
  dogadjaji: KalendarDogadjaj[];
  mesec: string;
  izabraniDanKljuc: string | null;
}) {
  const nedelje = nedeljeMeseca(godina, mesecIndeks);
  const poDanu = new Map<string, KalendarDogadjaj[]>();
  for (const d of dogadjaji) {
    const kljuc = `${d.datum.getFullYear()}-${d.datum.getMonth()}-${d.datum.getDate()}`;
    if (!poDanu.has(kljuc)) poDanu.set(kljuc, []);
    poDanu.get(kljuc)!.push(d);
  }

  return (
    <div className={styles.mreza}>
      <div className={styles.zaglavljeDana}>
        {DANI_SR_KRATKO.map((d) => (
          <span key={d} className={styles.nazivDana}>
            {d}
          </span>
        ))}
      </div>
      {nedelje.map((nedelja, i) => (
        <div key={i} className={styles.red}>
          {nedelja.map(({ datum, uMesecu }) => {
            const kljuc = `${datum.getFullYear()}-${datum.getMonth()}-${datum.getDate()}`;
            const dogadjajiDana = poDanu.get(kljuc) ?? [];
            const danasnji = isteDatumi(datum, danas);
            const izabran = izabraniDanKljuc === danKljuc(datum);
            return (
              <Link
                key={kljuc}
                href={hrefDan(mesec, datum, izabraniDanKljuc)}
                className={`${styles.celija} ${!uMesecu ? styles.celijaVanMeseca : ""} ${izabran ? styles.celijaIzabrana : ""}`}
              >
                <span className={`${styles.brojDana} ${danasnji ? styles.brojDanasPilula : ""} ${!uMesecu ? styles.brojVanMeseca : ""}`}>
                  {datum.getDate()}
                </span>
                <div className={styles.dogadjajiCelije}>
                  {dogadjajiDana.map((dog) => (
                    <Dogadjaj key={dog.kljuc} dogadjaj={dog} />
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Dugmad reda Liste (ispravka 10f-2) - ISTA dugmad/akcije kao u kartici izabranog dana (RedDogadjajaDana
// iznad): država "Označi kao plaćeno" (vizuelno, do 10f-3) + "Detalji" (otvara ISTI DetaljPoreza drawer -
// mesec/dan se računaju iz datuma TE stavke, ne iz trenutno prikazanog meseca, Lista je mesečno
// nezavisna), dospeva/kasni "Pošalji podsetnik" (isti DugmePodsetnik) + "Otvori fakturu" (isti direktan
// link na /fakture/{id}, BEZ drawer-a - dosledno danu, ne KarticaKasneFakture), ponavljajuća samo
// "Detalji" vizuelno (zadatak ne opisuje sadržaj panela, isto kao dan).
function DugmadListaReda({ dogadjaj }: { dogadjaj: KalendarDogadjaj }) {
  if (dogadjaj.tip === "drzava") {
    const danKljucVrednost = danKljuc(dogadjaj.datum);
    const mesecStavke = kljucMeseca(dogadjaj.datum.getFullYear(), dogadjaj.datum.getMonth());
    return (
      <>
        {/* Trajni nalog (10f-2) nema dugme (10f-3) - "drzava" događaj bez svih stavki plaćenih se inače
            uvek prikazuje (sastaviDogadjajeMeseca ga uklanja čim je ceo mesec plaćen), zato ovde NIJE
            potrebna provera "već plaćen mesec" (ne bi se ni stiglo do ovog reda - videti izveštaj). */}
        {!dogadjaj.automatskoPlacanje && <DugmeOznaciMesecPlacenim mesec={mesecStavke} />}
        <Link
          id={`desktop-otvori-drzava-${danKljucVrednost}`}
          href={hrefOtvoriDetalj(mesecStavke, "lista", danKljucVrednost, "drzava")}
          className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
        >
          Detalji
        </Link>
      </>
    );
  }
  if (dogadjaj.tip === "dospeva" || dogadjaj.tip === "kasni") {
    return (
      <>
        <DugmePodsetnik
          invoiceId={dogadjaj.kljuc.replace("faktura-", "")}
          broj={dogadjaj.brojFakture ?? ""}
          billingEmail={dogadjaj.billingEmail}
          jezik={dogadjaj.jezik ?? "sr"}
          tekst="Pošalji podsetnik"
          varijanta="sekundarno"
        />
        <Link
          href={`/fakture/${dogadjaj.kljuc.replace("faktura-", "")}`}
          className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
        >
          Otvori fakturu
        </Link>
      </>
    );
  }
  return (
    <Button type="button" varijanta="sekundarno" title="Nije navedeno u zadatku - vizuelno">
      Detalji
    </Button>
  );
}

function ListaKartica({ stavke, danas }: { stavke: KalendarDogadjaj[]; danas: Date }) {
  const grupe = razvrstajZaListu(stavke, danas);
  if (grupe.length === 0) {
    return <p className={styles.listaPrazno}>Nema događaja za ovaj filter.</p>;
  }
  return (
    <div className={styles.listaKartica}>
      {grupe.map((grupa) => (
        <div key={grupa.naslov} className={styles.listaGrupa}>
          <span className={`${styles.listaNaslovGrupe} ${grupa.naslov === "Kasni" ? styles.listaNaslovGrupeKasni : ""}`}>
            {grupa.naslov}
          </span>
          {grupa.stavke.map((d) => {
            const Ikona = IKONA_TIPA[d.tip];
            return (
              <div key={d.kljuc} className={styles.listaRed}>
                <span className={`${styles.listaIkonaKrug} ${tipStyles[`bg${kapitalizuj(d.tip)}`]}`}>
                  <Ikona size={18} className={tipStyles[`text${kapitalizuj(d.tip)}`]} />
                </span>
                <span className={styles.listaTekst}>
                  <span className={styles.listaRedNaslov}>{d.brojFakture ? `${d.brojFakture}, ${d.naslov}` : d.naslov}</span>
                  <span className={styles.listaRedPodnaslov}>{d.tipLabela}</span>
                </span>
                <span className={styles.listaIznos}>{d.iznosPara == null ? "—" : formatNovacPuno(d.iznosPara, d.valuta)}</span>
                <div className={styles.listaDugmad}>
                  <DugmadListaReda dogadjaj={d} />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Red događaja u kartici izabranog dana (Kl2, ispravka 10f-2) - dugmad zavise od tipa: država
// ("Označi kao plaćeno" vizuelno + "Detalji" otvara drawer Kl4), faktura ("Pošalji podsetnik" otvara
// POSTOJEĆI dijalog + "Otvori fakturu" vodi DIREKTNO na /fakture/{id}, bez drawer-a - zadatak razlikuje
// ovo od "Otvori" dugmeta na kartici kasne fakture/Listi, koje OTVARA drawer, videti DetaljFakture.tsx),
// ponavljajuća (samo "Detalji" - zadatak ne opisuje sadržaj panela za nju, ostavljeno vizuelno, bez
// href/akcije - prijavljeno u izveštaju).
function RedDogadjajaDana({
  dogadjaj,
  mesec,
  danKljucVrednost,
}: {
  dogadjaj: KalendarDogadjaj;
  mesec: string;
  danKljucVrednost: string;
}) {
  const Ikona = IKONA_TIPA[dogadjaj.tip];
  const naslov = dogadjaj.tip === "drzava" ? "Porez i doprinosi" : dogadjaj.celijaTekst;
  return (
    <div className={styles.redDana}>
      <span className={`${styles.redDanaIkona} ${tipStyles[`bg${kapitalizuj(dogadjaj.tip)}`]}`}>
        <Ikona size={18} className={tipStyles[`text${kapitalizuj(dogadjaj.tip)}`]} />
      </span>
      <span className={styles.redDanaTekst}>
        <span className={styles.redDanaNaslov}>{naslov}</span>
        <span className={styles.redDanaPodnaslov}>
          {dogadjaj.tip === "drzava"
            ? `Za ${nazivMesecaUsluge(mesec)}, rok ${kratakDatum(dogadjaj.datum)}`
            : dogadjaj.naslov}
        </span>
      </span>
      <span className={styles.redDanaIznos}>
        {dogadjaj.iznosPara == null ? "—" : formatNovacPuno(dogadjaj.iznosPara, dogadjaj.valuta)}
      </span>
      <div className={styles.redDanaDugmad}>
        {dogadjaj.tip === "drzava" && (
          <>
            {!dogadjaj.automatskoPlacanje && <DugmeOznaciMesecPlacenim mesec={mesec} />}
            <Link
              id={`desktop-otvori-${dogadjaj.kljuc}-${danKljucVrednost}`}
              href={hrefOtvoriDetalj(mesec, "mesec", danKljucVrednost, dogadjaj.kljuc)}
              className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
            >
              Detalji
            </Link>
          </>
        )}
        {(dogadjaj.tip === "dospeva" || dogadjaj.tip === "kasni") && (
          <>
            <DugmePodsetnik
              invoiceId={dogadjaj.kljuc.replace("faktura-", "")}
              broj={dogadjaj.brojFakture ?? ""}
              billingEmail={dogadjaj.billingEmail}
              jezik={dogadjaj.jezik ?? "sr"}
              tekst="Pošalji podsetnik"
              varijanta="sekundarno"
            />
            <Link href={`/fakture/${dogadjaj.kljuc.replace("faktura-", "")}`} className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}>
              Otvori fakturu
            </Link>
          </>
        )}
        {dogadjaj.tip === "ponavljajuca" && (
          <Button type="button" varijanta="sekundarno" title="Nije navedeno u zadatku - vizuelno">
            Detalji
          </Button>
        )}
      </div>
    </div>
  );
}

function KarticaIzabranogDana({
  datum,
  dogadjaji,
  danas,
  mesec,
}: {
  datum: Date;
  dogadjaji: KalendarDogadjaj[];
  danas: Date;
  mesec: string;
}) {
  const danKljucVrednost = danKljuc(datum);
  return (
    <div className={styles.karticaDana}>
      <div className={styles.karticaDanaZaglavlje}>
        <div className={styles.karticaDanaNaslovBlok}>
          <span className={styles.karticaDanaNaslov}>{naslovDanaPun(datum)}</span>
          <span className={styles.karticaDanaPodnaslov}>{oznakaDana(datum, danas, dogadjaji.length)}</span>
        </div>
        <Link href={hrefZatvoriDan(mesec)} className={styles.karticaDanaDugmeX} aria-label="Zatvori">
          <IkonaX size={18} />
        </Link>
      </div>
      <hr className={styles.karticaDanaLinija} />
      {dogadjaji.length === 0 ? (
        <span className={styles.karticaDanaPrazno}>Nema događaja ovog dana.</span>
      ) : (
        dogadjaji.map((d) => (
          <RedDogadjajaDana key={d.kljuc} dogadjaj={d} mesec={mesec} danKljucVrednost={danKljucVrednost} />
        ))
      )}
    </div>
  );
}

export function KalendarDesktop({
  podaci,
  danas,
  pogled,
  listaFilter,
  listaDogadjaji,
  izabraniDan,
  detaljDrzave,
  detaljFakture,
  podsetnici,
}: {
  podaci: PodaciMeseca;
  danas: Date;
  pogled: Pogled;
  listaFilter: ListaFilter;
  listaDogadjaji: KalendarDogadjaj[];
  izabraniDan: Date | null;
  detaljDrzave: DetaljDrzave | null;
  detaljFakture: DetaljFaktureTip | null;
  podsetnici: PodsetniciStanje | null;
}) {
  const { godina, mesecIndeks } = podaci;
  const mesec = kljucMeseca(godina, mesecIndeks);
  const prethodni = susedniMesec(godina, mesecIndeks, -1);
  const sledeci = susedniMesec(godina, mesecIndeks, 1);
  const stavkeListe = filtrirajZaListaFilter(listaDogadjaji, listaFilter);
  const izabraniDanKljuc = izabraniDan ? danKljuc(izabraniDan) : null;
  const dogadjajiIzabranogDana = izabraniDan
    ? podaci.dogadjajiMeseca.filter((d) => isteDatumi(d.datum, izabraniDan))
    : [];
  const drzavaIzabranogDana = dogadjajiIzabranogDana.find((d) => d.tip === "drzava");
  const napomenaVikendPraznik = drzavaIzabranogDana ? napomenaPomerenogRoka(drzavaIzabranogDana.datum) : null;
  const hrefZatvoriDetaljAktuelni = izabraniDanKljuc
    ? hrefZatvoriDetalj(mesec, pogled, izabraniDanKljuc)
    : hrefMesec2(mesec);
  const hrefZatvoriPodsetniciAktuelni = hrefZatvoriPodsetnici(mesec, pogled, listaFilter);

  return (
    <div className={styles.desktop} data-testid="kalendar-desktop">
      <Zaglavlje hrefPodsetnici={hrefOtvoriPodsetnici(mesec, pogled, listaFilter)} />

      <div className={styles.kontrole}>
        {pogled === "lista" ? (
          <div className={styles.cipoviLista}>
            <Link href={hrefListaFilter("svi")} className={`${styles.cip} ${listaFilter === "svi" ? styles.cipAktivan : ""}`}>
              Svi
            </Link>
            <Link href={hrefListaFilter("drzava")} className={`${styles.cip} ${listaFilter === "drzava" ? styles.cipAktivan : ""}`}>
              Država
            </Link>
            <Link href={hrefListaFilter("fakture")} className={`${styles.cip} ${listaFilter === "fakture" ? styles.cipAktivan : ""}`}>
              Fakture
            </Link>
            <Link href={hrefListaFilter("kasne")} className={`${styles.cip} ${listaFilter === "kasne" ? styles.cipAktivan : ""}`}>
              Kasne
            </Link>
          </div>
        ) : (
          <div className={styles.navigacijaMeseca}>
            <Link href={hrefMesec(prethodni.godina, prethodni.mesecIndeks, pogled)} className={styles.krugDugme} aria-label="Prethodni mesec">
              <IkonaStrelicaDesno size={16} className={styles.strelicaLeva} />
            </Link>
            <span className={styles.nazivMeseca}>{nazivIGodinaMeseca(godina, mesecIndeks)}</span>
            <Link href={hrefMesec(sledeci.godina, sledeci.mesecIndeks, pogled)} className={styles.krugDugme} aria-label="Sledeći mesec">
              <IkonaStrelicaDesno size={16} />
            </Link>
            <Link href={hrefMesec(danas.getFullYear(), danas.getMonth(), pogled)} className={styles.dugmeDanas}>
              Danas
            </Link>
          </div>
        )}
        <Segment mesec={mesec} pogled={pogled} />
      </div>

      {pogled === "lista" ? (
        <ListaKartica stavke={stavkeListe} danas={danas} />
      ) : (
        <>
          <div className={styles.mesecRaspored}>
            <Mreza
              godina={godina}
              mesecIndeks={mesecIndeks}
              danas={danas}
              dogadjaji={podaci.dogadjajiMeseca}
              mesec={mesec}
              izabraniDanKljuc={izabraniDanKljuc}
            />
            <div className={styles.bocnaKolona}>
              {izabraniDan ? (
                <KarticaIzabranogDana datum={izabraniDan} dogadjaji={dogadjajiIzabranogDana} danas={danas} mesec={mesec} />
              ) : podaci.dogadjajiMeseca.length === 0 ? (
                <KarticaPrazno />
              ) : (
                <>
                  <KarticaKasneFakture trenutnoKasneFakture={podaci.trenutnoKasneFakture} mesec={mesec} prefiksId="desktop" />
                  <KarticaSledeciRokovi dogadjaji={podaci.dogadjajiMeseca} danas={danas} />
                </>
              )}
            </div>
          </div>
          {napomenaVikendPraznik && <NapomenaIskra tekst={napomenaVikendPraznik} />}
          <Legenda />
        </>
      )}
      {detaljDrzave && (
        <PanelDetalja
          naslov="Porez i doprinosi"
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`desktop-otvori-drzava-${izabraniDanKljuc}`}
          vrsta="drawer"
        >
          <DetaljPoreza detalj={detaljDrzave} vrsta="drawer" zatvoriHref={hrefZatvoriDetaljAktuelni} mesec={mesec} />
        </PanelDetalja>
      )}
      {detaljFakture && (
        <PanelDetalja
          naslov={detaljFakture.tip === "kasni" ? "Kasna faktura" : "Faktura"}
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`desktop-otvori-faktura-${detaljFakture.invoiceId}`}
          vrsta="drawer"
        >
          <DetaljFakture detalj={detaljFakture} vrsta="drawer" zatvoriHref={hrefZatvoriDetaljAktuelni} />
        </PanelDetalja>
      )}
      {podsetnici && (
        <PanelDetalja
          naslov="Podsetnici"
          zatvoriHref={hrefZatvoriPodsetniciAktuelni}
          trigerId="desktop-otvori-podsetnici"
          vrsta="drawer"
        >
          <PanelPodsetnici
            vrsta="drawer"
            zatvoriHref={hrefZatvoriPodsetniciAktuelni}
            pocetnoStanje={podsetnici}
          />
        </PanelDetalja>
      )}
    </div>
  );
}
