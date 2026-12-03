// "Novo rešenje za {godina}." (Korak 10e-12, PorNov) - čiste funkcije (bez baze), isti razlog odvajanja
// kao porez-resenje.ts/porez-resenje-db.ts. Ekran se prikazuje kad firma otpremi/unese rešenje za godinu
// NOVIJU od najnovije već sačuvane (zadatak tačka "Ponašanje") - jePrikaziPorNov je TA odluka, deljena
// između servera (zaštita rute, dodaj-resenje/actions.ts, unos/actions.ts) i ničega više (klijent je
// nikad sam ne donosi).
import { formatNovacPuno } from "./money";
import { STAVKE_RESENJA, type VrstaStavke } from "./porez-resenje";
import type { IznosiPoVrsti } from "./porez-resenje-db";

// najnovijaGodina je null kad firma NEMA nijedno sačuvano rešenje - taj slučaj je PorOk (Korak 10e-11),
// ne PorNov (zadatak: "Ista ili starija godina ostaju kako su danas", firma bez ičega NIJE "starija
// godina", ali i dalje nije PorNov - jednostavnije je ovde prepustiti jeNovijaGodina da to prirodno vrati
// false kad je najnovijaGodina null, pa PRVO rešenje nikad ne pokrene ovaj ekran).
export function jePrikaziPorNov(novaGodina: number, najnovijaGodina: number | null): boolean {
  return najnovijaGodina !== null && novaGodina > najnovijaGodina;
}

export type Znacka = "veci" | "manji" | "isti";

export function izracunajZnacku(ukupnoRazlikaPara: number): Znacka {
  if (ukupnoRazlikaPara > 0) return "veci";
  if (ukupnoRazlikaPara < 0) return "manji";
  return "isti";
}

export type StavkaPoredjenja = {
  vrsta: VrstaStavke;
  naziv: string;
  staroPara: number;
  novoPara: number;
  razlikaPara: number;
};

export type PoredjenjeIznosa = {
  stavke: StavkaPoredjenja[];
  ukupnoStaroPara: number;
  ukupnoNovoPara: number;
  ukupnoRazlikaPara: number;
  znacka: Znacka;
};

// "Do sada" (staro) i "Novo" dolaze već u para (najmanja jedinica) - razlika je zato UVEK tačan ceo broj,
// bez zaokruživanja (zadatak tačka "testovi: zaokruživanje na dve decimale" se odnosi na PRIKAZ, videti
// formatRazlikaNovca ispod - formatNovacPuno već deli na 100 i zaokružuje na dve decimale za prikaz).
export function izracunajPoredjenje(staro: IznosiPoVrsti, novo: IznosiPoVrsti): PoredjenjeIznosa {
  const stavke: StavkaPoredjenja[] = STAVKE_RESENJA.map((s) => {
    const staroPara = staro[s.vrsta];
    const novoPara = novo[s.vrsta];
    return { vrsta: s.vrsta, naziv: s.naziv, staroPara, novoPara, razlikaPara: novoPara - staroPara };
  });
  const ukupnoStaroPara = stavke.reduce((zbir, s) => zbir + s.staroPara, 0);
  const ukupnoNovoPara = stavke.reduce((zbir, s) => zbir + s.novoPara, 0);
  const ukupnoRazlikaPara = ukupnoNovoPara - ukupnoStaroPara;
  return {
    stavke,
    ukupnoStaroPara,
    ukupnoNovoPara,
    ukupnoRazlikaPara,
    znacka: izracunajZnacku(ukupnoRazlikaPara),
  };
}

// Razlika sa znakom ("+180,00" / "-180,00" / "0,00") - kompozicija nad formatNovacPuno (ne duplira
// deljenje na 100 ni srpski format), samo dodaje "+" za pozitivnu vrednost (formatNovacPuno/toLocaleString
// već ispisuje "-" za negativnu, "0,00" bez znaka za nulu - zadatak tačka "uz znak").
export function formatRazlikaNovca(razlikaPara: number, valuta: string): string {
  const baza = formatNovacPuno(Math.abs(razlikaPara), valuta);
  if (razlikaPara > 0) return `+${baza}`;
  if (razlikaPara < 0) return `-${baza}`;
  return baza;
}
