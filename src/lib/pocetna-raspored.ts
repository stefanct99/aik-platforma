// Raspored sekcija Početne (Korak Početna v2, panel "Prilagodi početnu", frejmovi Pz1/Pz2/PhPz1/PhPz2) -
// čisto odlučivanje o redosledu/vidljivosti, bez baze (ta je u pocetna-raspored-db.ts). Osam sekcija tačno
// kao u panelu (redosled odozgo nadole): veliki prikaz "Prihod i limit", "Šta čeka tebe", četiri kartice
// trake ("Traka sa brojevima" u panelu), "Poslednje uplate", "Prihod po klijentu". Baner limita (80/90%) i
// "Počni ovde" NISU ovde - uvek se prikazuju, ne mogu da se sakriju (zadatak, tačka 4).
export type IdSekcijePocetne =
  | "prihod-limit"
  | "ceka-tebe"
  | "traka-naplaceno"
  | "traka-neplacene"
  | "traka-devizni"
  | "traka-rok-porez"
  | "poslednje-uplate"
  | "prihod-po-klijentu";

export type SekcijaRasporeda = { id: IdSekcijePocetne; prikazano: boolean };

export const POCETNA_SEKCIJE_PODRAZUMEVANO: IdSekcijePocetne[] = [
  "prihod-limit",
  "ceka-tebe",
  "traka-naplaceno",
  "traka-neplacene",
  "traka-devizni",
  "traka-rok-porez",
  "poslednje-uplate",
  "prihod-po-klijentu",
];

export function podrazumevaniRaspored(): SekcijaRasporeda[] {
  return POCETNA_SEKCIJE_PODRAZUMEVANO.map((id) => ({ id, prikazano: true }));
}

function jeValidanId(id: unknown): id is IdSekcijePocetne {
  return typeof id === "string" && (POCETNA_SEKCIJE_PODRAZUMEVANO as string[]).includes(id);
}

// Čita sačuvanu vrednost (JSON kolona, PocetnaRaspored.sekcije - može biti bilo šta ako je neko ručno
// menjao bazu) i vraća VALIDAN raspored: nepoznati/duplirani id-jevi se odbacuju, a sekcija koje NEDOSTAJE
// (npr. dodata posle korisnikovog poslednjeg čuvanja) se DODAJE na kraj, uključena - da nova sekcija nikad
// ne nestane ćutke korisnicima koji su već sačuvali raspored pre nego što je uvedena.
export function ucitajIzSacuvanog(sacuvano: unknown): SekcijaRasporeda[] {
  const vidjeni = new Set<IdSekcijePocetne>();
  const rezultat: SekcijaRasporeda[] = [];
  if (Array.isArray(sacuvano)) {
    for (const red of sacuvano) {
      if (red && typeof red === "object" && jeValidanId((red as { id?: unknown }).id)) {
        const id = (red as { id: IdSekcijePocetne }).id;
        if (vidjeni.has(id)) continue;
        vidjeni.add(id);
        const prikazano = (red as { prikazano?: unknown }).prikazano;
        rezultat.push({ id, prikazano: prikazano !== false });
      }
    }
  }
  for (const id of POCETNA_SEKCIJE_PODRAZUMEVANO) {
    if (!vidjeni.has(id)) rezultat.push({ id, prikazano: true });
  }
  return rezultat;
}

export function jeSekcijaVidljiva(raspored: SekcijaRasporeda[], id: IdSekcijePocetne): boolean {
  return raspored.find((s) => s.id === id)?.prikazano ?? true;
}

// "Traka sa brojevima" (4 kartice) - zasebno uključive/isključive i proizvoljno poredive MEĐU SOBOM
// (zadatak: "pojedinačne kartice trake moraju moći posebno da se uključe i isključe"), ali uvek
// prikazane zajedno kao jedan red kad god je bar jedna od njih vidljiva (Sadrzaj.tsx).
export function jeTrakaSekcija(id: IdSekcijePocetne): boolean {
  return id.startsWith("traka-");
}

// Redosled VIDLJIVIH kartica trake za prikaz (redosled kakav je u rasporedu - prevlačenje/tastatura u
// panelu menjaju ovaj isti niz). Prazan niz znači "nema nijedne vidljive trake kartice" - traka red se
// tada uopšte ne prikazuje (Sadrzaj.tsx), bez praznog prostora.
export function sekcijeTrakeZaPrikaz(raspored: SekcijaRasporeda[]): IdSekcijePocetne[] {
  return raspored.filter((s) => s.prikazano && jeTrakaSekcija(s.id)).map((s) => s.id);
}

// Novi redosled posle prevlačenja (indeksi u NEFILTRIRANOM nizu raspored - panel prikazuje sve sekcije,
// uključene i isključene, pa prevlačenje radi nad celim nizom).
export function premestiSekciju(raspored: SekcijaRasporeda[], odIndeksa: number, naIndeks: number): SekcijaRasporeda[] {
  if (odIndeksa === naIndeks || odIndeksa < 0 || odIndeksa >= raspored.length) return raspored;
  const naIndeksOgranicen = Math.max(0, Math.min(naIndeks, raspored.length - 1));
  const kopija = raspored.slice();
  const [izvadjena] = kopija.splice(odIndeksa, 1);
  kopija.splice(naIndeksOgranicen, 0, izvadjena);
  return kopija;
}
