// AI knjigovođa, Korak 3 od 3 (ekran) - mapira interni naziv alata (src/lib/ai-alati/*.ts `name`) u naziv
// za prikaz u sivoj oznaci (chip) iznad odgovora. Interni naziv se NIKAD ne prikazuje korisniku (zadatak,
// tačka 2) - ako alat nije u mapi (teorijski ne treba da se desi, zatvorena lista u ai-knjigovodja.ts),
// vraća sam interni naziv kao razumnu rezervu umesto da baci grešku usred prikaza razgovora.
const NAZIVI_ALATA: Record<string, string> = {
  limit_pausalca: "Limit za paušalce",
  prihodi_pregled: "Knjiga prihoda",
  top_klijenti: "Klijenti",
  fakture_lista: "Fakture",
  rokovi_i_porez: "Rokovi i porez",
  mejlovi_banke: "Mejlovi banke",
  kursevi: "Kursevi",
};

export function nazivAlataZaPrikaz(interniNaziv: string): string {
  return NAZIVI_ALATA[interniNaziv] ?? interniNaziv;
}
