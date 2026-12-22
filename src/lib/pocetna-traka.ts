// "Traka sa brojevima" na Početnoj (Korak Početna v2, frejmovi Po1/Po2/PhPo1/PhPo2) - četiri kartice:
// Naplaćeno u 30 dana, Neplaćene fakture, Devizni prilivi, Rok za porez i doprinose. Čisto računanje nad
// već učitanim podacima (isti princip kao ostali pocetna-*.ts fajlovi) - page.tsx prosleđuje prihodi/
// fakture/pregled koje već učitava za druge kartice, bez novog upita.
import { efektivniStatus, type StatusFakture } from "./invoice-status";

const DAN_MS = 24 * 60 * 60 * 1000;

export type NaplacenoTraka = {
  iznosRsd: number;
  // Promena u odnosu na prethodnih 30 dana (null kad u prethodnom periodu nema ničega - procenat bi bio
  // beskonačan/nedefinisan, frejm nema primer za ovaj slučaj).
  promenaProcenat: number | null;
};

export function izracunajNaplacenoTraka(
  prihodi: { datumIso: string; iznosRsd: number | null }[],
  danas: Date,
): NaplacenoTraka {
  const pre30Dana = new Date(danas.getTime() - 30 * DAN_MS);
  const pre60Dana = new Date(danas.getTime() - 60 * DAN_MS);
  let poslednjih30 = 0;
  let prethodnih30 = 0;
  for (const p of prihodi) {
    if (p.iznosRsd === null) continue;
    const datum = new Date(p.datumIso);
    if (datum > danas) continue;
    if (datum >= pre30Dana) poslednjih30 += p.iznosRsd;
    else if (datum >= pre60Dana) prethodnih30 += p.iznosRsd;
  }
  const promenaProcenat = prethodnih30 > 0 ? ((poslednjih30 - prethodnih30) / prethodnih30) * 100 : null;
  return { iznosRsd: poslednjih30, promenaProcenat };
}

export type NeplaceneFaktureTraka = { brojUkupno: number; brojKasni: number };

export function izracunajNeplaceneFaktureTraka(
  fakture: { status: string; issueDate: Date; dueDays: number }[],
  danas: Date,
): NeplaceneFaktureTraka {
  let brojUkupno = 0;
  let brojKasni = 0;
  for (const f of fakture) {
    const stanje = efektivniStatus(f.status as StatusFakture, f.issueDate, f.dueDays, danas);
    if (stanje === "poslata" || stanje === "kasni") {
      brojUkupno += 1;
      if (stanje === "kasni") brojKasni += 1;
    }
  }
  return { brojUkupno, brojKasni };
}

export type DevizniPriliviTraka = { valuta: string; iznos: number } | null;

// Devizni prilivi primljeni u poslednjih 30 dana, zbirno PO VALUTI - frejm (Po1) prikazuje samo JEDNU
// valutu i iznos ("3.480 EUR"), zato se ovde uzima valuta sa najvećim zbirom (razumna pretpostavka,
// navedena u izveštaju: ne postoji u bazi polje koje razlikuje "već prodate" od "neprodatih" deviznih
// priliva - kartica je zbirni pregled priliva poslednjih 30 dana, ne tačno stanje deviznog računa).
export function izracunajDevizniPriliviTraka(
  prihodi: { datumIso: string; valuta: string; vrsta: "devizni" | "dinarski"; iznos: number }[],
  danas: Date,
): DevizniPriliviTraka {
  const pre30Dana = new Date(danas.getTime() - 30 * DAN_MS);
  const poValuti = new Map<string, number>();
  for (const p of prihodi) {
    if (p.vrsta !== "devizni") continue;
    const datum = new Date(p.datumIso);
    if (datum > danas || datum < pre30Dana) continue;
    poValuti.set(p.valuta, (poValuti.get(p.valuta) ?? 0) + p.iznos);
  }
  let najbolja: DevizniPriliviTraka = null;
  for (const [valuta, iznos] of poValuti) {
    if (!najbolja || iznos > najbolja.iznos) najbolja = { valuta, iznos };
  }
  return najbolja;
}

export type RokZaPorezTraka = { rok: Date; danaDoRoka: number } | null;

export function izracunajRokZaPorezTraka(sledeceUplate: { rok: Date }[], danas: Date): RokZaPorezTraka {
  if (sledeceUplate.length === 0) return null;
  const rok = sledeceUplate[0].rok;
  const danaDoRoka = Math.round((rok.getTime() - danas.getTime()) / DAN_MS);
  return { rok, danaDoRoka };
}
