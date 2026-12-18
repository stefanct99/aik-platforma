// Korak "Mejlovi banke 8h" (tačka 3: "pregled se osvežava server-side sa debounce od ~500ms posle
// poslednjeg unosa; do tada ostaje PRETHODNA slika, bez spinnera i bez promene izgleda") - povlači
// /mejlovi-banke/[id]/obrazac/[vrsta]/pregled, debounce na SVAKU promenu partijaKnjizenja (kad postoji).
// "zastareo" (zadatak tačka 1: onemogući "Odobri i pošalji" dok pregled ne odgovara trenutnoj vrednosti)
// se IZVODI tokom renderovanja (poređenjem trenutnog ključa sa ključem poslednjeg razrešenog odgovora) -
// ne postavlja se kao stanje SINHRONO u efektu (lint: react-hooks/set-state-in-effect) - jedini setState
// pozivi su unutar async nastavka debounce tajmera, kao i kod svakog mrežnog poziva u ovom projektu.
"use client";

import { useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 500;

export type PregledObrascaBanke = { src: string | null; zastareo: boolean; greska: string | null };

export function usePregledObrascaBanke(
  id: string,
  vrsta: "raspored" | "prodaja",
  partijaKnjizenja: string | undefined,
  omoguceno = true,
  // Korak 9i-2 ("Prodaj deo", Mb26): iznos koji korisnik upisuje u parama - ISTI debounce/osvežavanje
  // obrazac kao partijaKnjizenja iznad, samo za vrsta="prodaja".
  iznosProdaje?: number,
): PregledObrascaBanke {
  const kljuc = omoguceno ? `${id}:${vrsta}:${partijaKnjizenja ?? ""}:${iznosProdaje ?? ""}` : null;

  const [src, setSrc] = useState<string | null>(null);
  const [greska, setGreska] = useState<string | null>(null);
  // Ključ za koji su src/greska iznad VAŽEĆI (poslednji razrešen odgovor) - "zastareo" ispod je true kad
  // se ovo ne poklapa sa trenutnim kljuc-em (unos se promenio, odgovor još nije stigao).
  const [spremnoZaKljuc, setSpremnoZaKljuc] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const brojacRef = useRef(0);

  useEffect(() => {
    if (kljuc == null) return;
    const mojBroj = ++brojacRef.current;

    const timer = setTimeout(async () => {
      try {
        const url = new URL(`/mejlovi-banke/${id}/obrazac/${vrsta}/pregled`, window.location.origin);
        if (partijaKnjizenja !== undefined) url.searchParams.set("partijaKnjizenja", partijaKnjizenja);
        if (iznosProdaje !== undefined) url.searchParams.set("iznosProdaje", String(iznosProdaje));
        const odgovor = await fetch(url.toString(), { cache: "no-store" });
        if (mojBroj !== brojacRef.current) return; // stigao je odgovor za ZASTARELI zahtev - noviji je već krenuo

        if (!odgovor.ok) {
          let poruka = "Pregled obrasca nije uspeo.";
          try {
            const telo = (await odgovor.json()) as { greska?: string };
            if (telo.greska) poruka = telo.greska;
          } catch {
            // telo nije JSON - zadrži podrazumevanu poruku
          }
          setGreska(poruka);
          setSpremnoZaKljuc(kljuc);
          return;
        }

        const blob = await odgovor.blob();
        const noviUrl = URL.createObjectURL(blob);
        if (mojBroj !== brojacRef.current) {
          URL.revokeObjectURL(noviUrl);
          return;
        }
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = noviUrl;
        setSrc(noviUrl);
        setGreska(null);
        setSpremnoZaKljuc(kljuc);
      } catch {
        if (mojBroj === brojacRef.current) {
          setGreska("Pregled obrasca nije uspeo.");
          setSpremnoZaKljuc(kljuc);
        }
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [id, vrsta, partijaKnjizenja, iznosProdaje, kljuc]);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  return {
    src,
    zastareo: kljuc != null && spremnoZaKljuc !== kljuc,
    greska,
  };
}
