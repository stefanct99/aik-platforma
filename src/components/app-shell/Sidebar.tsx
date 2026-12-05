"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/ui/Wordmark";
import { OdjaviSeDugme } from "./OdjaviSeDugme";
import { STAVKE_MENIJA } from "./navigacija";
import styles from "./Sidebar.module.css";

// "Nova faktura" NIJE u levom meniju (Korak 4b): frejmovi Poc1/Dk_Poc1 je pokazuju u gornjoj traci
// (TopBar), ne u sidebar-u, pa je tako i ovde iako je Korak 4 pogrešno pretpostavio suprotno.
export function Sidebar({
  ime,
  firma,
  inicijal,
  mejloviBankeBrojCekaOdobrenje,
}: {
  ime: string;
  firma: string;
  inicijal: string;
  mejloviBankeBrojCekaOdobrenje: number;
}) {
  const putanja = usePathname();

  return (
    <nav className={styles.sidebar} aria-label="Glavni meni">
      <Link href="/pocetna">
        <Wordmark />
      </Link>

      <ul className={styles.lista} style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {STAVKE_MENIJA.map(({ href, naziv, Ikona }) => {
          const aktivno = putanja === href || putanja.startsWith(`${href}/`);
          // Značka SAMO za "Mejlovi banke" (zadatak tačka 4) - frejmovi (Mb3/Mb10/Mb11) pokazuju istu
          // značku i na "Porez i rokovi", ali to OSTAJE kao sada (vidi izveštaj), namerno nije dodato.
          const znacka = href === "/mejlovi-banke" && mejloviBankeBrojCekaOdobrenje > 0;
          return (
            <li key={href}>
              <Link
                href={href}
                className={`${styles.stavka} ${aktivno ? styles.stavkaAktivna : ""}`}
              >
                <Ikona size={20} />
                {naziv}
                {znacka && <span className={styles.znacka}>{mejloviBankeBrojCekaOdobrenje}</span>}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className={styles.donjiDeo}>
        <div className={styles.korisnik}>
          <span className={styles.avatar}>{inicijal}</span>
          <div className={styles.korisnikTekst}>
            <span className={styles.korisnikIme}>{ime}</span>
            <span className={styles.korisnikFirma}>{firma}</span>
          </div>
        </div>
        <OdjaviSeDugme className={styles.odjava} />
      </div>
    </nav>
  );
}
