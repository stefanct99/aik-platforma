// "Izuzeci po klijentu" (Mb8/PhMb8, Korak 6a) - prikazuje EFEKTIVNO stanje (zadatak - odluka vlasnika),
// koristi POSTOJEĆI Toggle (src/components/ui/Toggle.tsx, Korak 7) bez izmena - već tačno 40x24px/
// #0F2A22/#D9D6D0 (Pd4/Pd5/Pd6), isti pikseli kao Mb8 raw HTML (izmereno, videti izveštaj).
import { Toggle } from "@/components/ui/Toggle";
import { tekstEfektivnogStanja } from "@/lib/mejl-banke-podesavanja";
import kartice from "../DetaljKartice.module.css";
import styles from "./IzuzeciPoKlijentuKartica.module.css";

export function IzuzeciPoKlijentuKartica({
  klijenti,
  onToggle,
}: {
  klijenti: { id: string; name: string; efektivnoUkljuceno: boolean }[];
  onToggle: (clientId: string, ukljuceno: boolean) => void;
}) {
  return (
    <>
      <div className={kartice.naslovRed}>
        <span className={kartice.naslov}>Izuzeci po klijentu</span>
      </div>
      <p className={styles.opis}>
        Za klijente koje uključiš šaljem banci automatski, bez obzira na izbor iznad.
      </p>
      {klijenti.length === 0 ? (
        <p className={styles.opis}>Još nemaš klijenata.</p>
      ) : (
        <div className={styles.lista}>
          {klijenti.map((k) => (
            <div key={k.id} className={styles.red} data-testid={`izuzetak-${k.id}`}>
              <span className={styles.redTekst}>
                <span className={styles.ime}>{k.name}</span>
                <span className={styles.podnaslov}>{tekstEfektivnogStanja(k.efektivnoUkljuceno)}</span>
              </span>
              <Toggle
                on={k.efektivnoUkljuceno}
                onChange={(vrednost) => onToggle(k.id, vrednost)}
                label={`Automatsko slanje za ${k.name}`}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
