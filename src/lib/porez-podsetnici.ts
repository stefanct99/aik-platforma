// Logika podsetnika za rok poreza u zvoncu (Korak 10e-13) - čista funkcija (bez baze), isti obrazac
// kao porez-rokovi.ts. Specifikacija (8.10, 7.11/Kl7) traži TRI podsetnika za rok prema državi ("7 dana
// ranije", "3 dana ranije", "na dan roka") - ne "dan pre" kako je zadatak prvobitno predložio kao
// podrazumevano (ta vrednost je važila SAMO ako je specifikacija tiha, a nije - vidi izveštaj).
// "danas"/"rok" se poredi po KALENDARSKOM danu (lokalno vreme), isti obrazac kao jeRokProsao
// (porez-rokovi.ts) - ne po tačnom trenutku, da vreme otvaranja aplikacije u toku dana ne menja rezultat.
import { formatNovacPuno } from "./money";

export type VrstaPodsetnika = "sedam_dana" | "tri_dana" | "na_dan";

// brojKalendarskihDana - rok minus danas, u celim kalendarskim danima (može biti negativan ako je rok
// već prošao).
function brojKalendarskihDana(rok: Date, danas: Date): number {
  const rokPocetak = new Date(rok.getFullYear(), rok.getMonth(), rok.getDate()).getTime();
  const danasPocetak = new Date(danas.getFullYear(), danas.getMonth(), danas.getDate()).getTime();
  return Math.round((rokPocetak - danasPocetak) / (24 * 60 * 60 * 1000));
}

// Tačan broj dana (ne "prozor") - ako aplikacija nije otvorena baš tog dana, taj konkretan podsetnik se
// ne pravi (budući zakazani posao, isti ovaj poziv, to rešava - zadatak, komentar u obavestenja-db.ts).
export function vrstaPodsetnikaZaRok(rok: Date, danas: Date): VrstaPodsetnika | null {
  const dani = brojKalendarskihDana(rok, danas);
  if (dani === 7) return "sedam_dana";
  if (dani === 3) return "tri_dana";
  if (dani === 0) return "na_dan";
  return null;
}

const NASLOV_PODSETNIKA: Record<VrstaPodsetnika, string> = {
  sedam_dana: "Rok za akontaciju je za 7 dana",
  tri_dana: "Rok za akontaciju je za 3 dana",
  na_dan: "Rok za akontaciju je danas",
};

export function naslovPodsetnika(vrsta: VrstaPodsetnika): string {
  return NASLOV_PODSETNIKA[vrsta];
}

// "Akontacija za {mesec}, {iznos} din." - iznos u srpskom formatu, bez simbola valute (dodat je fiksno
// u tekstu), isti obrazac (replace(" din", "")) kao NovoResenjeEkran.tsx/bezDin.
export function tekstPodsetnika(mesecUsluge: string, ukupnoPara: number): string {
  const iznos = formatNovacPuno(ukupnoPara, "RSD").replace(" din", "");
  return `Akontacija za ${mesecUsluge}, ${iznos} din.`;
}
