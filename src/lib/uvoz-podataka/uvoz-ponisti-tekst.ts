// Poništavanje uvoza podataka - tekst (ispravna srpska množina, "izostavi nule") i deljeni tipovi, BEZ
// ijednog uvoza koji dira Prisma. NAMERNO odvojeno od uvoz-ponisti.ts: PovezivanjeTab.tsx i
// PonistiUvozDialog.tsx su klijentske komponente koje uvoze OVE funkcije za prikaz - kad bi ih uvozile
// direktno iz uvoz-ponisti.ts (koji na vrhu uvozi "../prisma"), čitav taj modul (generisani Prisma klijent
// uključeno) bi završio u klijentskom snopu, što Turbopack ne ume da upakuje (greška: "the chunking
// context does not support external modules (request: node:module)") - otkriveno dok su e2e testovi
// padali na /podesavanja/povezivanje sa tačno tom Turbopack greškom.
import { formatDatumDugiGenitiv } from "../datum";

export type BrojStavki = { fakture: number; uplate: number; ponavljajuce: number };
export type GrupaRazloga = { razlog: string; broj: number };

export type KarticaUvozaPodataka = {
  importBatchId: string;
  datumZavrsetka: Date;
  brojFajlova: number;
  upisano: BrojStavki;
};

export type PregledPonistavanjaUvoza =
  | {
      ok: true;
      vecPonisteno: false;
      datumZavrsetka: Date;
      biceObrisano: BrojStavki;
      ostaje: GrupaRazloga[];
    }
  | { ok: true; vecPonisteno: true }
  | { ok: false; razlog: string };

export type RezultatPonistavanjaUvoza =
  | { ok: true; vecPonisteno: false; obrisano: BrojStavki; ostaloBrojStavki: BrojStavki }
  | { ok: true; vecPonisteno: true }
  | { ok: false; razlog: string };

function mnozinaSr(n: number, jedan: string, malo: string, mnogo: string): string {
  const n2 = Math.abs(n) % 100;
  const n1 = Math.abs(n) % 10;
  if (n2 >= 11 && n2 <= 14) return mnogo;
  if (n1 === 1) return jedan;
  if (n1 >= 2 && n1 <= 4) return malo;
  return mnogo;
}

function oblikFajl(n: number): string {
  return mnozinaSr(n, "fajla", "fajla", "fajlova"); // "iz" traži genitiv - jednina i "malo" se poklapaju.
}
function imenicaFaktura(n: number): string {
  return mnozinaSr(n, "faktura", "fakture", "faktura");
}
function imenicaUplata(n: number): string {
  return mnozinaSr(n, "uplata", "uplate", "uplata");
}
function imenicaPonavljajuca(n: number): string {
  return mnozinaSr(n, "ponavljajuća faktura", "ponavljajuće fakture", "ponavljajućih faktura");
}

function spojiListu(delovi: string[]): string {
  if (delovi.length === 0) return "";
  if (delovi.length === 1) return delovi[0];
  return `${delovi.slice(0, -1).join(", ")} i ${delovi[delovi.length - 1]}`;
}

function listaStavki(brojevi: BrojStavki): string[] {
  const delovi: string[] = [];
  if (brojevi.fakture > 0) delovi.push(`${brojevi.fakture} ${imenicaFaktura(brojevi.fakture)}`);
  if (brojevi.uplate > 0) delovi.push(`${brojevi.uplate} ${imenicaUplata(brojevi.uplate)}`);
  if (brojevi.ponavljajuce > 0) delovi.push(`${brojevi.ponavljajuce} ${imenicaPonavljajuca(brojevi.ponavljajuce)}`);
  return delovi;
}

// "22. decembra 2026." - formatDatumDugiGenitiv (datum.ts) namerno ne dodaje godinu (ostali pozivaoci je
// ne žele), ovde je dodajemo da bi "Uvoz od..." bio nedvosmislen i posle promene godine.
export function formatDatumUvoza(datumZavrsetka: Date): string {
  return `${formatDatumDugiGenitiv(datumZavrsetka)} ${datumZavrsetka.getFullYear()}.`;
}

// "Uvoz od 22. decembra 2026. iz 2 fajla" (kartica).
export function porukaUvozOd(datumZavrsetka: Date, brojFajlova: number): string {
  return `Uvoz od ${formatDatumUvoza(datumZavrsetka)} iz ${brojFajlova} ${oblikFajl(brojFajlova)}`;
}

// "Uvoz od 22. decembra 2026." (prozor potvrde - BEZ broja fajlova, ta rečenica se tu ne ponavlja).
export function porukaUvozOdKratko(datumZavrsetka: Date): string {
  return `Uvoz od ${formatDatumUvoza(datumZavrsetka)}`;
}

// "Obrisano: 3 fakture, 2 uplate i 1 ponavljajuća faktura." - izostavlja kategorije sa 0 (zadatak).
export function porukaObrisano(obrisano: BrojStavki): string {
  const delovi = listaStavki(obrisano);
  if (delovi.length === 0) return "Ništa nije obrisano - sve je već bilo izmenjeno posle uvoza.";
  return `Obrisano: ${spojiListu(delovi)}.`;
}

// "1 faktura je ostala, jer si je menjao posle uvoza." / množina "su ostale...ih" - sve tri imenice
// (faktura/uplata/ponavljajuća faktura) su ženskog roda, pa se slaganje ne razlikuje po kombinaciji
// kategorija. null kad ništa nije ostalo (ne prikazuje se druga rečenica - zadatak).
export function porukaOstalo(ostalo: BrojStavki): string | null {
  const ukupno = ostalo.fakture + ostalo.uplate + ostalo.ponavljajuce;
  if (ukupno === 0) return null;
  const lista = spojiListu(listaStavki(ostalo));
  if (ukupno === 1) return `${lista} je ostala, jer si je menjao posle uvoza.`;
  return `${lista} su ostale, jer si ih menjao posle uvoza.`;
}
