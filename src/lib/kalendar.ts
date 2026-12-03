// Kalendar (Korak 10f-1, spec 7.11, Kl1/Kl3/Kl9) - čista logika (bez baze), isti obrazac kao
// porez-rokovi.ts. DB sloj (kalendar-db.ts) čita rešenje/fakture/ponavljajuće i poziva OVE funkcije -
// ništa od postojeće logike rokova/statusa se ne duplira ovde (rokPoreza, jeMesecPlacen,
// efektivniStatus, brojDanaKasnjenja, recDan ostaju tamo gde jesu i samo se POZIVAJU iz kalendar-db.ts
// pre sastavljanja događaja).
import { MESECI_SR } from "./porez-rokovi";
import { recDan } from "./invoice-display";

export type DogadjajTip = "drzava" | "dospeva" | "kasni" | "ponavljajuca";

export const SVI_TIPOVI: DogadjajTip[] = ["drzava", "dospeva", "kasni", "ponavljajuca"];

// "datum" je UVEK lokalni kalendarski dan (new Date(godina, mesec, dan), bez vremena) - kalendar-db.ts
// normalizuje izvore koji interno čuvaju UTC kalendarski dan (fakture/ponavljajuće, isto kao
// formatDatum/rokFakture) na ovaj oblik PRE poziva ovde, da mrežа meseca ispod ne mora da zna razliku.
export type KalendarDogadjaj = {
  tip: DogadjajTip;
  datum: Date;
  kljuc: string; // jedinstven (tip + id) - za dedupliranje kasni/mesec skupova i React key
  celijaTekst: string; // kratak tekst za ćeliju meseca (desktop) - skraćen (ellipsis dozvoljen)
  naslov: string; // pun naziv (klijent, ili "Porez i doprinosi za {mesec}") - bez broja fakture
  brojFakture: string | null; // "25/26-11" - samo za fakture (dospeva/kasni), Lista red ga dodaje ispred naziva
  tipLabela: string; // podnaslov reda u Listi NA DESKTOPU ("Plaćanje državi", "Dospeva", "Dospelo D.M., kasni N dana"...)
  // Telefon Lista (druga ispravka 10f-1): tekst se NIKAD ne skraćuje tačkicama, zato poseban (kraći) par
  // naslov/podnaslov - desktop zadržava dugi tekst (naslov/tipLabela iznad), telefon koristi OVO.
  mobilniNaslov: string; // "<broj>, <prva reč klijenta>" (fakture), "<prva reč klijenta>" (ponavljajuća, bez broja), "Porez i doprinosi" (država)
  mobilniPodnaslov: string; // "Kasni N dana" / "Dospeva" / "Se šalje" / "Za <mesec>"
  iznosPara: number | null;
  valuta: string;
};

function prvaRecKlijenta(naziv: string): string {
  return naziv.trim().split(/\s+/)[0] ?? naziv;
}

export function nazivMesecaVelikoPocetno(mesecIndeks: number): string {
  const naziv = MESECI_SR[mesecIndeks];
  return naziv.charAt(0).toUpperCase() + naziv.slice(1);
}

// taxServiceMonthName postoji već u porez-rokovi.ts (nazivMesecaUsluge) - ovo je NASLOV MESECA PRIKAZA
// ("Novembar 2026"), različita stvar (mesec koji se gleda, ne mesec usluge poreza).
export function nazivIGodinaMeseca(godina: number, mesecIndeks: number): string {
  return `${nazivMesecaVelikoPocetno(mesecIndeks)} ${godina}`;
}

export const DANI_SR_KRATKO = ["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"];

export type DanMeseca = { datum: Date; uMesecu: boolean };

// weeksForMonth - nedelje (Pon-Ned) koje pokrivaju dati mesec, uključujući dane iz
// prethodnog/sledećeg meseca potrebne da se popuni prva/poslednja nedelja (prikazani zasivljeno,
// uMesecu:false) - isti princip kao referenca/prototip (kal-cell.outside), ovde prepisan iz teksta
// specifikacije ("mreža 7 kolona"), ne iz samog frejma (frejm fajl za Kl1/Kl3/Kl9 nije dostupan u ovom
// repozitorijumu - vidi izveštaj).
export function nedeljeMeseca(godina: number, mesecIndeks: number): DanMeseca[][] {
  const prviUMesecu = new Date(godina, mesecIndeks, 1);
  // getDay(): 0=nedelja..6=subota -> pomeri na Pon=0..Ned=6
  const pomakPrvog = (prviUMesecu.getDay() + 6) % 7;
  const prviPrikazan = new Date(godina, mesecIndeks, 1 - pomakPrvog);

  const nedelje: DanMeseca[][] = [];
  const tekuci = new Date(prviPrikazan);
  while (true) {
    const nedelja: DanMeseca[] = [];
    for (let i = 0; i < 7; i++) {
      nedelja.push({ datum: new Date(tekuci), uMesecu: tekuci.getMonth() === mesecIndeks });
      tekuci.setDate(tekuci.getDate() + 1);
    }
    nedelje.push(nedelja);
    // Stani čim smo pokrili ceo mesec I zatvorili poslednju nedelju (ne stati NASRED nedelje).
    if (tekuci.getMonth() !== mesecIndeks && nedelje[nedelje.length - 1].some((d) => d.uMesecu)) break;
    // Bezbednosna granica (odbrambeno, nikad se ne bi trebalo desiti za validan mesec).
    if (nedelje.length > 6) break;
  }
  return nedelje;
}

