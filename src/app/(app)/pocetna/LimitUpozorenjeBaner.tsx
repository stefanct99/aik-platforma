// Upozorenje limita na Početnoj (spec 7.2 tačka 6, frejm Poc2 za 90%) - TRI praga (80/90/100%) iz
// src/lib/pausalni-limit.ts pragLimitBanera, ALI sopstven tekst/izgled za ovu stranicu, ne
// src/app/(app)/knjiga-prihoda/LimitBaner.tsx: taj baner (Kp7) je jednostavan red sa linkom i
// crvenkastom "opasnost" bojom za 90/100% koja NEMA frejm na toj stranici; OVDE frejm Poc2 pokazuje 90%
// u ISTOJ ćilibar/amber boji kao 80% (ne crvena), sa ikonicom i dva dugmeta umesto jednog linka - zato
// poseban baner, ne deljena komponenta (neslaganje prijavljeno u izveštaju). 100% nema frejm ni u jednom
// od dostupnih frejmova za ovaj korak - tekst je uzet iz src/lib/pausalni-limit.ts sadrzajLimitBanera
// (ista funkcija koja već pokriva taj prag za Knjigu prihoda), jer referenca/prototip/js/pocetna.js za taj
// prag pominje da "poslovne knjige nisu u obimu ovog prototipa" - tekst koji ne odgovara pravoj aplikaciji
// i zato nije prepisan.
import Link from "next/link";
import { IkonaUpozorenje } from "@/components/ui/icons";
import { pragLimitBanera, sadrzajLimitBanera, LIMIT_PAUSALACA } from "@/lib/pausalni-limit";
import { formatNovacBezDecimala, formatProcenatCeo } from "@/lib/money";
import styles from "./LimitUpozorenjeBaner.module.css";

export function LimitUpozorenjeBaner({ procenat, preostalo }: { procenat: number; preostalo: number }) {
  const prag = pragLimitBanera(procenat);
  if (prag === null) return null;

  if (prag === 80) {
    // Sopstvena poruka (ne sadrzajLimitBanera) - frejm za Početnu (Dash4_ima/Poc1/Poc2) NIKAD ne prikazuje
    // decimale, za razliku od sadrzajLimitBanera's formatNovacPuno koji ostaje nepromenjen za Knjigu
    // prihoda (Kp7, taj frejm decimale ima).
    const limitKompaktno = formatNovacBezDecimala(LIMIT_PAUSALACA, "RSD");
    return (
      <div className={`${styles.baner} ${styles.amber}`} data-testid="limit-upozorenje-baner">
        <span className={styles.ikonica}>
          <IkonaUpozorenje size={20} />
        </span>
        <div className={styles.tekst}>
          <span className={styles.naslov}>Približavaš se limitu za paušalce</span>
          <span className={styles.poruka}>
            Do {limitKompaktno} ti je ostalo {formatNovacBezDecimala(preostalo, "RSD")}. Kad ga pređeš, gubiš
            pravo na paušalno oporezivanje, pa te upozoravam unapred.
          </span>
          <Link href="/porez" className={styles.link}>
            Vidi na stranici Porez i rokovi
          </Link>
        </div>
      </div>
    );
  }

  if (prag === 90) {
    return (
      <div className={`${styles.baner} ${styles.amber}`} data-testid="limit-upozorenje-baner">
        <span className={styles.ikonica}>
          <IkonaUpozorenje size={20} />
        </span>
        <div className={styles.tekst}>
          <span className={styles.naslov}>Dostigao si {formatProcenatCeo(procenat)}% godišnjeg limita</span>
          <span className={styles.poruka}>
            Kad ga pređeš, menja se način oporezivanja. Proveri šta to znači pre nove velike fakture.
          </span>
          <div className={styles.dugmad}>
            <Link href="/ai" className={styles.dugmeSekundarno}>
              Pitaj AI šta to znači
            </Link>
            <Link href="/knjiga-prihoda" className={styles.dugmePrimarno}>
              Prihod po mesecima
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sadrzaj = sadrzajLimitBanera(procenat, preostalo);
  return (
    <div className={`${styles.baner} ${styles.amber}`} data-testid="limit-upozorenje-baner">
      <span className={styles.ikonica}>
        <IkonaUpozorenje size={20} />
      </span>
      <div className={styles.tekst}>
        <span className={styles.naslov}>{sadrzaj?.naslov}</span>
        <span className={styles.poruka}>{sadrzaj?.poruka}</span>
        <div className={styles.dugmad}>
          <Link href="/ai" className={styles.dugmePrimarno}>
            Pitaj AI knjigovođu
          </Link>
        </div>
      </div>
    </div>
  );
}
