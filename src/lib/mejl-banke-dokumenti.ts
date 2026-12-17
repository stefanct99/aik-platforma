// Mejlovi banke, Korak 3 ("PDF dokumenta") - čista logika (bez baze, bez React-a) za dva dokumenta koja se
// prilažu uz odgovor banci: "Raspored priliva" (Mb4, desni papir) i "Nalog za prodaju deviza" (Mb12, desni
// papir). Generator funkcije primaju SVE podatke kao eksplicitne parametre (zadatak) - ništa se ne čita
// implicitno ovde; prikupljanje stvarnih podataka (firma, računi, mejl banke) je posao pozivača
// (src/app/mejlovi-banke/[id]/dokument/[vrsta]/route.ts).
//
// "Nije uneto" (zadatak - "ništa unapred, ne izmišljaj"): kad podatak ne postoji, polje dobija ovaj
// doslovan tekst umesto izmišljene vrednosti. Posebno: "Osnov priliva" i "Šifra osnova" NEMAJU danas
// NIKAKAV izvor u projektu (provereno - videti izveštaj Koraka "Mejlovi banke 3": nema takvog polja ni na
// Invoice/Income/Client modelu, ni u referenca/specifikacije/PLATFORMA_SPECIFIKACIJA.md osim kao naziv u
// opisu dokumenta, ni u referenca/prototip) - zato su OBAVEZNO "Nije uneto" dok se ne odluči odakle dolaze.
export const NIJE_UNETO = "Nije uneto";

import { formatDatumSrpski } from "./datum";
import { formatNovacBrojSrpski, formatNovacPunoKod } from "./money";

// Transliteracija bez dijakritika (š/č/ć/ž/đ -> ASCII) - bankarski nalozi (Nalogodavac) se pišu u čistom
// latiničnom ASCII-ju, isto kao SWIFT/IBAN nalozi uopšte (nema utvrđene funkcije za to u projektu, provereno
// - cirilica.ts radi SAMO ćirilica->latinica, NE skida dijakritike). Mapiranje je PRE velikih/malih slova
// (npr. "đ"->"dj", "Đ"->"Dj") - UKUPNO ime se onda uppercase-uje u nalogodavacPrikaz, tako da "Dj" ispravno
// postane "DJ" bez posebne digraf-logike.
const DIJAKRITICI: Record<string, string> = {
  š: "s",
  Š: "S",
  č: "c",
  Č: "C",
  ć: "c",
  Ć: "C",
  ž: "z",
  Ž: "Z",
  đ: "dj",
  Đ: "Dj",
};

export function ukloniDijakritike(tekst: string): string {
  return tekst.replace(/[šŠčČćĆžŽđĐ]/g, (slovo) => DIJAKRITICI[slovo]);
}

// "Nalogodavac" (Mb4/Mb12 papir): ime vlasnika + naziv firme, bez dijakritika, VELIKIM SLOVIMA (potvrđeno
// frejmom - "STEFAN MILOSEVIC STEPHORTLESS").
export function nalogodavacPrikaz(ownerName: string, businessName: string): string {
  return ukloniDijakritike(`${ownerName} ${businessName}`).toUpperCase();
}

// Prodaja deviza: procenat i ostatak se RAČUNAJU iz iznosa prodaje (parametar), NIKAD se ne čitaju
// nezavisno (zadatak - "procenat se računa IZ tog parametra"). prilivAmount<=0 je odbrana od deljenja
// nulom (ne bi trebalo da se desi - pozivač prosleđuje samo kad je iznos priliva poznat i pozitivan).
export function izracunajProdajuDeviza(
  prilivAmount: number,
  prodajaAmount: number,
): { ostajeAmount: number; procenat: number } {
  const ostajeAmount = prilivAmount - prodajaAmount;
  const procenat = prilivAmount > 0 ? (prodajaAmount / prilivAmount) * 100 : 0;
  return { ostajeAmount, procenat };
}

// Prikaz procenta (Mb12: "Prodajem 600,00 EUR (50 %)") - ZAOKRUŽENO na celu jedinicu (frejm ne pokazuje
// decimale ni za jedan primer) - svesna odluka formatiranja (ne izmišljanje PODATKA), navedena u izveštaju.
export function formatProcenatCeo(procenat: number): string {
  return Math.round(procenat).toLocaleString("sr-RS");
}

// Maskiranje broja računa za "Račun za priliv dinara" (Mb12) - PRVA i POSLEDNJA grupa ostaju vidljive,
// sredina se maskira FIKSNIM brojem tačaka (ne otkriva dužinu stvarnog broja). Projekat NEMA IBAN za
// dinarske račune (BankAccount.number je domaći format "banka-broj-kontrola", videti
// src/lib/identifiers.ts formatDinarskiRacun) - zato se maskira TAJ format, ne frejmov kozmetički
// "RS35 •••• 1122 33" (taj bi zahtevao izmišljen IBAN prefiks koji u bazi ne postoji - navedeno u
// izveštaju kao otvoreno pitanje).
export function maskirajBrojRacuna(prikaz: string): string {
  const delovi = prikaz.split("-");
  if (delovi.length >= 3) {
    return `${delovi[0]}-••••-${delovi[delovi.length - 1]}`;
  }
  if (prikaz.length > 4) {
    return `${prikaz.slice(0, 2)}••••${prikaz.slice(-2)}`;
  }
  return "••••";
}

