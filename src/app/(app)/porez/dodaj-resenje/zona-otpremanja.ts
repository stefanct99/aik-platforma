// Logika stanja zone za otpremanje DRUGOG rešenja, na istom ekranu (Korak 10e-7f) - čista funkcija (bez
// React-a), lako se testira odvojeno od DodajResenjeForm.tsx ("use client"). Zona ima tri stanja: "ceka"
// (spremna za klik/prevlačenje), "cita" (fajl se otprema i čita, dugme onemogućeno) i "greska" (poruka u
// istom redu, korisnik odmah može ponovo). Kad čitanje uspe, već pročitano rešenje i desna strana ostaju
// potpuno netaknuti - DodajResenjeForm.tsx samo ažurira pregled (isti klijentski state), ne resetuje
// ekran.
import type { RezultatOtpremanjaICitanja } from "@/lib/resenje-citanje-db";

export type StanjeZoneDrugogResenja = { tip: "ceka" } | { tip: "cita" } | { tip: "greska"; poruka: string };

// "Pogrešna firma" ovde NE prikazuje celu Rez5 karticu (desna strana ostaje, zadatak tačka 6) - kratka
// poruka u zoni, tekst preuzet od postojećeg naslova te kartice (EkranPogresnaFirma).
export const PORUKA_POGRESNA_FIRMA_U_ZONI = "Ovo rešenje nije za tvoju firmu.";

export type ProcitanoDrugoResenje = Extract<RezultatOtpremanjaICitanja, { tip: "procitano" }>;

export type IshodDrugogOtpremanja =
  | { stanje: { tip: "ceka" }; procitano: ProcitanoDrugoResenje }
  | { stanje: { tip: "greska"; poruka: string }; procitano?: undefined };

export function ishodDrugogOtpremanja(rezultat: RezultatOtpremanjaICitanja): IshodDrugogOtpremanja {
  if (rezultat.tip === "procitano") {
    return { stanje: { tip: "ceka" }, procitano: rezultat };
  }
  if (rezultat.tip === "pogresna_firma") {
    return { stanje: { tip: "greska", poruka: PORUKA_POGRESNA_FIRMA_U_ZONI } };
  }
  // "greska" (nevalidan fajl, nečitljivo, limit, dokument koji nije rešenje) - tekst je VEĆ tačan i
  // potpun (resenje-citanje-db.ts/tax-document-upload-db.ts/resenje-citanje.ts), prikazuje se nepromenjen.
  return { stanje: { tip: "greska", poruka: rezultat.razlog } };
}
