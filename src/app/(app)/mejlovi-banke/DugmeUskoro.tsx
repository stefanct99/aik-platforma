import type { Varijanta } from "@/components/ui/Button";
import { Button } from "@/components/ui/Button";
import styles from "./DugmeUskoro.module.css";

// Dugme za akciju koja u ovom koraku još ne postoji (zadatak tačka 3) - ostaje vidljivo (tačan tekst sa
// frejma), ali ONEMOGUĆENO, sa oznakom "Uskoro".
export function DugmeUskoro({
  varijanta,
  puniRed,
  className,
  children,
}: {
  varijanta: Varijanta;
  puniRed?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Button varijanta={varijanta} puniRed={puniRed} disabled className={className}>
      {children}
      <span className={styles.pilula}>Uskoro</span>
    </Button>
  );
}
