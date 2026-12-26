// AI knjigovođa, Korak 1 od 3 - registar alata. `DEFINICIJE_ALATA` je lista za slanje modelu (Anthropic
// Messages `tools` parametar, budući korak - ovaj korak je bez ikakvog poziva Claude API-ja).
// `izvrsiAlat` je JEDINO mesto koje stvarno poziva alat: proverava da ime postoji i hvata SVAKU grešku
// (i onu koju sam alat propusti da uhvati) - nikad ne vraća stack trace ni sirovu poruku baze, uvek
// RezultatAlata sa bezbednom, generičkom porukom na srpskom.
import * as limitPausalca from "./limit-pausalca";
import * as prihodiPregled from "./prihodi-pregled";
import * as topKlijenti from "./top-klijenti";
import * as faktureLista from "./fakture-lista";
import * as rokoviIPorez from "./rokovi-i-porez";
import * as mejloviBanke from "./mejlovi-banke";
import * as kursevi from "./kursevi";
import type { DefinicijaIzvrsivogAlata, KontekstAlata, RezultatAlata } from "./tipovi";

const ALATI: DefinicijaIzvrsivogAlata[] = [
  limitPausalca,
  prihodiPregled,
  topKlijenti,
  faktureLista,
  rokoviIPorez,
  mejloviBanke,
  kursevi,
];

const PO_IMENU = new Map(ALATI.map((a) => [a.definicija.name, a]));

export const DEFINICIJE_ALATA = ALATI.map((a) => a.definicija);

export async function izvrsiAlat(ime: string, ulaz: unknown, kontekst: KontekstAlata): Promise<RezultatAlata> {
  const alat = PO_IMENU.get(ime);
  if (!alat) return { ok: false, poruka: "Nepoznat alat." };

  try {
    return await alat.izvrsi(ulaz, kontekst);
  } catch (greska) {
    // Namerno BEZ detalja greške u povratnoj vrednosti (zadatak: "hvata greške i vraća bezbednu poruku,
    // nikad stack trace") - stvarni razlog (DB konekcija, neočekivan oblik podataka...) ide SAMO u server
    // log, ne modelu.
    console.error(`AI alat '${ime}' je pukao:`, greska);
    return { ok: false, poruka: "Alat trenutno nije dostupan. Pokušaj ponovo malo kasnije." };
  }
}
