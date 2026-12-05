import { recenicaSlanja } from "@/lib/bank-emails";
import { LinkUskoro } from "./LinkUskoro";
import kartice from "./DetaljKartice.module.css";
import styles from "./SlanjeKartica.module.css";

export function SlanjeKartica({ cekaOdobrenje, platilac }: { cekaOdobrenje: boolean; platilac: string }) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Slanje</span>
      <span className={styles.tekst}>{recenicaSlanja(cekaOdobrenje, platilac)}</span>
      <LinkUskoro>Promeni za ovog klijenta</LinkUskoro>
    </div>
  );
}
