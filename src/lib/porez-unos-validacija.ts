// Validacija ručno unetih iznosa/računa/poziva za rešenje poreza - IZVUČENO iz /porez/unos/actions.ts
// (Korak 10e-12) da bi i "Primeni nove iznose" (PorNov, ekran /porez/novo-resenje) mogao da PONOVO
// pozove ISTU validaciju kao prvobitni unos, umesto da veruje "na reč" vrednostima iz nacrta (kolačića) -
// zadatak: "ništa ne verujemo klijentu: pri Primeni server ponovo validira iznose". Čista funkcija (bez
// baze), isti razlog odvajanja kao porez-resenje.ts.
import { parsirajIznosRucnogUnosa, STAVKE_RESENJA } from "./porez-resenje";
import type { IznosiPoVrsti, KontaktPoVrsti } from "./porez-resenje-db";
import { validirajPozivNaBroj, validirajRacunPrimaoca } from "./racun-primaoca";

// Isti obrazac kao /porez/unos/actions.ts i UnosIznosaForma.tsx (Korak 10c-1) - nazivi polja u formi.
export function imePoljaRacuna(vrsta: string): string {
  return `${vrsta}_racun`;
}
export function imePoljaPoziva(vrsta: string): string {
  return `${vrsta}_poziv`;
}

export type RezultatValidacijeUnosa =
  | { ok: true; iznosi: IznosiPoVrsti; kontakt: KontaktPoVrsti }
  | { ok: false; greske: Record<string, string> };

// "values" je isti oblik kao UnosIznosaStanje.values (ključ = vrsta za iznos, "<vrsta>_racun"/
// "<vrsta>_poziv" za kontakt) - isti ulaz bilo da dolazi direktno iz FormData (prvi unos) ili iz nacrta
// upisanog u kolačić (Korak 10e-12, PorNov).
export function validirajUnosIznosa(
  values: Record<string, string | undefined>,
): RezultatValidacijeUnosa {
  const greske: Record<string, string> = {};
  const iznosi = {} as IznosiPoVrsti;
  const kontakt = {} as KontaktPoVrsti;

  for (const stavka of STAVKE_RESENJA) {
    const sirovo = values[stavka.vrsta] ?? "";
    const rezultat = parsirajIznosRucnogUnosa(sirovo);
    if (!rezultat.ok) {
      greske[stavka.vrsta] = rezultat.greska;
    } else {
      iznosi[stavka.vrsta] = rezultat.iznosPara;
    }

    const sirovRacun = values[imePoljaRacuna(stavka.vrsta)] ?? "";
    const racunRezultat = validirajRacunPrimaoca(sirovRacun);
    if (!racunRezultat.ok) {
      greske[imePoljaRacuna(stavka.vrsta)] = racunRezultat.greska;
    }

    const sirovPoziv = values[imePoljaPoziva(stavka.vrsta)] ?? "";
    const pozivRezultat = validirajPozivNaBroj(sirovPoziv);
    if (!pozivRezultat.ok) {
      greske[imePoljaPoziva(stavka.vrsta)] = pozivRezultat.greska;
    }

    kontakt[stavka.vrsta] = {
      racun: racunRezultat.ok ? racunRezultat.cifre || null : null,
      poziv: pozivRezultat.ok ? pozivRezultat.vrednost || null : null,
    };
  }

  if (Object.keys(greske).length > 0) return { ok: false, greske };
  return { ok: true, iznosi, kontakt };
}
