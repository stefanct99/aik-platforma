// Korak 9j (Mb33/Mb34) - deli "aktivanTab" i "kod" između desktop/telefon grane (obe su uvek u DOM-u,
// CSS prelama koja se vidi - isto stanje mora da važi za obe da prekidač ne ostane "zaglavljen" na
// drugoj grani, isti princip kao TemaProvider u AppShell-u). Čekanje koda (zadatak: "čim stigne,
// prikazaću ga ovde") - periodično pitanje GET /api/mejlovi-banke/gmail-potvrda dok kod ne stigne, staje
// čim stigne (kod se posle toga ne menja dok se stranica ne osveži - nov kod bi ionako zamenio stari u bazi).
"use client";

import { useEffect, useState } from "react";
import { ProsledjivanjeDesktop } from "./ProsledjivanjeDesktop";
import { ProsledjivanjeTelefon } from "./ProsledjivanjeTelefon";

export type ProsledjivanjeTab = "gmail" | "outlook";

const INTERVAL_OSVEZAVANJA_MS = 4000;

export function ProsledjivanjeEkran({ adresa, pocetniKod }: { adresa: string; pocetniKod: string | null }) {
  const [aktivanTab, setAktivanTab] = useState<ProsledjivanjeTab>("gmail");
  const [kod, setKod] = useState(pocetniKod);

  useEffect(() => {
    if (kod) return;
    let otkazano = false;
    const interval = setInterval(() => {
      fetch("/api/mejlovi-banke/gmail-potvrda")
        .then((r) => r.json())
        .then((podaci: { kod: string | null }) => {
          if (!otkazano && podaci.kod) setKod(podaci.kod);
        })
        .catch(() => {});
    }, INTERVAL_OSVEZAVANJA_MS);
    return () => {
      otkazano = true;
      clearInterval(interval);
    };
  }, [kod]);

  return (
    <>
      <ProsledjivanjeDesktop adresa={adresa} aktivanTab={aktivanTab} onTabChange={setAktivanTab} kod={kod} />
      <ProsledjivanjeTelefon adresa={adresa} aktivanTab={aktivanTab} onTabChange={setAktivanTab} kod={kod} />
    </>
  );
}
