// "Sve je podešeno" (Korak 10e-11, PorOk, okvir "Rešenje sačuvano") - čisto prikazna komponenta (bez
// sopstvenog stanja, bez "use client"). Tekstovi su FIKSNI osim dva dinamička iznosa/datuma ispod -
// "Ukupno X din mesečno." i "Prva uplata je D. meseca." REUSE-uju postojeće formatNovacPuno/
// formatDatumDugiGenitiv (ne dupliraju računanje/format), isti princip kao PorezPregled.tsx.
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { IkonaKvacica } from "@/components/ui/icons";
import { formatDatumDugiGenitiv } from "@/lib/datum";
import { formatNovacPuno } from "@/lib/money";
import type { PoreskiPregled } from "@/lib/porez-pregled-db";
import styles from "./PorezPodeseno.module.css";

type Pregled = NonNullable<PoreskiPregled>;

// Zadatak: tačno ovaj tekst, prvo lice jednine. Stavke 3/4 su odobren tekst iako kalendar/podsetnici još
// nisu u kodu (zadatak napomena) - ne dodaje se ništa novo za njih u ovom koraku.
function stavke(pregled: Pregled): { naslov: string; opis: string }[] {
  return [
    {
      naslov: "Sačuvao sam mesečne iznose",
      opis: `Ukupno ${formatNovacPuno(pregled.ukupnoMesecno, "RSD")} mesečno.`,
    },
    {
      naslov: "Pripremio sam četiri uplate",
      opis: "Svaka ima račun primaoca, poziv na broj i QR kod.",
    },
    {
      naslov: "Dodao sam rokove u kalendar",
      opis: `Prva uplata je ${formatDatumDugiGenitiv(pregled.sledeceUplate[0].rok)}.`,
    },
    {
      naslov: "Podsetiću te pre svakog roka",
      opis: "Podsetnik stiže na mejl i u aplikaciju.",
    },
  ];
}

export function PorezPodeseno({ pregled }: { pregled: Pregled }) {
  const prvaUplata = pregled.sledeceUplate[0];

  return (
    <div className={styles.okvir}>
      <div className={styles.kartica}>
        <span className={styles.krug}>
          <IkonaKvacica size={36} />
        </span>
        <div className={styles.zaglavlje}>
          <h1 className={styles.naslov}>Sve je podešeno</h1>
          <p className={styles.podnaslov}>Rešenje je sačuvano. Od sada pratim porez i doprinose umesto tebe.</p>
        </div>
        <div className={styles.lista}>
          {stavke(pregled).map((stavka) => (
            <div key={stavka.naslov} className={styles.stavka}>
              <span className={styles.stavkaKrug}>
                <IkonaKvacica size={16} />
              </span>
              <div className={styles.stavkaTekst}>
                <span className={styles.stavkaNaslov}>{stavka.naslov}</span>
                <span className={styles.stavkaOpis}>{stavka.opis}</span>
              </div>
            </div>
          ))}
        </div>
        <div className={styles.dugmad}>
          {/* Isti tok kao dugme "Plati" na kartici "Sledeća uplata" (PorezPregled.tsx) - direktan link na
              ekran plaćanja za PRVU predstojeću obavezu, bez posredovanja preko /porez. */}
          <Link
            href={`/porez/placanje/${prvaUplata.kljucMeseca}`}
            className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${styles.dugme}`}
          >
            Plati prvu uplatu
          </Link>
          <Link href="/pocetna" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugme}`}>
            Idi na početnu
          </Link>
        </div>
      </div>
    </div>
  );
}
