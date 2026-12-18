// Mejlovi banke, Korak 9i-2 ("Prodaj devize", Mb27-30/PhMb27-30) - čista logika (bez baze, bez React-a) za
// SAMOSTALNU prodaju deviza: nije vezana za konkretan priliv (zadatak tačka 2), korisnik bira devizni
// račun i upisuje bilo koji iznos veći od nule (app ne vidi stanje računa). Testirano u
// prodaja-deviza.test.ts.
import { validirajIznosProdaje } from "./mejl-banke-odobri";
import { formatNovacPunoKod } from "./money";

// Isti grubi nivo stroogosti kao validirajOdobrenje (mejl-banke-odobri.ts) - "sadrži @", ne pun RFC regeks.
export function jeIspravnaAdresa(adresa: string): boolean {
  const trim = adresa.trim();
  return trim.length > 0 && trim.includes("@");
}

export type GreskeProdajeDeviza = {
  racun?: string;
  iznos?: string;
  adresa?: string;
};

// Validacija forme "Prodaj devize" (Mb27, zadatak tačka 2) - sve tri greške su nezavisne (ne prekida se na
// prvoj), isti stil kao validirajOdobrenje.
export function validirajProdajuDeviza(ulaz: { racunId: string; iznos: number; adresa: string }): GreskeProdajeDeviza {
  const greske: GreskeProdajeDeviza = {};
  if (!ulaz.racunId.trim()) greske.racun = "Izaberi devizni račun.";
  const greskaIznosa = validirajIznosProdaje(ulaz.iznos, null);
  if (greskaIznosa) greske.iznos = greskaIznosa;
  if (!jeIspravnaAdresa(ulaz.adresa)) greske.adresa = "Upiši ispravnu adresu pre slanja.";
  return greske;
}

// Podrazumevani naslov/poruka (Mb27 okvir, zadatak tačka 2) - za razliku od odgovora na konkretan priliv
// (podrazumevaniNaslov/podrazumevanaPoruka, mejl-banke-odobri.ts) ovo NIJE odgovor ("Re: ..."), nego nov
// mejl - zato fiksan tekst, bez interpolacije iznosa/naslova mejla banke (nema mejla banke za ovaj tok).
export function podrazumevaniNaslovZahteva(): string {
  return "Zahtev za prodaju deviza";
}

export function podrazumevanaPorukaZahteva(ownerName: string): string {
  return `Pozdrav,\n\nu prilogu šaljem zahtev za prodaju deviza.\n\nSrdačan pozdrav,\n${ownerName}`;
}

// Potvrda posle slanja (Mb28, zadatak tačka 2 - "Zahtev za prodaju deviza je poslat banci").
export function tekstPotvrdeProdaje(iznos: number, valuta: string): string {
  return `Tražim prodaju ${formatNovacPunoKod(iznos, valuta)} sa deviznog računa ${valuta}. Dinare banka uplaćuje na tvoj tekući račun.`;
}

// Maskiranje IBAN-a za prikaz u listi računa (Mb27: "Devizni račun •••• 3456 78") - ISTA ideja kao
// maskirajBrojRacuna (mejl-banke-dokumenti.ts), ali za IBAN format (bez crtica) - zadnjih 6 cifara u
// grupama 4+2, ostatak maskiran fiksnim brojem tačaka (ne otkriva dužinu stvarnog IBAN-a).
export function maskirajIban(iban: string): string {
  const ociscen = iban.replace(/\s+/g, "");
  if (ociscen.length <= 6) return `•••• ${ociscen}`;
  const zadnjih = ociscen.slice(-6);
  return `•••• ${zadnjih.slice(0, 4)} ${zadnjih.slice(4)}`;
}
