import { IkonaUpozorenje } from "@/components/ui/icons";
import styles from "./PrilivUpozorenjeBaner.module.css";

// Crveno upozorenje (Mb6 "Ne mogu da povežem ovaj priliv", Mb7 "Ovo nije standardan obrazac", i nepoznat
// tip priliva) - jedna komponenta za sva tri slučaja, samo naslov/detalj se razlikuju (Korak "Mejlovi
// banke 5").
export function PrilivUpozorenjeBaner({ naslov, detalj }: { naslov: string; detalj: string }) {
  return (
    <div className={styles.baner}>
      <span className={styles.ikona}>
        <IkonaUpozorenje size={20} />
      </span>
      <div className={styles.tekst}>
        <span className={styles.naslov}>{naslov}</span>
        <span className={styles.detalj}>{detalj}</span>
      </div>
    </div>
  );
}
