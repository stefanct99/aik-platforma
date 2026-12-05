// Prazan mesec (Kl9/PhKl9, ispravka 10f-1) - deljena kartica, desktop i telefon. Dugme "Dodaj događaj"
// (Korak 10f-6) je sad PRAVI <Link> na panel - "prefiksId" (desktop/telefon) je isti obrazac kao
// KarticaKasneFakture (id-ovi se ne smeju poklapati između dva potpuno odvojena stabla u DOM-u).
import Link from "next/link";
import { IkonaKalendar, IkonaPlus } from "@/components/ui/icons";
import styles from "./KarticaPrazno.module.css";

export function KarticaPrazno({ hrefDodaj, prefiksId }: { hrefDodaj: string; prefiksId: "desktop" | "telefon" }) {
  return (
    <div className={styles.kartica}>
      <span className={styles.krug}>
        <IkonaKalendar size={24} />
      </span>
      <span className={styles.naslov}>Nema rokova u ovom mesecu</span>
      <p className={styles.tekst}>
        Rokovi se pojave čim izdaš fakturu ili povežeš uplatu. Možeš i sam da dodaš događaj.
      </p>
      <Link id={`${prefiksId}-otvori-novi-dogadjaj-prazno`} href={hrefDodaj} className={styles.dugme}>
        <IkonaPlus size={18} />
        Dodaj događaj
      </Link>
    </div>
  );
}
