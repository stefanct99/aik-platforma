// Kalendar - telefon raspored (PhKl1/PhKl3/PhKl9, ispravka 10f-1) - POTPUNO drugačiji raspored od
// desktopa (zadatak eksplicitno traži drugačiju strukturu, ne samo reflow): mreža bez teksta događaja
// (samo brojevi i do 3 tačke), Lista bez čipova/dugmadi sa svaka grupa kao zasebna kartica. Header BEZ
// dugmadi "Podsetnici"/"Dodaj događaj" (zadatak ih ne pominje za telefon - videti izveštaj).
import Link from "next/link";
import { IkonaStrelicaDesno } from "@/components/ui/icons";
import { formatNovacKompaktno } from "@/lib/money";
import {
  DANI_SR_KRATKO,
  SVI_TIPOVI,
  isteDatumi,
  nazivIGodinaMeseca,
  nedeljeMeseca,
  razvrstajZaListu,
  tipoviUDanu,
  type KalendarDogadjaj,
} from "@/lib/kalendar";
import type { PodaciMeseca } from "@/lib/kalendar-db";
import type { Pogled } from "./KalendarEkran";
import { NAZIV_TIPA, IKONA_TIPA } from "./tipDogadjaja";
import { KarticaKasneFakture } from "./KarticaKasneFakture";
import { KarticaSledeciRokovi } from "./KarticaSledeciRokovi";
import { KarticaPrazno } from "./KarticaPrazno";
import tipStyles from "./TipoviBoja.module.css";
import styles from "./KalendarTelefon.module.css";

function kljucMeseca(godina: number, mesecIndeks: number): string {
  return `${godina}-${String(mesecIndeks + 1).padStart(2, "0")}`;
}
function susedniMesec(godina: number, mesecIndeks: number, delta: number): { godina: number; mesecIndeks: number } {
  const d = new Date(godina, mesecIndeks + delta, 1);
  return { godina: d.getFullYear(), mesecIndeks: d.getMonth() };
}
function hrefMesec(godina: number, mesecIndeks: number): string {
  return `/kalendar?mesec=${kljucMeseca(godina, mesecIndeks)}&pogled=mesec`;
}
function hrefPogled(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}`;
}
function kapitalizuj<T extends string>(s: T): Capitalize<T> {
  return (s.charAt(0).toUpperCase() + s.slice(1)) as Capitalize<T>;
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

function Mreza({ godina, mesecIndeks, danas, dogadjaji }: { godina: number; mesecIndeks: number; danas: Date; dogadjaji: KalendarDogadjaj[] }) {
  const nedelje = nedeljeMeseca(godina, mesecIndeks);
  return (
    <div className={styles.mreza}>
      <div className={styles.zaglavljeDana}>
        {DANI_SR_KRATKO.map((d) => (
          <span key={d} className={styles.nazivDana}>
            {d.slice(0, 2)}
          </span>
        ))}
      </div>
      {nedelje.map((nedelja, i) => (
        <div key={i} className={styles.red}>
          {nedelja.map(({ datum, uMesecu }) => {
            const danasnji = isteDatumi(datum, danas);
            const tipovi = tipoviUDanu(dogadjaji, datum);
            return (
              <div key={`${datum.getFullYear()}-${datum.getMonth()}-${datum.getDate()}`} className={styles.celija}>
                <span className={`${styles.brojDana} ${danasnji ? styles.brojDanasKrug : ""} ${!uMesecu ? styles.brojVanMeseca : ""}`}>
                  {datum.getDate()}
                </span>
                <div className={styles.tackeDana}>
                  {tipovi.map((tip) => (
                    <span key={tip} className={`${styles.tacka} ${tipStyles[`dot${kapitalizuj(tip)}`]}`} />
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

function ListaKartice({ stavke, danas }: { stavke: KalendarDogadjaj[]; danas: Date }) {
  const grupe = razvrstajZaListu(stavke, danas);
  if (grupe.length === 0) {
    return <p className={styles.listaPrazno}>Nema događaja za ovaj filter.</p>;
  }
  return (
    <div className={styles.listaKartice}>
      {grupe.map((grupa) => (
        <div key={grupa.naslov} className={styles.listaKartica}>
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
                  <span className={styles.listaRedNaslov}>{d.mobilniNaslov}</span>
                  <span className={styles.listaRedPodnaslov}>{d.mobilniPodnaslov}</span>
                </span>
                <span className={styles.listaIznos}>{d.iznosPara == null ? "—" : formatNovacKompaktno(d.iznosPara, d.valuta)}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function KalendarTelefon({
  podaci,
  danas,
  pogled,
  listaDogadjaji,
}: {
  podaci: PodaciMeseca;
  danas: Date;
  pogled: Pogled;
  listaDogadjaji: KalendarDogadjaj[];
}) {
  const { godina, mesecIndeks } = podaci;
  const mesec = kljucMeseca(godina, mesecIndeks);
  const prethodni = susedniMesec(godina, mesecIndeks, -1);
  const sledeci = susedniMesec(godina, mesecIndeks, 1);

  return (
    <div className={styles.telefon} data-testid="kalendar-telefon">
      <div className={styles.zaglavlje}>
        <h1 className={styles.naslov}>Kalendar</h1>
        <p className={styles.opis}>Rokovi za državu, fakture i ponavljajuće fakture na jednom mestu.</p>
      </div>

      <Segment mesec={mesec} pogled={pogled} />

      {pogled === "lista" ? (
        <ListaKartice stavke={listaDogadjaji} danas={danas} />
      ) : (
        <>
          <div className={styles.navigacijaMeseca}>
            <Link href={hrefMesec(prethodni.godina, prethodni.mesecIndeks)} className={styles.krugDugme} aria-label="Prethodni mesec">
              <IkonaStrelicaDesno size={18} className={styles.strelicaLeva} />
            </Link>
            <span className={styles.nazivMeseca}>{nazivIGodinaMeseca(godina, mesecIndeks)}</span>
            <Link href={hrefMesec(sledeci.godina, sledeci.mesecIndeks)} className={styles.krugDugme} aria-label="Sledeći mesec">
              <IkonaStrelicaDesno size={18} />
            </Link>
          </div>

          <Mreza godina={godina} mesecIndeks={mesecIndeks} danas={danas} dogadjaji={podaci.dogadjajiMeseca} />
          <Legenda />

          {podaci.dogadjajiMeseca.length === 0 ? (
            <KarticaPrazno />
          ) : (
            <>
              <KarticaKasneFakture trenutnoKasneFakture={podaci.trenutnoKasneFakture} />
              <KarticaSledeciRokovi dogadjaji={podaci.dogadjajiMeseca} danas={danas} />
            </>
          )}
        </>
      )}
    </div>
  );
}
