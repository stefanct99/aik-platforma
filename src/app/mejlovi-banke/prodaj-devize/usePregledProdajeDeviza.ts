// Mejlovi banke, Korak 9i-2 ("Prodaj devize", Mb27/PhMb27) - ISTI princip kao usePregledObrascaBanke.ts
// (odobri/), samo povlači /mejlovi-banke/prodaj-devize/pregled (nema "id"/"vrsta" - samo racunId/iznosPara,
// koji dolaze iz uživo stanja forme, ne iz sačuvanog priliva).
"use client";

import { useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 500;

export type PregledProdajeDeviza = { src: string | null; zastareo: boolean; greska: string | null };

export function usePregledProdajeDeviza(racunId: string, iznosPara: number | null): PregledProdajeDeviza {
  const omoguceno = Boolean(racunId) && iznosPara != null && iznosPara > 0;
  const kljuc = omoguceno ? `${racunId}:${iznosPara}` : null;

  const [src, setSrc] = useState<string | null>(null);
  const [greska, setGreska] = useState<string | null>(null);
  const [spremnoZaKljuc, setSpremnoZaKljuc] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const brojacRef = useRef(0);

  useEffect(() => {
    if (kljuc == null) return;
    const mojBroj = ++brojacRef.current;

    const timer = setTimeout(async () => {
      try {
        const url = new URL("/mejlovi-banke/prodaj-devize/pregled", window.location.origin);
        url.searchParams.set("racunId", racunId);
        url.searchParams.set("iznosPara", String(iznosPara));
        const odgovor = await fetch(url.toString(), { cache: "no-store" });
        if (mojBroj !== brojacRef.current) return;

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
  }, [racunId, iznosPara, kljuc]);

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
