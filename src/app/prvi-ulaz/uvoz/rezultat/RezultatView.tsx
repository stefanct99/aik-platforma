"use client";

import { useTransition } from "react";
import { LimitKartica } from "../../../(app)/pocetna/LimitKartica";
import { Button } from "@/components/ui/Button";
import { IkonaUcitavanje } from "@/components/auth-shell/auth-icons";
import { IkonaKvacica } from "@/components/ui/icons";
import { UvozKorak } from "../UvozKorak";
import { nastaviNakonUvozaAction } from "../actions";
import type { RezultatUvoza } from "@/lib/uvoz-podataka/uvoz-db";
import prviUlazStyles from "../../PrviUlaz.module.css";
import styles from "../Uvoz.module.css";

// Rezultat "Uvezeno" (BgIm31/32, PhBgIm31/32 - zadatak tačka 6). LimitKartica je ISTA komponenta kao na
// Početnoj (ne kopija stila) - zadatak: "ne pravi paralelne verzije".
//
// Napomena u frejmu ima DVE rečenice ("Uvezene fakture se ne šalju klijentima." + "Uvoz možeš da
// poništiš u Podešavanjima."). Poništavanje uvoza NIJE deo ovog zadatka (ekran za to nije nacrtan) - zato
// je DRUGA rečenica IZOSTAVLJENA (zadatak eksplicitno traži da se ovo napiše u izveštaju, videti izveštaj).
export function RezultatView({ rezultat }: { rezultat: RezultatUvoza }) {
  const [uToku, pokreni] = useTransition();

  return (
    <UvozKorak naslov="Uvezeno" podnaslov="Nalog izgleda kao da radiš sa nama od 1. januara.">
      <LimitKartica
        ukupno={rezultat.prihod12Meseci}
        procenat={rezultat.limitProcenat}
        preostalo={rezultat.limitPreostalo}
        projekcija={null}
      />

      <div>
        <div className={styles.redRezultata}>
          <IkonaKvacica size={18} className={styles.redRezultataIkona} />
          <span className={styles.redRezultataTekst}>{rezultat.brojUvezenihFaktura} faktura uvezeno</span>
        </div>
        <div className={styles.redRezultata}>
          <IkonaKvacica size={18} className={styles.redRezultataIkona} />
          <span className={styles.redRezultataTekst}>
            {rezultat.brojUvezenihUplata} uplata proknjiženo
            {rezultat.brojCekaKurs > 0 ? `, ${rezultat.brojCekaKurs} čeka kurs` : ", kursevi povučeni"}
          </span>
        </div>
        {/* Frejm (BgIm31) ima link "Pregledaj" ovde - IZOSTAVLJEN (zadatak: "napiši mi u izveštaju" za
            odstupanja od frejmova): /fakture/ponavljajuce je u (app) layout-u, koji za nezavršen "Prvi
            ulaz" PREUSMERAVA nazad u onboarding (layout.tsx:43) - link bi samo odbacio korisnika nazad u
            tok umesto da pokaže listu, zato ostaje samo broj bez linka dok "Prvi ulaz" ne završi. */}
        {rezultat.brojPredlogaPonavljanja > 0 && (
          <div className={styles.redRezultata}>
            <IkonaKvacica size={18} className={styles.redRezultataIkona} />
            <span className={styles.redRezultataTekst}>
              {rezultat.brojPredlogaPonavljanja}{" "}
              {rezultat.brojPredlogaPonavljanja === 1 ? "mesečna faktura koja se ponavlja" : "mesečne fakture koje se ponavljaju"}
            </span>
          </div>
        )}
      </div>

      <p className={styles.napomenaTekst}>Uvezene fakture se ne šalju klijentima.</p>

      <div className={prviUlazStyles.navRedBezNazad}>
        <Button type="button" varijanta="primarno" disabled={uToku} onClick={() => pokreni(async () => nastaviNakonUvozaAction())}>
          {uToku ? (
            <>
              <IkonaUcitavanje size={20} className={prviUlazStyles.spiner} />
              Čuvam...
            </>
          ) : (
            "Nastavi"
          )}
        </Button>
      </div>
    </UvozKorak>
  );
}