// Korak 8g, zadatak tačka 1/2: "Raspored priliva" (interni naziv ostaje, videti RasporedPrilivaDoc.tsx)
// postaje popunjeno "Obaveštenje o prilivu" - devizno i dinarsko su ISTI oblik podataka, razlika je samo
// u tome koji račun se prikazuje (devizni banka/IBAN vs. dinarski banka/broj računa) i da li je partija
// knjiženja obavezna (dinarsko, mapa-obrasca.ts "partija_knjizenja") ili se uopšte ne prikazuje (devizno -
// opciona uloga, prikaz prazne vrednosti na deviznom obrascu bi bio zbunjujuć). Šifra osnova sad dolazi sa
// STVARNE vrednosti sa firme (Business.sifraOsnova, Korak 8f) - prethodni komentar o "nema izvora" je
// važio samo pre tog koraka.
export type RasporedPrilivaPodaci = {
  jeDinarski: boolean;
  datum: string;
  nalogodavac: string;
  pib: string;
  banka: string;
  iban: string;
  iznosPriliva: string;
  posiljalac: string;
  brojFakture: string;
  osnovPriliva: string;
  sifraOsnova: string;
  partijaKnjizenja: string | null; // null = ne prikazuj red (devizno); string ("Nije uneto" uključeno) = dinarsko
  potpis: string;
};

export function pripremiRasporedPriliva(ulaz: {
  jeDinarski: boolean;
  datum: Date;
  ownerName: string;
  businessName: string;
  pib: string;
  banka: string | null;
  racun: string | null; // IBAN (devizno) ili broj dinarskog računa, već formatiran (devizno/dinarsko se razlikuje kod pozivaoca)
  iznosPriliva: number | null;
  valutaPriliva: string | null;
  posiljalac: string;
  brojFakture: string | null;
  sifraOsnova: string;
  partijaKnjizenja: string | null;
}): RasporedPrilivaPodaci {
  return {
    jeDinarski: ulaz.jeDinarski,
    datum: formatDatumSrpski(ulaz.datum),
    nalogodavac: nalogodavacPrikaz(ulaz.ownerName, ulaz.businessName),
    pib: ulaz.pib,
    banka: ulaz.banka ?? NIJE_UNETO,
    iban: ulaz.racun ?? NIJE_UNETO,
    iznosPriliva:
      ulaz.iznosPriliva != null && ulaz.valutaPriliva
        ? formatNovacPunoKod(ulaz.iznosPriliva, ulaz.valutaPriliva)
        : NIJE_UNETO,
    posiljalac: ulaz.posiljalac,
    brojFakture: ulaz.brojFakture ?? NIJE_UNETO,
    // Vidi komentar uz NIJE_UNETO na vrhu fajla - "Osnov priliva" i dalje nema izvor u projektu, namerno.
    osnovPriliva: NIJE_UNETO,
    sifraOsnova: ulaz.sifraOsnova.trim() || NIJE_UNETO,
    partijaKnjizenja: ulaz.jeDinarski ? ulaz.partijaKnjizenja?.trim() || NIJE_UNETO : null,
    potpis: ulaz.ownerName,
  };
}

export type NalogZaProdajuDevizaPodaci = {
  datum: string;
  nalogodavac: string;
  pib: string;
  banka: string;
  iban: string;
  valuta: string;
  priliv: string;
  naslovProdaje: string;
  prodaja: string;
  ostaje: string;
  racunDinara: string;
  kurs: string;
  potpis: string;
};

export function pripremiNalogZaProdajuDeviza(ulaz: {
  datum: Date;
  ownerName: string;
  businessName: string;
  pib: string;
  deviznaBanka: string | null;
  deviznaIban: string | null;
  valutaPriliva: string | null;
  iznosPriliva: number | null;
  prodajaAmount: number | null;
  racunDinaraFormatted: string | null;
}): NalogZaProdajuDevizaPodaci {
  const imaProracun = ulaz.iznosPriliva != null && ulaz.iznosPriliva > 0 && ulaz.prodajaAmount != null;
  const proracun = imaProracun ? izracunajProdajuDeviza(ulaz.iznosPriliva!, ulaz.prodajaAmount!) : null;

  return {
    datum: formatDatumSrpski(ulaz.datum),
    nalogodavac: nalogodavacPrikaz(ulaz.ownerName, ulaz.businessName),
    pib: ulaz.pib,
    banka: ulaz.deviznaBanka ?? NIJE_UNETO,
    iban: ulaz.deviznaIban ?? NIJE_UNETO,
    valuta: ulaz.valutaPriliva ?? NIJE_UNETO,
    priliv: ulaz.iznosPriliva != null ? formatNovacBrojSrpski(ulaz.iznosPriliva) : NIJE_UNETO,
    naslovProdaje: proracun ? `Iznos za prodaju (${formatProcenatCeo(proracun.procenat)} %)` : "Iznos za prodaju",
    prodaja: ulaz.prodajaAmount != null ? formatNovacBrojSrpski(ulaz.prodajaAmount) : NIJE_UNETO,
    ostaje: proracun ? formatNovacBrojSrpski(proracun.ostajeAmount) : NIJE_UNETO,
    racunDinara: ulaz.racunDinaraFormatted ? maskirajBrojRacuna(ulaz.racunDinaraFormatted) : NIJE_UNETO,
    // Kurs nije poznat u ovom trenutku (dokument se šalje PRE nego što banka izvrši prodaju) - frejm (Mb12)
    // iz istog razloga uvek piše ovaj doslovan tekst, nikad broj - nije ovde izostavljen podatak.
    kurs: "Po kursu banke",
    potpis: ulaz.ownerName,
  };
}
