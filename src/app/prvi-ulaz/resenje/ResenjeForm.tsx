"use client";

import { useState, useTransition } from "react";
import { NavRow } from "../NavRow";
import { PrviUlazKorak } from "../PrviUlazKorak";
import { IzborRed } from "../IzborRed";
import { KakoDoResenjaLink } from "@/app/(app)/pocetna/KakoDoResenjaLink";
import { idiNaDodajResenjeAction, preskociKorak2Action, vratiSeNaKorakAction } from "../actions";
import styles from "../PrviUlaz.module.css";

// Korak 2 (frejmovi BgOb21/BgOb22/PhBgOb21/PhBgOb22): "Dodaj rešenje" koristi POSTOJEĆI tok
// (/porez/dodaj-resenje, zadatak tačka 2 - "ne pravi novi"), "Kako do rešenja" je POSTOJEĆI modal
// (KakoDoResenjaLink/KakoDoResenjaModal). "Preskačem" samo pomera na Korak 3, ne čuva poseban izbor -
// to što "Prvi ulaz" nije završen je dovoljno da se podsetnik u "Čeka tebe" i dalje prikazuje.
export function ResenjeForm() {
  // Dodatak: frejmovi BgOb21/PhBgOb21 - preporučena opcija ("Dodaj rešenje") je unapred izabrana (ovaj
  // izbor se i ne čuva trajno - videti komentar iznad, zato nema potrebe za vrednošću iz baze kao kod
  // Koraka 1).
  const [izabranoDodaj, setIzabranoDodaj] = useState(true);
  const [uToku, pokreni] = useTransition();

  return (
    <PrviUlazKorak
      korak={2}
      naslov="Dodaj rešenje Poreske uprave"
      podnaslov="Iz njega čitam porez i doprinose i sama pravim rokove i plaćanja."
    >
      <form
        className={styles.izborOmot}
        onSubmit={(e) => {
          e.preventDefault();
          pokreni(async () =>
            izabranoDodaj ? idiNaDodajResenjeAction() : preskociKorak2Action(),
          );
        }}
      >
        <IzborRed
          naslov="Dodaj rešenje"
          opis="Učitaj PDF ili sliku rešenja, ja pročitam iznose."
          preporuceno
          izabran={izabranoDodaj}
          onClick={() => setIzabranoDodaj(true)}
          extra={<KakoDoResenjaLink />}
        />
        <IzborRed
          naslov="Preskačem, porez plaćam sam"
          opis="Pratim samo prihod i limit. Rešenje možeš da dodaš kasnije."
          izabran={!izabranoDodaj}
          onClick={() => setIzabranoDodaj(false)}
        />
        <NavRow
          onBack={() => pokreni(async () => vratiSeNaKorakAction(1))}
          loading={uToku}
          nextLabel={izabranoDodaj ? "Dodaj rešenje" : "Nastavi"}
        />
      </form>
    </PrviUlazKorak>
  );
}
