// Raspored kartica Početne (Korak Početna v2, frejmovi Po1/Po2/Pn1/Pn2) - dva moguća prikaza:
// - "Počni ovde" (frejm Pn1): PocniOvdeKartica + (stara, nepromenjena) LimitKartica + Poslednje uplate -
//   NEMA "Prilagodi početnu" (frejm potvrđuje, nema dugmeta u ovom stanju) - raspored se ovde ne primenjuje.
// - Redovno stanje (frejm Po1/Po2): 8 sekcija iz src/lib/pocetna-raspored.ts, REDOSLED i VIDLJIVOST po
//   korisnikovom "raspored" nizu. Sekcije se uparuju dve-po-dve (isti .red/.kolonaLeva/.kolonaDesna obrazac
//   kao pre, iste visine), OSIM 4 kartice trake koje se UVEK prikazuju zajedno kao jedan red kad god je bar
//   jedna od njih vidljiva (frejm ih uvek grupiše) - njihova pozicija u redosledu je pozicija PRVE vidljive
//   traka-* sekcije. Same kartice trake su pojedinačno uključive/isključive i poredive MEĐU SOBOM
//   (sekcijeTrakeZaPrikaz) - TrakaSaBrojevima prikazuje tačno taj redosled/podskup, bez praznog prostora.
import type { KorakPocniOvde } from "@/lib/pocetna-pocni-ovde";
import type { StavkaCekaTebe } from "@/lib/pocetna-ceka-tebe";
import type { UplataZaPrikaz } from "@/lib/pocetna-uplate";
import { jeTrakaSekcija, type SekcijaRasporeda, type IdSekcijePocetne } from "@/lib/pocetna-raspored";
import type { NaplacenoTraka, NeplaceneFaktureTraka, DevizniPriliviTraka, RokZaPorezTraka } from "@/lib/pocetna-traka";
import type { PrihodGodisnje, TackaGrafikonaPrihoda } from "@/lib/pocetna-prihod-godisnje";
import type { StavkaPrihodaPoKlijentu } from "@/lib/pocetna-prihod-po-klijentu";
import { PocniOvdeKartica } from "./PocniOvdeKartica";
import { LimitKartica } from "./LimitKartica";
import { LimitUpozorenjeBaner } from "./LimitUpozorenjeBaner";
import { CekaTebeKartica } from "./CekaTebeKartica";
import { PoslednjeUplateKartica } from "./PoslednjeUplateKartica";
import { PrihodLimitKartica } from "./PrihodLimitKartica";
import { TrakaSaBrojevima } from "./TrakaSaBrojevima";
import { PrihodPoKlijentuKartica } from "./PrihodPoKlijentuKartica";
import styles from "./Sadrzaj.module.css";

export type LimitPodaci = { ukupno: number; procenat: number; preostalo: number; projekcija: string | null };

export type PodaciSadrzaja = {
  prikaziPocniOvde: boolean;
  koraci: KorakPocniOvde[];
  limit: LimitPodaci;
  cekaTebe: StavkaCekaTebe[];
  uplate: UplataZaPrikaz[];
  danas: Date;
  raspored: SekcijaRasporeda[];
  traka: {
    naplaceno: NaplacenoTraka;
    neplaceneFakture: NeplaceneFaktureTraka;
    devizniPrilivi: DevizniPriliviTraka;
    rokZaPorez: RokZaPorezTraka;
  };
  prihodGodisnje: PrihodGodisnje;
  grafikonGodina: TackaGrafikonaPrihoda[];
  grafikonSestMeseci: TackaGrafikonaPrihoda[];
  prihodPoKlijentu: StavkaPrihodaPoKlijentu[];
};

type Red = { tip: "traka"; redosled: IdSekcijePocetne[] } | { tip: "par"; a: IdSekcijePocetne; b: IdSekcijePocetne | null };

