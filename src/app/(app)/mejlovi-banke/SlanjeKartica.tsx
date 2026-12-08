import Link from "next/link";
import { recenicaSlanja } from "@/lib/bank-emails";
import kartice from "./DetaljKartice.module.css";
import styles from "./SlanjeKartica.module.css";

// "Promeni za ovog klijenta" (Korak 6d, zadatak tačka 3: "Ukloni oznaku 'Uskoro'") - sada stvaran link na
// red tog klijenta u Podešavanjima slanja (scroll+isticanje, videti IzuzeciPoKlijentuKartica.tsx). clientId
// je opcion (ne postoji za "ceka" prikaz pre nego što je klijent uopšte poznat svuda) - link se tad ne
// prikazuje (ništa pametnije da se otvori).
export function SlanjeKartica({
  cekaOdobrenje,
  platilac,
  clientId,
}: {
  cekaOdobrenje: boolean;
  platilac: string;
  clientId?: string | null;
}) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Slanje</span>
      <span className={styles.tekst}>{recenicaSlanja(cekaOdobrenje, platilac)}</span>
      {clientId && (
        <Link href={`/mejlovi-banke/podesavanja#klijent-${clientId}`} className={kartice.link}>
          Promeni za ovog klijenta
        </Link>
      )}
    </div>
  );
}
