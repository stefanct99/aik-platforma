import { IkonaKvacica } from "@/components/ui/icons";
import kartice from "./DetaljKartice.module.css";
import styles from "./StaSamUradioKartica.module.css";

export function StaSamUradioKartica({ stavke }: { stavke: string[] }) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Šta sam uradio</span>
      <div className={styles.lista}>
        {stavke.map((tekst, i) => (
          <div key={i} className={styles.stavka}>
            <span className={styles.krug}>
              <IkonaKvacica size={14} />
            </span>
            <span className={styles.tekst}>{tekst}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
