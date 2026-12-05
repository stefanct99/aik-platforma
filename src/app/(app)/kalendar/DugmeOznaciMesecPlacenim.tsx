// "Označi kao plaćeno" (država, Korak 10f-3; dijalog dodat u ispravci 10f-3b) - deljeno dugme za svih 5
// lokacija (kartica dana desktop, Lista desktop, drawer desktop, donji list telefon, dugme ispod kartice
// dana telefon - videti izveštaj). Dugme SAMO otvara dijalog (DijalogOznaciMesecPlacenom) - stvarna akcija
// i greška u postojećem stilu su sad UNUTAR dijaloga (isti obrazac kao OznaciPlacenomDialog.tsx za
// fakture). Kad je dat "zatvoriHref" (dugme je UNUTAR drawer-a/donjeg lista), SAMA AKCIJA zatvara panel
// (redirect na serveru, videti napomenu u actions.ts - ispravka bug-a nađenog u ovoj rundi: klijentski
// router.push u efektu gubi trku sa implicitnim RSC osvežavanjem trenutne rute) - bez zatvoriHref (dugme
// je u kartici dana/Listi, van panela) uspeh samo osvežava stranicu na mestu (router.refresh, isti princip
// kao KarticaStavke u PlacanjeMeseca.tsx).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { Varijanta } from "@/components/ui/Button";
import { DijalogOznaciMesecPlacenom } from "./DijalogOznaciMesecPlacenom";

export function DugmeOznaciMesecPlacenim({
  mesec,
  mesecUslugeNaziv,
  iznosPara,
  prikaz,
  varijanta = "primarno",
  className,
  zatvoriHref,
}: {
  mesec: string;
  mesecUslugeNaziv: string;
  iznosPara: number;
  /** Bira oblik dijaloga - "desktop" centriran Modal (550/20/36), "telefon" donji list (zadatak, 10f-3b). */
  prikaz: "desktop" | "telefon";
  varijanta?: Varijanta;
  className?: string;
  zatvoriHref?: string;
}) {
  const router = useRouter();
  const [otvoren, setOtvoren] = useState(false);

  return (
    <>
      <Button type="button" varijanta={varijanta} className={className} onClick={() => setOtvoren(true)}>
        Označi kao plaćeno
      </Button>
      {otvoren && (
        <DijalogOznaciMesecPlacenom
          mesec={mesec}
          mesecUslugeNaziv={mesecUslugeNaziv}
          iznosPara={iznosPara}
          prikaz={prikaz}
          zatvoriHref={zatvoriHref}
          onClose={() => setOtvoren(false)}
          onSacuvano={() => router.refresh()}
        />
      )}
    </>
  );
}
