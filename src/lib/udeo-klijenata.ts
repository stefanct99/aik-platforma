// Udeo klijenata u prihodu (Korak 9g, test samostalnosti - 70% je jedan od 9 kriterijuma). Čista funkcija
// (bez baze) - isti klizni prozor od 365 dana kao Limit za paušalce (pre365Dana iz pausalni-limit.ts, da
// se dva prikaza na Knjizi prihoda ne razilaze).
import { pre365Dana } from "./pausalni-limit";

export const PRAG_SAMOSTALNOSTI = 70;
const BROJ_PRIKAZANIH_KLIJENATA = 3;

export type UdeoKlijentaRed = {
  klijentId: string;
  klijentIme: string;
  iznos: number; // RSD protivvrednost, najmanja jedinica (para)
  udeo: number; // 0-100, zaokruženo na jednu decimalu
};

export type UdeoKlijenataRezultat = {
  ukupno: number;
  // SVI klijenti sa bar jednom računatom uplatom, opadajuće po iznosu.
  klijenti: UdeoKlijentaRed[];
};

// Isključeno (isto kao Limit za paušalce + razlog "nema čime da se sabere po klijentu"): uplate bez
// upisanog kursa (iznosRsd null) i uplate bez klijenta/fakture ("Nepoznat pošiljalac", klijentId null).
export function izracunajUdeoKlijenata(
  uplate: { datum: Date; iznosRsd: number | null; klijentId: string | null; klijentIme: string | null }[],
  danas: Date,
): UdeoKlijenataRezultat {
  const granica = pre365Dana(danas);
  const mapa = new Map<string, { klijentIme: string; iznos: number }>();
  let ukupno = 0;

  for (const u of uplate) {
    if (u.iznosRsd == null || u.klijentId == null) continue;
    if (u.datum < granica || u.datum > danas) continue;
    ukupno += u.iznosRsd;
    const postojeci = mapa.get(u.klijentId);
    if (postojeci) postojeci.iznos += u.iznosRsd;
    else mapa.set(u.klijentId, { klijentIme: u.klijentIme ?? "–", iznos: u.iznosRsd });
  }

  const klijenti = Array.from(mapa.entries())
    .map(([klijentId, v]) => ({
      klijentId,
      klijentIme: v.klijentIme,
      iznos: v.iznos,
      udeo: ukupno > 0 ? Math.round((v.iznos / ukupno) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.iznos - a.iznos);

  return { ukupno, klijenti };
}

export type RedPrikazaUdela = {
  // null SAMO za sabrani red "Ostali klijenti (N)" (nije pojedinačan klijent).
  klijentId: string | null;
  naziv: string;
  iznos: number;
  udeo: number;
  prekoPraga: boolean;
};

// Prikaz u kartici (Kp11/Kp12, PhKp11/PhKp12): 3 najveća klijenta + "Ostali klijenti (N)" sa zbirom
// ostalih, SAMO ako ih ima više od 3 (zadatak: "ako su ukupno 3 ili manje klijenata, nema reda Ostali").
export function redoviZaPrikazUdela(rezultat: UdeoKlijenataRezultat): RedPrikazaUdela[] {
  const { klijenti, ukupno } = rezultat;
  const najveci: RedPrikazaUdela[] = klijenti.slice(0, BROJ_PRIKAZANIH_KLIJENATA).map((k) => ({
    klijentId: k.klijentId,
    naziv: k.klijentIme,
    iznos: k.iznos,
    udeo: k.udeo,
    prekoPraga: k.udeo >= PRAG_SAMOSTALNOSTI,
  }));

  const ostali = klijenti.slice(BROJ_PRIKAZANIH_KLIJENATA);
  if (ostali.length === 0) return najveci;

  const ostaliIznos = ostali.reduce((zbir, k) => zbir + k.iznos, 0);
  const ostaliUdeo = ukupno > 0 ? Math.round((ostaliIznos / ukupno) * 1000) / 10 : 0;

  return [
    ...najveci,
    {
      klijentId: null,
      naziv: `Ostali klijenti (${ostali.length})`,
      iznos: ostaliIznos,
      udeo: ostaliUdeo,
      prekoPraga: false,
    },
  ];
}

// Klijent preko praga (baner, Kp12) - u praksi najviše jedan (zadatak: 70%+70% > 100%, nemoguće), ali
// funkcija eksplicitno vraća SAMO najvećeg ako bi ih teorijski bilo više (baner ne podržava više od jednog).
export function klijentPrekoPraga(rezultat: UdeoKlijenataRezultat): UdeoKlijentaRed | null {
  return rezultat.klijenti.find((k) => k.udeo >= PRAG_SAMOSTALNOSTI) ?? null;
}
