// Kalendar - desktop raspored (Kl1/Kl3/Kl9, ispravka 10f-1). Vrednosti izmerene iz frejma (korisnik ih je
// dao direktno u zadatku) - videti izveštaj za tačke koje NISU bile navedene (frejmovi Kl1/Kl3/Kl9 sami
// nisu dostupni u ovom repozitorijumu) i odluke koje su morale biti donete same.
import Link from "next/link";
import { IkonaPlus, IkonaStrelicaDesno, IkonaZvonce } from "@/components/ui/icons";
import { formatNovacKompaktno } from "@/lib/money";
import {
  DANI_SR_KRATKO,
  SVI_TIPOVI,
  filtrirajZaListaFilter,
  isteDatumi,
  nazivIGodinaMeseca,
  nedeljeMeseca,
  razvrstajZaListu,
  type KalendarDogadjaj,
} from "@/lib/kalendar";
import type { PodaciMeseca } from "@/lib/kalendar-db";
import type { Pogled, ListaFilter } from "./KalendarEkran";
import { NAZIV_TIPA, IKONA_TIPA } from "./tipDogadjaja";
import { KarticaKasneFakture } from "./KarticaKasneFakture";
import { KarticaSledeciRokovi } from "./KarticaSledeciRokovi";
import { KarticaPrazno } from "./KarticaPrazno";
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
function kapitalizuj<T extends string>(s: T): Capitalize<T> {
  return (s.charAt(0).toUpperCase() + s.slice(1)) as Capitalize<T>;
}

function Zaglavlje() {
  return (
    <div className={styles.zaglavljeRed}>
      <div className={styles.naslovBlok}>
        <h1 className={styles.naslov}>Kalendar</h1>
        <p className={styles.opis}>Rokovi za državu, fakture i ponavljajuće fakture na jednom mestu.</p>
      </div>
      <div className={styles.zaglavljeDugmad}>
        <button type="button" className={styles.dugmeSporedno} title="Dolazi u koraku 10f-4">
          <IkonaZvonce size={18} />
          Podsetnici
        </button>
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
}: {
  godina: number;
  mesecIndeks: number;
  danas: Date;
  dogadjaji: KalendarDogadjaj[];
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
            return (
              <div key={kljuc} className={`${styles.celija} ${!uMesecu ? styles.celijaVanMeseca : ""}`}>
                <span className={`${styles.brojDana} ${danasnji ? styles.brojDanasPilula : ""} ${!uMesecu ? styles.brojVanMeseca : ""}`}>
                  {datum.getDate()}
                </span>
                <div className={styles.dogadjajiCelije}>
                  {dogadjajiDana.map((dog) => (
                    <Dogadjaj key={dog.kljuc} dogadjaj={dog} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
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
            const dugmeTekst = d.tip === "kasni" ? "Pošalji podsetnik" : d.tip === "drzava" ? "Označi kao plaćeno" : "Detalji";
            return (
              <div key={d.kljuc} className={styles.listaRed}>
                <span className={`${styles.listaIkonaKrug} ${tipStyles[`bg${kapitalizuj(d.tip)}`]}`}>
                  <Ikona size={18} className={tipStyles[`text${kapitalizuj(d.tip)}`]} />
                </span>
                <span className={styles.listaTekst}>
                  <span className={styles.listaRedNaslov}>{d.brojFakture ? `${d.brojFakture}, ${d.naslov}` : d.naslov}</span>
                  <span className={styles.listaRedPodnaslov}>{d.tipLabela}</span>
                </span>
                <span className={styles.listaIznos}>{d.iznosPara == null ? "—" : formatNovacKompaktno(d.iznosPara, d.valuta)}</span>
                <button
                  type="button"
                  className={d.tip === "drzava" ? styles.dugmePrimarnoMalo : styles.dugmeSporednoMalo}
                  title="Dolazi u koraku 10f-2/10f-3"
                >
                  {dugmeTekst}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function KalendarDesktop({
  podaci,
  danas,
  pogled,
  listaFilter,
  listaDogadjaji,
}: {
  podaci: PodaciMeseca;
  danas: Date;
  pogled: Pogled;
  listaFilter: ListaFilter;
  listaDogadjaji: KalendarDogadjaj[];
}) {
  const { godina, mesecIndeks } = podaci;
  const mesec = kljucMeseca(godina, mesecIndeks);
  const prethodni = susedniMesec(godina, mesecIndeks, -1);
  const sledeci = susedniMesec(godina, mesecIndeks, 1);
  const stavkeListe = filtrirajZaListaFilter(listaDogadjaji, listaFilter);

  return (
    <div className={styles.desktop} data-testid="kalendar-desktop">
      <Zaglavlje />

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
            <Mreza godina={godina} mesecIndeks={mesecIndeks} danas={danas} dogadjaji={podaci.dogadjajiMeseca} />
            <div className={styles.bocnaKolona}>
              {podaci.dogadjajiMeseca.length === 0 ? (
                <KarticaPrazno />
              ) : (
                <>
                  <KarticaKasneFakture trenutnoKasneFakture={podaci.trenutnoKasneFakture} />
                  <KarticaSledeciRokovi dogadjaji={podaci.dogadjajiMeseca} danas={danas} />
                </>
              )}
            </div>
          </div>
          <Legenda />
        </>
      )}
    </div>
  );
}
