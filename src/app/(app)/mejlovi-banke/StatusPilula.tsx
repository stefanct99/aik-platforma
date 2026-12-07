import { NAZIV_STATUSA, type BankEmailStatus } from "@/lib/bank-emails";
import styles from "./StatusPilula.module.css";

// "ignorisano" (Korak "Mejlovi banke 5") - ISTA neutralna pilula kao poslato_automatski/poslato_banci
// (korisnikova odluka: ne izmišljati novi dizajn za ovaj status, zadatak tačka A3).
const KLASA: Record<BankEmailStatus, string> = {
  ceka_odobrenje: "cekaOdobrenje",
  poslato_automatski: "poslato",
  poslato_banci: "poslato",
  treba_pomoc: "trebaPomoc",
  ignorisano: "poslato",
};

export function StatusPilula({ status }: { status: BankEmailStatus }) {
  return (
    <span className={`${styles.pilula} ${styles[KLASA[status]]}`}>{NAZIV_STATUSA[status]}</span>
  );
}
