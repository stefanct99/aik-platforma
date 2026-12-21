// Pozdrav i rečenica stanja (Početna, spec 7.2, frejmovi Poc1/Poc2/Dash4_*): "Dobro jutro, Petre" + "Jedna
// stvar čeka tebe. Rok za plaćanje je sutra." ili "Sve je pod kontrolom. Plaćanje poreza ide automatski
// iz banke." itd. Logika je prepisana iz referenca/prototip/js/pocetna.js (GreetingBanner) - SA JEDNIM
// razrešenim neslaganjem (prijavljeno u izveštaju): prototip broji "stvari koje čekaju" iz ISTE liste kao
// kartica "Čeka tebe" (uključujući mejlove banke), ali frejm Dash4_ima pokazuje suprotno - kartica "Čeka
// tebe" ima 2 stavke (ista 2 kao Dash4_auto, koja NEMA hitan rok), a rečenica ipak kaže "Jedna stvar čeka
// tebe. Rok za plaćanje je sutra." - dakle rečenica NE zavisi od mejlova banke, samo od rokova (kasne
// fakture + dospeli/skori poreski rok kad je plaćanje ručno). Frejm pobeđuje.
export function pozdravPoDobuDana(sat: number): "Dobro jutro" | "Dobar dan" | "Dobro veče" {
  if (sat < 11) return "Dobro jutro";
  if (sat < 18) return "Dobar dan";
  return "Dobro veče";
}

// "Uskoro" za potrebe rečenice stanja - nema frejma ni spec vrednosti za tačnu granicu (frejmovi pokrivaju
// samo "sutra" i "bez hitnog roka"), 7 dana je razumna pretpostavka (nedelja dana unapred), navedeno u
// izveštaju.
const DANA_UNAPRED_HITNO = 7;

export type HitanRok = { rok: Date };

export type UlazRecenice = {
  allDone: boolean;
  // Važi samo kad !allDone (src/lib/pocetna-pocni-ovde.ts nedostajeSamoResenje).
  nedostajeSamoResenje: boolean;
  // allDone && postoji poreska odluka && nacin placanja je "trajni_nalog".
  nacinPlacanjaAuto: boolean;
  limitProcenat: number;
  // Kasne fakture + (ako je placanje rucno) sledeci neplaceni poreski rok, samo ako je u prozoru od
  // DANA_UNAPRED_HITNO ili je vec prosao - src/lib/porez-rokovi.ts jeRokProsao koristi isto poredjenje po
  // kalendarskom danu.
  hitniRokovi: HitanRok[];
  danas: Date;
};

export type RecenicaStanja = { tekst: string; upozorenje: boolean };

export function izaberiRecenicuStanja(ulaz: UlazRecenice): RecenicaStanja {
  if (!ulaz.allDone) {
    return {
      tekst: ulaz.nedostajeSamoResenje
        ? "Još samo rešenje Poreske uprave i sve je spremno."
        : "Nalog je spreman. Još par koraka i krećem da radim umesto tebe.",
      upozorenje: true,
    };
  }

  if (ulaz.nacinPlacanjaAuto && ulaz.limitProcenat >= 80) {
    return {
      tekst: "Prihod je blizu limita za paušalce. Plaćanje poreza ide automatski iz banke.",
      upozorenje: true,
    };
  }
  if (ulaz.nacinPlacanjaAuto) {
    return { tekst: "Sve je pod kontrolom. Plaćanje poreza ide automatski iz banke.", upozorenje: false };
  }

  if (ulaz.hitniRokovi.length === 0) {
    return { tekst: "Sve je pod kontrolom.", upozorenje: false };
  }
  if (ulaz.hitniRokovi.length === 1) {
    return {
      tekst: `Jedna stvar čeka tebe. ${frazaRoka(ulaz.hitniRokovi[0].rok, ulaz.danas)}`,
      upozorenje: true,
    };
  }
  return { tekst: `${ulaz.hitniRokovi.length} stvari čekaju tebe.`, upozorenje: true };
}

function pocetakDana(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function frazaRoka(rok: Date, danas: Date): string {
  const danaRazlike = Math.round(
    (pocetakDana(rok).getTime() - pocetakDana(danas).getTime()) / (24 * 60 * 60 * 1000),
  );
  if (danaRazlike < 0) return "Kasni.";
  if (danaRazlike === 0) return "Rok za plaćanje je danas.";
  if (danaRazlike === 1) return "Rok za plaćanje je sutra.";
  return `Rok za plaćanje je za ${danaRazlike} dana.`;
}

export function jeRokHitan(rok: Date, danas: Date): boolean {
  const danaRazlike = Math.round(
    (pocetakDana(rok).getTime() - pocetakDana(danas).getTime()) / (24 * 60 * 60 * 1000),
  );
  return danaRazlike <= DANA_UNAPRED_HITNO;
}
