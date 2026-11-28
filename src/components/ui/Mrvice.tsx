// Mrvice (dizajn sistem, Korak 10b-1, frejm Rez6b) - deljena komponenta jer je prvi put potrebna ovde,
// ali će trebati i na ostalim pod-ekranima Poreza (Rez2/Rez3/Pay1...) kad se grade. Poslednja stavka je
// uvek trenutna stranica (bez linka, tamnija boja); prethodne su linkovi.
import Link from "next/link";
import { Fragment } from "react";
import styles from "./Mrvice.module.css";

export type StavkaMrvica = { naziv: string; href?: string };

export function Mrvice({ stavke }: { stavke: StavkaMrvica[] }) {
  return (
    <div className={styles.mrvice}>
      {stavke.map((stavka, i) => (
        <Fragment key={i}>
          {stavka.href ? (
            <Link href={stavka.href}>{stavka.naziv}</Link>
          ) : (
            <span className={styles.trenutna}>{stavka.naziv}</span>
          )}
          {i < stavke.length - 1 && <span aria-hidden="true">/</span>}
        </Fragment>
      ))}
    </div>
  );
}
