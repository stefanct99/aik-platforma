"use client";

// "Izuzeci po klijentu" (Mb8/PhMb8, Korak 6a) - prikazuje EFEKTIVNO stanje (zadatak - odluka vlasnika),
// koristi POSTOJEĆI Toggle (src/components/ui/Toggle.tsx, Korak 7) bez izmena - već tačno 40x24px/
// #0F2A22/#D9D6D0 (Pd4/Pd5/Pd6), isti pikseli kao Mb8 raw HTML (izmereno, videti izveštaj).
// Korak 6d: "use client" dodato ovde (useEffect za scroll+isticanje) - i dalje se uvozi SAMO iz već
// klijentskih PodesavanjaSlanjaDesktop/Telefon.tsx, bez promene njihovog ponašanja.
import { useEffect } from "react";
import { Toggle } from "@/components/ui/Toggle";
import { tekstEfektivnogStanja } from "@/lib/mejl-banke-podesavanja";
import kartice from "../DetaljKartice.module.css";
import styles from "./IzuzeciPoKlijentuKartica.module.css";

// Scroll+isticanje (Korak 6d, zadatak tačka 3: "Promeni za ovog klijenta" vodi na #klijent-{id} i tamo se
// red tog klijenta uoči) - SAMO postojeća boja izabrane kartice (var(--color-subnav-bg-active), ista kao
// .opcijaIzabrana u RadioKartica.module.css), bez novih elemenata dizajna. Kratko (2s) pa nestaje - jedini
// signal da je stigao na pravo mesto, red ostaje potpuno normalan posle toga. Direktna DOM manipulacija
// (classList), NE React state - efekat ovde samo sinhronizuje sa spoljnim sistemom (scroll pozicija,
// privremena klasa), isto načelo kao react-hooks/set-state-in-effect traži (vidi InvoiceEditor.tsx -
// ustaljeno rešenje u ovom projektu da se setState ne zove direktno iz tela efekta).
const TRAJANJE_ISTICANJA_MS = 2000;

export function IzuzeciPoKlijentuKartica({
  klijenti,
  onToggle,
}: {
  klijenti: { id: string; name: string; efektivnoUkljuceno: boolean }[];
  onToggle: (clientId: string, ukljuceno: boolean) => void;
}) {
  useEffect(() => {
    const hash = window.location.hash;
    const prefiks = "#klijent-";
    if (!hash.startsWith(prefiks)) return;
    const element = document.getElementById(hash.slice(1));
    if (!element) return;
    element.scrollIntoView({ block: "center" });
    element.classList.add(styles.redIstaknut);
    const tajmer = setTimeout(() => element.classList.remove(styles.redIstaknut), TRAJANJE_ISTICANJA_MS);
    return () => clearTimeout(tajmer);
  }, []);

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
            <div key={k.id} id={`klijent-${k.id}`} className={styles.red} data-testid={`izuzetak-${k.id}`}>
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