export function isteDatumi(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// Lista čipovi (ispravka 10f-1): "Svi", "Država", "Fakture" (Dospeva + Ponavljajuća + Kasni fakture -
// SVE osim države, uključujući kasne - preklapa se sa "Kasne" namerno, zadatak tačka "Fakture = Dospeva
// + Ponavljajuća + Kasni fakture"), "Kasne" (samo kasni).
export type ListaFilter = "svi" | "drzava" | "fakture" | "kasne";

export function filtrirajZaListaFilter(dogadjaji: KalendarDogadjaj[], filter: ListaFilter): KalendarDogadjaj[] {
  if (filter === "drzava") return dogadjaji.filter((d) => d.tip === "drzava");
  if (filter === "kasne") return dogadjaji.filter((d) => d.tip === "kasni");
  if (filter === "fakture") return dogadjaji.filter((d) => d.tip !== "drzava");
  return dogadjaji;
}

// tipoviUDanu (telefon, Kl1: mreža bez teksta događaja - samo do 3 tačke po danu) - redosled isti kao
// SVI_TIPOVI, jedinstveni tipovi, najviše 3 (zadatak: "do 3 tačke").
export function tipoviUDanu(dogadjaji: KalendarDogadjaj[], datum: Date): DogadjajTip[] {
  const prisutni = new Set(dogadjaji.filter((d) => isteDatumi(d.datum, datum)).map((d) => d.tip));
  return SVI_TIPOVI.filter((t) => prisutni.has(t)).slice(0, 3);
}

// "N faktura(e) kasni/kasne" (desna kartica, Kl1) - slaganje po srpskoj gramatici (1 -> jednina, 2-4 ->
// "e" množina, 5+ -> isti oblik kao jednina reči "faktura", ali glagol ostaje množina "kasne" kao i za
// 2-4 jer je broj uvek > 1 u ovoj grani). Ne postoji slična funkcija za imenice u projektu (recDan
// pokriva samo "dan/dana") - ovo je mala, nova funkcija SAMO za ovaj tekst.
export function tekstBrojFakturaKasni(n: number): string {
  if (n === 1) return "1 faktura kasni";
  return `${n} fakture kasne`;
}

// Kratak datum bez godine ("16.11."), po tekstu specifikacije (ne D.MESECA kao formatDatumDugiGenitiv,
// ni pun dd.mm.gggg. kao formatDatum - ovo je sopstven, kraći oblik SAMO za kalendar).
export function kratakDatum(datum: Date): string {
  const dan = String(datum.getDate()).padStart(2, "0");
  const mesec = String(datum.getMonth() + 1).padStart(2, "0");
  return `${dan}.${mesec}.`;
}

// naslovDana (Lista/"Sledeći rokovi", ispravka 10f-1: "Sutra, 16.11." ili "20.11." - UVEK sa kratkim
// datumom, "Danas"/"Sutra" mu prethode kad se poklapaju - zadatak je ovo izmerio iz frejma, menja
// prethodnu verziju koja je vraćala SAMO "Danas"/"Sutra" bez datuma).
export function naslovDana(datum: Date, danas: Date): string {
  const kratak = kratakDatum(datum);
  if (isteDatumi(datum, danas)) return `Danas, ${kratak}`;
  const sutra = new Date(danas);
  sutra.setDate(sutra.getDate() + 1);
  if (isteDatumi(datum, sutra)) return `Sutra, ${kratak}`;
  return kratak;
}

export type GrupaListe = { naslov: string; stavke: KalendarDogadjaj[] };

// razvrstajZaListu - "Kasni" grupa UVEK prva (ako ima kasnih), zatim ostatak grupisan po tačnom danu,
// hronološki. "dogadjaji" ovde je VEĆ spojen skup (mesečni + globalno kasne fakture, deduplikovano u
// kalendar-db.ts pre poziva) - ova funkcija samo razvrstava, ne zna odakle su stavke došle.
export function razvrstajZaListu(dogadjaji: KalendarDogadjaj[], danas: Date): GrupaListe[] {
  const kasni = dogadjaji.filter((d) => d.tip === "kasni").sort((a, b) => a.datum.getTime() - b.datum.getTime());
  const ostali = dogadjaji.filter((d) => d.tip !== "kasni");

  const grupe: GrupaListe[] = [];
  if (kasni.length > 0) grupe.push({ naslov: "Kasni", stavke: kasni });

  const poDanu = new Map<string, KalendarDogadjaj[]>();
  for (const d of ostali) {
    const kljuc = `${d.datum.getFullYear()}-${d.datum.getMonth()}-${d.datum.getDate()}`;
    if (!poDanu.has(kljuc)) poDanu.set(kljuc, []);
    poDanu.get(kljuc)!.push(d);
  }
  const dani = Array.from(poDanu.keys())
    .map((k) => {
      const [g, m, dd] = k.split("-").map(Number);
      return new Date(g, m, dd);
    })
    .sort((a, b) => a.getTime() - b.getTime());

  for (const dan of dani) {
    const kljuc = `${dan.getFullYear()}-${dan.getMonth()}-${dan.getDate()}`;
    const stavke = poDanu.get(kljuc)!;
    grupe.push({ naslov: naslovDana(dan, danas), stavke });
  }
  return grupe;
}

// Ulazni oblici za sastavljanje događaja - čisti podaci (DB sloj ih priprema iz Prisma modela),
// "normalizovani" na lokalni kalendarski dan (vidi komentar uz KalendarDogadjaj.datum).
export type UlazDrzava = {
  rok: Date;
  mesecUslugeNaziv: string;
  ukupnoPara: number;
  placeno: boolean;
  automatskoPlacanje: boolean;
};
export type UlazFaktura = {
  id: string;
  broj: string;
  klijentNaziv: string;
  rokDatum: Date;
  ukupnoPara: number;
  valuta: string;
  kasni: boolean;
  brojDanaKasnjenja: number;
};
export type UlazPonavljajuca = {
  id: string;
  klijentNaziv: string;
  datum: Date;
  iznosPara: number | null;
  valuta: string;
};

// sastaviDogadjajeMeseca - JEDAN događaj po poreskoj obavezi meseca (ako postoji rešenje), po jedna
// faktura (dospeva/kasni) i po jedna ponavljajuća stavka za prikazani mesec. "drzava" se NE pravi ako je
// placeno (plaćen mesec ne dobija događaj - isti princip kao zvonce, Korak 10e-13: plaćena obaveza se ne
// ističe korisniku). "automatskoPlacanje" (trajni nalog) i dalje pravi događaj (informativno), samo bez
// dugmeta kasnije (10f-3, nema interakcije u ovom koraku).
export function sastaviDogadjajeMeseca(ulaz: {
  drzava: UlazDrzava | null;
  fakture: UlazFaktura[];
  ponavljajuce: UlazPonavljajuca[];
}): KalendarDogadjaj[] {
  const dogadjaji: KalendarDogadjaj[] = [];

  if (ulaz.drzava && !ulaz.drzava.placeno) {
    const d = ulaz.drzava;
    dogadjaji.push({
      tip: "drzava",
      datum: d.rok,
      kljuc: "drzava",
      celijaTekst: "Porez i doprinosi",
      naslov: `Porez i doprinosi za ${d.mesecUslugeNaziv}`,
      brojFakture: null,
      tipLabela: "Plaćanje državi",
      mobilniNaslov: "Porez i doprinosi",
      mobilniPodnaslov: `Za ${d.mesecUslugeNaziv}`,
      iznosPara: d.ukupnoPara,
      valuta: "RSD",
    });
  }

  for (const f of ulaz.fakture) {
    // "Dospelo D.M., kasni N dana" (ispravka 10f-1, izmereno iz Kl3) - prikazuje i ORIGINALAN datum
    // roka, ne samo broj dana kasnjenja (prethodna verzija je davala samo "Kasni N dana").
    const tipLabela = f.kasni
      ? `Dospelo ${kratakDatum(f.rokDatum)}, kasni ${f.brojDanaKasnjenja} ${recDan(f.brojDanaKasnjenja)}`
      : "Dospeva";
    dogadjaji.push({
      tip: f.kasni ? "kasni" : "dospeva",
      datum: f.rokDatum,
      kljuc: `faktura-${f.id}`,
      celijaTekst: `${f.broj} ${f.kasni ? "dospela" : "dospeva"}`,
      naslov: f.klijentNaziv,
      brojFakture: f.broj,
      tipLabela,
      mobilniNaslov: `${f.broj}, ${prvaRecKlijenta(f.klijentNaziv)}`,
      mobilniPodnaslov: f.kasni ? `Kasni ${f.brojDanaKasnjenja} ${recDan(f.brojDanaKasnjenja)}` : "Dospeva",
      iznosPara: f.ukupnoPara,
      valuta: f.valuta,
    });
  }

  for (const p of ulaz.ponavljajuce) {
    dogadjaji.push({
      tip: "ponavljajuca",
      datum: p.datum,
      kljuc: `ponavljajuca-${p.id}`,
      celijaTekst: `${p.klijentNaziv} se šalje`,
      naslov: p.klijentNaziv,
      brojFakture: null,
      tipLabela: "Ponavljajuća faktura se šalje",
      mobilniNaslov: prvaRecKlijenta(p.klijentNaziv),
      mobilniPodnaslov: "Se šalje",
      iznosPara: p.iznosPara,
      valuta: p.valuta,
    });
  }

  return dogadjaji.sort((a, b) => a.datum.getTime() - b.datum.getTime());
}
