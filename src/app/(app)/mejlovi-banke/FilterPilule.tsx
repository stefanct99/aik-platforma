import Link from "next/link";
import { NAZIV_FILTERA, REDOSLED_FILTERA, type MejloviFilter } from "@/lib/bank-emails";
import styles from "./FilterPilule.module.css";

// Filter ide kroz URL parametar (zadatak tačka 2) - obične <Link> navigacije, bez klijentskog state-a.
export function FilterPilule({
  aktivan,
  brojevi,
  isMobile,
}: {
  aktivan: MejloviFilter;
  brojevi: Record<MejloviFilter, number>;
  isMobile: boolean;
}) {
  return (
    <div className={isMobile ? styles.telefonRed : styles.red}>
      {REDOSLED_FILTERA.map((filter) => {
        const je = filter === aktivan;
        const href = filter === "sve" ? "/mejlovi-banke" : `/mejlovi-banke?filter=${filter}`;
        return (
          <Link key={filter} href={href} className={`${styles.pilula} ${je ? styles.pilulaAktivna : ""}`}>
            {NAZIV_FILTERA[filter]}
            <span className={styles.broj}>{brojevi[filter]}</span>
          </Link>
        );
      })}
    </div>
  );
}
