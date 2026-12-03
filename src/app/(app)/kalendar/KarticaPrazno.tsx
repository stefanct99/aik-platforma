// Prazan mesec (Kl9/PhKl9, ispravka 10f-1) - deljena kartica, desktop i telefon. Dugme "Dodaj događaj" je
// VIZUELNO (bez akcije - 10f-6).
import { IkonaKalendar, IkonaPlus } from "@/components/ui/icons";
import styles from "./KarticaPrazno.module.css";

export function KarticaPrazno() {
  return (
    <div className={styles.kartica}>
      <span className={styles.krug}>
        <IkonaKalendar size={24} />
      </span>
      <span className={styles.naslov}>Nema rokova u ovom mesecu</span>
      <p className={styles.tekst}>
        Rokovi se pojave čim izdaš fakturu ili povežeš uplatu. Možeš i sam da dodaš događaj.
      </p>
      <button type="button" className={styles.dugme} title="Dolazi u koraku 10f-6">
        <IkonaPlus size={18} />
        Dodaj događaj
      </button>
    </div>
  );
}
