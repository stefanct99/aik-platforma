"use client";

import { useEffect, useRef } from "react";

// Polje "Poruka" (Mb4/Mb12/PhMb4/PhMb12) - visina prati sadržaj (CEO tekst vidljiv, bez unutrašnjeg
// skrola), i raste kako korisnik kuca. CSS min-height:150px + ovo pokriva i početnu vrednost (podrazumevana
// poruka je već višelinijska) i svaku izmenu.
export function useAutoResizeTextarea(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    function izracunajVisinu() {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }

    izracunajVisinu();

    // OdobriDesktop i OdobriTelefon su OBA uvek u DOM-u (prelom na 1280px je CSS media query, display:none
    // za skrivenu granu) - ako je ovo polje skriveno u trenutku montiranja, scrollHeight je tada 0 i visina
    // ostaje pogrešno zaglavljena na CSS min-height kad korisnik kasnije promeni širinu prozora preko
    // granice (bez pisanja, koje bi inače ponovo pokrenulo efekat preko zavisnosti "value"). ResizeObserver
    // ovde ponovo meri čim polje postane vidljivo/promeni veličinu.
    const posmatrac = new ResizeObserver(() => izracunajVisinu());
    posmatrac.observe(el);
    return () => posmatrac.disconnect();
  }, [value]);

  return ref;
}
