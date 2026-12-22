// "Šta čeka tebe" (Korak Početna v2, frejm Po1/PhPo1) - stavke iz src/lib/pocetna-ceka-tebe.ts. Naslov
// promenjen iz "Čeka tebe" u "Šta čeka tebe" (frejm pobeđuje). Ikonica je UVEK neutralna (razlika od v1 -
// boju sada nosi samo značka desno), ceo red je JEDAN link (frejm: nema više posebnog dugmeta).
import Link from "next/link";
import { IkonaSat, IkonaUpozorenje, IkonaKalendar, IkonaMejlovi } from "@/components/ui/icons";
import type { StavkaCekaTebe } from "@/lib/pocetna-ceka-tebe";
import styles from "./CekaTebeKartica.module.css";

function ikonicaZaVrstu(vrsta: StavkaCekaTebe["vrsta"]) {
  if (vrsta === "rok") return <IkonaUpozorenje size={18} />;
  if (vrsta === "porez") return <IkonaKalendar size={18} />;
  return <IkonaMejlovi size={18} />;
}

function klasaZnacke(ton: StavkaCekaTebe["ton"]): string {
  if (ton === "crvena") return styles.znackaCrvena;
  if (ton === "neutralna") return styles.znackaNeutralna;
  return styles.znackaCilibar;
}

export function CekaTebeKartica({ stavke }: { stavke: StavkaCekaTebe[] }) {
  return (
    <div className={styles.kartica} data-testid="ceka-tebe-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Šta čeka tebe</span>
        {stavke.length > 0 && <span className={styles.znacka}>{stavke.length} stavke</span>}
      </div>
      {stavke.length === 0 ? (
        <div className={styles.prazno}>
          <span className={styles.praznoIkona}>
            <IkonaSat size={20} />
          </span>
          <span className={styles.praznoTekst}>Nema ničega što čeka tebe.</span>
        </div>
      ) : (
        <div className={styles.lista}>
          {stavke.map((stavka) => (
            <Link key={stavka.kljuc} href={stavka.ruta} className={styles.red} data-testid="ceka-red">
              <span className={styles.ikonica}>{ikonicaZaVrstu(stavka.vrsta)}</span>
              <div className={styles.tekst}>
                <span className={styles.redNaslov}>{stavka.naslov}</span>
                <span className={styles.redOpis}>{stavka.opis}</span>
              </div>
              <span className={`${styles.znackaStavke} ${klasaZnacke(stavka.ton)}`}>{stavka.cta}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
