// Kartica "Sledeći rokovi" (Kal1/Kal2/PhKal1/PhKal2, zadatak "uskladi Kalendar sa okvirima" tačka 2) -
// deljena između desktop i telefon prikaza. Red: ikona u sivom čipu + naslov + podnaslov + značka statusa
// (Uskoro/Izdata/Plaćeno, videti statusRokaZaPrikaz u lib/kalendar.ts) - BEZ kolone iznosa (okvir je nema
// u ovoj kartici, za razliku od ranije verzije). Ikone su LOKALNA mapa (ne deljeni IKONA_TIPA iz
// tipDogadjaja.ts) - okvir koristi kalendar-ikonu za "drzava" i fajl-ikonu za fakture, različito od
// deljene mape koja se i dalje koristi za Listu/Legendu/dan (van obima ovog zadatka, nije menjano).
import {
  kratakDatum,
  statusRokaZaPrikaz,
  type DogadjajTip,
  type KalendarDogadjaj,
  type StatusRokaPrikaz,
} from "@/lib/kalendar";
import { IkonaFajl, IkonaKalendar, IkonaSparkle, type IkonicaProps } from "@/components/ui/icons";
import styles from "./KarticaSledeciRokovi.module.css";

const IKONA_LOKALNA: Record<DogadjajTip, (props: IkonicaProps) => React.ReactElement> = {
  drzava: IkonaKalendar,
  dospeva: IkonaFajl,
  kasni: IkonaFajl,
  ponavljajuca: IkonaSparkle,
  moj: IkonaFajl,
};

const NAZIV_ZNACKE: Record<StatusRokaPrikaz, string> = {
  uskoro: "Uskoro",
  izdata: "Izdata",
  placeno: "Plaćeno",
};

const KLASA_ZNACKE: Record<StatusRokaPrikaz, string> = {
  uskoro: styles.znackaUskoro,
  izdata: styles.znackaIzdata,
  placeno: styles.znackaPlaceno,
};

function naslovStavke(d: KalendarDogadjaj): string {
  if (d.tip === "drzava") return "Porez i doprinosi";
  if (d.brojFakture) return `Faktura ${d.brojFakture}`;
  return d.naslov;
}

function podnaslovStavke(d: KalendarDogadjaj): string {
  if (d.tip === "drzava") return kratakDatum(d.datum);
  return `${d.naslov} · ${kratakDatum(d.datum)}`;
}

export function KarticaSledeciRokovi({ dogadjaji, danas }: { dogadjaji: KalendarDogadjaj[]; danas: Date }) {
  return (
    <div className={styles.kartica}>
      <span className={styles.naslov}>Sledeći rokovi</span>
      {dogadjaji.length === 0 ? (
        <span className={styles.prazno}>Nema predstojećih rokova.</span>
      ) : (
        <ul className={styles.lista}>
          {dogadjaji.map((d) => {
            const Ikona = IKONA_LOKALNA[d.tip];
            const status = statusRokaZaPrikaz(d, danas);
            return (
              <li key={d.kljuc} className={styles.red}>
                <span className={styles.ikonaKrug}>
                  <Ikona size={20} className={styles.ikona} />
                </span>
                <span className={styles.tekst}>
                  <span className={styles.rokNaslov}>{naslovStavke(d)}</span>
                  <span className={styles.rokDatum}>{podnaslovStavke(d)}</span>
                </span>
                {status && <span className={`${styles.znacka} ${KLASA_ZNACKE[status]}`}>{NAZIV_ZNACKE[status]}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
