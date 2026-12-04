// Zelena napomena sa iskrom (ispravka 10f-2, Kl2/Kl5 i telefon ekvivalenti) - deljena između napomene o
// pomerenom roku (Kl2) i napomene o pripremljenom podsetniku (Kl5), isti vizuelni recept oba puta.
import { IkonaSparkle } from "@/components/ui/icons";
import styles from "./NapomenaIskra.module.css";

export function NapomenaIskra({ tekst }: { tekst: string }) {
  return (
    <div className={styles.napomena}>
      <IkonaSparkle size={18} className={styles.ikona} />
      <span className={styles.tekst}>{tekst}</span>
    </div>
  );
}
