"use client";

import { useState, useTransition } from "react";
import { NavRow } from "../NavRow";
import { PrviUlazKorak } from "../PrviUlazKorak";
import { IzborRed } from "../IzborRed";
import { poveziMejloveAction, zavrsiBezMejlovaAction, vratiSeNaKorakAction } from "../actions";
import styles from "../PrviUlaz.module.css";

// Korak 3, poslednji (frejmovi BgOb31/BgOb32/PhBgOb31/PhBgOb32): "Poveži mejlove banke" koristi
// POSTOJEĆI tok (/mejlovi-banke, zadatak tačka 3 - "ne pravi novi"). Dugme je "Završi" u oba slučaja -
// oba izbora završavaju "Prvi ulaz" (razlika je samo kuda posle: /mejlovi-banke ili /pocetna).
export function MejloviForm() {
  const [izabranoPovezi, setIzabranoPovezi] = useState(true);
  const [uToku, pokreni] = useTransition();

  return (
    <PrviUlazKorak
      korak={3}
      naslov="Poveži mejlove banke"
      podnaslov="Kad banka pošalje obaveštenje o uplati, ja je sama proknjižim i preračunam limit."
    >
      <form
        className={styles.izborOmot}
        onSubmit={(e) => {
          e.preventDefault();
          pokreni(async () =>
            izabranoPovezi ? poveziMejloveAction() : zavrsiBezMejlovaAction(),
          );
        }}
      >
        <IzborRed
          naslov="Poveži mejlove banke"
          opis="Dobiješ adresu na koju banka šalje obaveštenja. Traje par minuta."
          preporuceno
          izabran={izabranoPovezi}
          onClick={() => setIzabranoPovezi(true)}
        />
        <IzborRed
          naslov="Preskoči za sada"
          opis="Uplate možeš da dodaješ ručno, a banku da povežeš kasnije."
          izabran={!izabranoPovezi}
          onClick={() => setIzabranoPovezi(false)}
        />
        <NavRow onBack={() => pokreni(async () => vratiSeNaKorakAction(2))} loading={uToku} nextLabel="Završi" />
      </form>
    </PrviUlazKorak>
  );
}