function sastaviRedove(vidljivi: IdSekcijePocetne[]): Red[] {
  const prviTrakaIndeks = vidljivi.findIndex(jeTrakaSekcija);
  const pre = prviTrakaIndeks === -1 ? vidljivi : vidljivi.slice(0, prviTrakaIndeks);
  const posle = prviTrakaIndeks === -1 ? [] : vidljivi.slice(prviTrakaIndeks).filter((id) => !jeTrakaSekcija(id));
  const redosledTrake = vidljivi.filter(jeTrakaSekcija);

  function upari(lista: IdSekcijePocetne[]): Red[] {
    const redovi: Red[] = [];
    for (let i = 0; i < lista.length; i += 2) {
      redovi.push({ tip: "par", a: lista[i], b: lista[i + 1] ?? null });
    }
    return redovi;
  }

  return [
    ...upari(pre),
    ...(redosledTrake.length > 0 ? [{ tip: "traka" as const, redosled: redosledTrake }] : []),
    ...upari(posle),
  ];
}

export function Sadrzaj(podaci: PodaciSadrzaja) {
  const {
    prikaziPocniOvde,
    koraci,
    limit,
    cekaTebe,
    uplate,
    danas,
    raspored,
    traka,
    prihodGodisnje,
    grafikonGodina,
    grafikonSestMeseci,
    prihodPoKlijentu,
  } = podaci;

  if (prikaziPocniOvde) {
    return (
      <div className={styles.sadrzaj}>
        <div className={styles.red} data-testid="pocetna-red">
          <div className={`${styles.kolonaLeva} ${styles.stavka} ${styles.stavkaPocniOvde}`} data-testid="pocetna-kolona">
            <PocniOvdeKartica koraci={koraci} />
          </div>
          <div className={styles.kolonaDesna} data-testid="pocetna-kolona">
            <div className={`${styles.stavka} ${styles.stavkaLimit}`}>
              <LimitKartica {...limit} />
            </div>
            <div className={`${styles.stavka} ${styles.stavkaPoslednjeUplate}`}>
              <PoslednjeUplateKartica uplate={uplate} danas={danas} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const vidljivi = raspored.filter((s) => s.prikazano).map((s) => s.id);
  const redovi = sastaviRedove(vidljivi);

  function sekcija(id: IdSekcijePocetne) {
    switch (id) {
      case "prihod-limit":
        return (
          <PrihodLimitKartica
            limit={limit}
            prihodGodisnje={prihodGodisnje}
            grafikonGodina={grafikonGodina}
            grafikonSestMeseci={grafikonSestMeseci}
          />
        );
      case "ceka-tebe":
        return <CekaTebeKartica stavke={cekaTebe} />;
      case "poslednje-uplate":
        return <PoslednjeUplateKartica uplate={uplate} danas={danas} />;
      case "prihod-po-klijentu":
        return <PrihodPoKlijentuKartica stavke={prihodPoKlijentu} godina={prihodGodisnje.godina} />;
      default:
        return null;
    }
  }

  return (
    <div className={styles.sadrzaj}>
      <LimitUpozorenjeBaner procenat={limit.procenat} preostalo={limit.preostalo} />
      {redovi.map((red) => {
        if (red.tip === "traka") {
          return (
            <TrakaSaBrojevima
              key="traka"
              redosled={red.redosled}
              naplaceno={traka.naplaceno}
              neplaceneFakture={traka.neplaceneFakture}
              devizniPrilivi={traka.devizniPrilivi}
              rokZaPorez={traka.rokZaPorez}
            />
          );
        }
        if (!red.b) {
          return (
            <div key={red.a} className={styles.stavkaPuna}>
              {sekcija(red.a)}
            </div>
          );
        }
        return (
          <div key={`${red.a}-${red.b}`} className={styles.red} data-testid="pocetna-red">
            <div className={`${styles.kolonaLeva} ${styles.stavka}`} data-testid="pocetna-kolona">
              {sekcija(red.a)}
            </div>
            <div className={`${styles.kolonaDesna} ${styles.stavka}`} data-testid="pocetna-kolona">
              {sekcija(red.b)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
