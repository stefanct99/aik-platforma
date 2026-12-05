import styles from "./LinkUskoro.module.css";

// Link za akciju koja u ovom koraku još ne postoji (zadatak tačka 3: Izmeni, Promeni za ovog klijenta) -
// ostaje vidljiv (tačan tekst/stil linka sa frejma), ali ONEMOGUĆEN, sa oznakom "Uskoro" - isti princip
// kao DugmeUskoro.tsx, drugačiji HTML element (<span>, ne <button>/<a>).
export function LinkUskoro({ children }: { children: React.ReactNode }) {
  return (
    <span className={styles.link} aria-disabled="true">
      {children}
      <span className={styles.pilula}>Uskoro</span>
    </span>
  );
}
