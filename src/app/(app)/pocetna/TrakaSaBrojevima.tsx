// "Traka sa brojevima" - 4 kartice (Korak Početna v2, frejm Po1/PhPo1): Naplaćeno u 30 dana / Neplaćene
// fakture / Devizni prilivi / Rok za porez i doprinose. Siva (neutralna) ikonica, broj 1.5rem + jedinica
// sitno pored broja. Desktop: red od 4; telefon: grid 2x2 sa skraćenim naslovima (potvrđeno PhPo1).
// Pojedinačne kartice se mogu isključiti/preurediti u panelu "Prilagodi početnu" (zadatak: "ispravka
// trake") - `redosled` je VEĆ filtriran na vidljive, u korisnikovom redosledu (sekcijeTrakeZaPrikaz).
// Preostale kartice popunjavaju ceo red (desktop: flex:1 na .kartica) i grid bez praznog mesta (telefon:
// CSS u TrakaSaBrojevima.module.css, "poslednja od 3" i "jedina" kartica razvučene preko oba stupca).
import Link from "next/link";
import { IkonaSat, IkonaFajl, IkonaKalendar } from "@/components/ui/icons";
import { formatNovacBezDecimala, formatProcenat } from "@/lib/money";
import { formatDatumSrpski } from "@/lib/datum";
import type { IdSekcijePocetne } from "@/lib/pocetna-raspored";
import type { NaplacenoTraka, NeplaceneFaktureTraka, DevizniPriliviTraka, RokZaPorezTraka } from "@/lib/pocetna-traka";
import styles from "./TrakaSaBrojevima.module.css";

function Kartica({
  href,
  naslovDesktop,
  naslovMobilni,
  ikonica,
  children,
}: {
  href: string;
  naslovDesktop: string;
  naslovMobilni: string;
  ikonica: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={styles.kartica} data-testid="traka-kartica">
      <span className={styles.ikonica}>{ikonica}</span>
      <span className={styles.naslov}>
        <span className={styles.naslovDesktop}>{naslovDesktop}</span>
        <span className={styles.naslovMobilni}>{naslovMobilni}</span>
      </span>
      {children}
    </Link>
  );
}

export function TrakaSaBrojevima({
  redosled,
  naplaceno,
  neplaceneFakture,
  devizniPrilivi,
  rokZaPorez,
}: {
  redosled: IdSekcijePocetne[];
  naplaceno: NaplacenoTraka;
  neplaceneFakture: NeplaceneFaktureTraka;
  devizniPrilivi: DevizniPriliviTraka;
  rokZaPorez: RokZaPorezTraka;
}) {
  function kartica(id: IdSekcijePocetne) {
    switch (id) {
      case "traka-naplaceno":
        return (
          <Kartica key={id} href="/knjiga-prihoda" naslovDesktop="Naplaćeno u 30 dana" naslovMobilni="Naplaćeno" ikonica={<IkonaSat size={18} />}>
            <span className={styles.broj}>
              {formatNovacBezDecimala(naplaceno.iznosRsd, "RSD").replace(/\s*din$/, "")}
              <span className={styles.jedinica}>din</span>
            </span>
            {naplaceno.promenaProcenat !== null && (
              <span className={`${styles.znacka} ${naplaceno.promenaProcenat >= 0 ? styles.znackaZelena : styles.znackaNeutralna}`}>
                {naplaceno.promenaProcenat >= 0 ? "+" : ""}
                {formatProcenat(naplaceno.promenaProcenat)} %
              </span>
            )}
          </Kartica>
        );
      case "traka-neplacene":
        return (
          <Kartica key={id} href="/fakture" naslovDesktop="Neplaćene fakture" naslovMobilni="Neplaćene" ikonica={<IkonaFajl size={18} />}>
            <span className={styles.broj}>
              {neplaceneFakture.brojUkupno}
              <span className={styles.jedinica}>faktura</span>
            </span>
            {neplaceneFakture.brojKasni > 0 && (
              <span className={`${styles.znacka} ${styles.znackaCrvena}`}>
                {neplaceneFakture.brojKasni} {neplaceneFakture.brojKasni === 1 ? "kasni" : "kasne"}
              </span>
            )}
          </Kartica>
        );
      case "traka-devizni":
        return (
          <Kartica
            key={id}
            href="/mejlovi-banke/prodaj-devize"
            naslovDesktop="Devizni prilivi"
            naslovMobilni="Devize"
            ikonica={<span className={styles.ikonicaEur}>€</span>}
          >
            <span className={styles.broj}>
              {devizniPrilivi ? devizniPrilivi.iznos.toLocaleString("sr-RS") : "0"}
              <span className={styles.jedinica}>{devizniPrilivi?.valuta ?? "EUR"}</span>
            </span>
            <span className={`${styles.znacka} ${styles.znackaCilibar}`}>
              <span className={styles.prodajPuno}>Prodaj devize</span>
              <span className={styles.prodajKratko}>Prodaj</span>
            </span>
          </Kartica>
        );
      case "traka-rok-porez":
        return (
          <Kartica
            key={id}
            href={rokZaPorez ? "/porez" : "/porez/dodaj-resenje"}
            naslovDesktop="Rok za porez i doprinose"
            naslovMobilni="Sledeći rok"
            ikonica={<IkonaKalendar size={18} />}
          >
            {rokZaPorez ? (
              <>
                <span className={styles.broj}>
                  {formatDatumSrpski(rokZaPorez.rok).slice(0, 6)}
                  <span className={styles.jedinicaMobilna}>porez</span>
                </span>
                <span className={`${styles.znacka} ${styles.znackaNeutralna}`}>
                  {rokZaPorez.danaDoRoka === 1 ? "1 dan" : `${rokZaPorez.danaDoRoka} dana`}
                </span>
              </>
            ) : (
              <span className={styles.broj}>
                <span className={styles.brojSkraceno}>Dodaj rešenje</span>
              </span>
            )}
          </Kartica>
        );
      default:
        return null;
    }
  }

  return (
    <div className={styles.traka} data-testid="traka-sa-brojevima">
      {redosled.map((id) => kartica(id))}
    </div>
  );
}
