// Kartica "kasna faktura" (Kl1/PhKl1, ispravka 10f-1) - deljena između desktop i telefon prikaza
// (zadatak: "iste kao desktop, pune širine"). Dugmad su VIZUELNA (bez akcije - 10f-2).
import { IkonaUpozorenje } from "@/components/ui/icons";
import { formatNovacKompaktno } from "@/lib/money";
import { tekstBrojFakturaKasni, type KalendarDogadjaj } from "@/lib/kalendar";
import styles from "./KarticaKasneFakture.module.css";

export function KarticaKasneFakture({
  trenutnoKasneFakture,
}: {
  trenutnoKasneFakture: KalendarDogadjaj[];
}) {
  if (trenutnoKasneFakture.length === 0) return null;
  const najkasnija = trenutnoKasneFakture[0];

  return (
    <div className={styles.kartica}>
      <div className={styles.zaglavlje}>
        <IkonaUpozorenje size={18} className={styles.ikona} />
        <span className={styles.naslov}>{tekstBrojFakturaKasni(trenutnoKasneFakture.length)}</span>
      </div>
      <div className={styles.red}>
        <span className={styles.klijent}>{najkasnija.naslov}</span>
        <span className={styles.iznos}>{formatNovacKompaktno(najkasnija.iznosPara ?? 0, najkasnija.valuta)}</span>
      </div>
      <span className={styles.detalj}>
        {najkasnija.brojFakture}, {najkasnija.tipLabela.replace(/^Dospelo \d{2}\.\d{2}\., /, "")}
      </span>
      <div className={styles.dugmad}>
        <button type="button" className={styles.dugmePrimarno} title="Dolazi u koraku 10f-2">
          Pošalji podsetnik
        </button>
        <button type="button" className={styles.dugmeSporedno} title="Dolazi u koraku 10f-2">
          Otvori
        </button>
      </div>
    </div>
  );
}
