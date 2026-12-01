// Tekst i odluke za ekran provere kad je pročitano samo jedno od dva rešenja (Korak 10e-7d). Čiste
// funkcije (bez React-a) - lako se testiraju jedinično, odvojeno od DodajResenjeForm.tsx ("use client").
import type { VrstaStavke } from "@/lib/porez-resenje";
import type { StanjePrikazaResenja } from "@/lib/resenje-potvrda-db";

export type Grupa = "porez" | "doprinosi";

const GRUPA_STAVKE: Record<VrstaStavke, Grupa> = {
  porez: "porez",
  pio: "doprinosi",
  zdravstveno: "doprinosi",
  nezaposlenost: "doprinosi",
};

// Kojoj grupi pripada stavka - koristi se da desna lista/levi dokument-panel znaju koji "čeka se" tekst
// ide uz koju stavku.
export function grupaStavke(vrsta: VrstaStavke): Grupa {
  return GRUPA_STAVKE[vrsta];
}

const NAZIV_GRUPE_DATIV: Record<Grupa, string> = {
  porez: "porezu",
  doprinosi: "doprinosima",
};

// Koja grupa FALI (treba se otpremiti) za dato stanjePrikaza - null ako ništa ne fali na ovaj način
// (zadatak tačka 5: "fali_porez"/"fali_doprinosi" su JEDINA dva stanja gde se nudi "Otpremi rešenje o
// ...", sve ostalo - "potpuno" ili "nepotpuno_drugo" - nema tu grupu).
export function grupaKojaFali(stanjePrikaza: StanjePrikazaResenja): Grupa | null {
  if (stanjePrikaza === "fali_porez") return "porez";
  if (stanjePrikaza === "fali_doprinosi") return "doprinosi";
  return null;
}

// Leva kartica (lista fajlova) - red koji fali: "Rešenje o porezu: čeka se" / "Rešenje o doprinosima:
// čeka se".
export function tekstCekaSeFajl(grupa: Grupa): string {
  return `Rešenje o ${NAZIV_GRUPE_DATIV[grupa]}: čeka se`;
}

// Desna lista ("Šta sam pročitao") - red stavke koja fali: "Čeka rešenje o porezu" / "... o doprinosima".
export function tekstCekaSeStavka(grupa: Grupa): string {
  return `Čeka rešenje o ${NAZIV_GRUPE_DATIV[grupa]}`;
}

// Primarno dugme kad fali TAČNO jedna grupa: "Otpremi rešenje o porezu" / "... o doprinosima".
export function tekstDugmetaOtpremi(grupa: Grupa): string {
  return `Otpremi rešenje o ${NAZIV_GRUPE_DATIV[grupa]}`;
}
