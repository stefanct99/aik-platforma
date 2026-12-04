// "Označi kao plaćeno" (država, Korak 10f-3) - deljeno dugme za svih 5 lokacija (kartica dana desktop,
// Lista desktop, drawer desktop, donji list telefon, dugme ispod kartice dana telefon - videti izveštaj).
// Akcija se poziva DIREKTNO (bez dijaloga - zadatak: "bez novog dizajna"), isti obrazac kao
// DugmePrimeni.tsx (porez/novo-resenje): disable dok traje (zaštita od duplog klika), greška u
// POSTOJEĆEM stilu (ista klasa/ikonica kao NovoResenjeEkran.module.css ".greska"). Kad je dat
// "zatvoriHref" (dugme je UNUTAR drawer-a/donjeg lista), uspeh zatvara panel navigacijom (zadatak: "drawer/
// list se zatvaraju") - bez njega (dugme je u kartici dana/Listi, van panela) uspeh samo osvežava stranicu
// na mestu (router.refresh, isti princip kao KarticaStavke u PlacanjeMeseca.tsx).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { Varijanta } from "@/components/ui/Button";
import { IkonaUpozorenje } from "@/components/ui/icons";
import { oznaciMesecPlacenimAction } from "./actions";
import styles from "./DugmeOznaciMesecPlacenim.module.css";

export function DugmeOznaciMesecPlacenim({
  mesec,
  varijanta = "primarno",
  className,
  zatvoriHref,
}: {
  mesec: string;
  varijanta?: Varijanta;
  className?: string;
  zatvoriHref?: string;
}) {
  const router = useRouter();
  const [uToku, setUToku] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  async function onClick() {
    setUToku(true);
    setGreska(null);
    const rezultat = await oznaciMesecPlacenimAction(mesec);
    if (!rezultat.ok) {
      setGreska(rezultat.razlog);
      setUToku(false);
      return;
    }
    if (zatvoriHref) router.push(zatvoriHref);
    else router.refresh();
  }

  return (
    <>
      <Button type="button" varijanta={varijanta} className={className} disabled={uToku} onClick={() => void onClick()}>
        {uToku ? "Označavam..." : "Označi kao plaćeno"}
      </Button>
      {greska && (
        <span className={styles.greska}>
          <IkonaUpozorenje size={14} />
          {greska}
        </span>
      )}
    </>
  );
}
