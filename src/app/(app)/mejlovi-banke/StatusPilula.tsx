import { NAZIV_STATUSA, type BankEmailStatus } from "@/lib/bank-emails";
import styles from "./StatusPilula.module.css";

const KLASA: Record<BankEmailStatus, string> = {
  ceka_odobrenje: "cekaOdobrenje",
  poslato_automatski: "poslato",
  poslato_banci: "poslato",
  treba_pomoc: "trebaPomoc",
};

export function StatusPilula({ status }: { status: BankEmailStatus }) {
  return (
    <span className={`${styles.pilula} ${styles[KLASA[status]]}`}>{NAZIV_STATUSA[status]}</span>
  );
}
