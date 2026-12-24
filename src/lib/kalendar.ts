// Kalendar (Korak 10f-1, spec 7.11, Kl1/Kl3/Kl9) - čista logika (bez baze), isti obrazac kao
// porez-rokovi.ts. DB sloj (kalendar-db.ts) čita rešenje/fakture/ponavljajuće i poziva OVE funkcije -
// ništa od postojeće logike rokova/statusa se ne duplira ovde (rokPoreza, jeMesecPlacen,
// efektivniStatus, brojDanaKasnjenja, recDan ostaju tamo gde jesu i samo se POZIVAJU iz kalendar-db.ts
// pre sastavljanja događaja).
import { MESECI_SR, DANI_SR_AKUZATIV } from "./porez-rokovi";
import { recDan } from "./invoice-display";

export type DogadjajTip = "drzava" | "dospeva" | "kasni" | "ponavljajuca" | "moj";

export const SVI_TIPOVI: DogadjajTip[] = ["drzava", "dospeva", "kasni", "ponavljajuca", "moj"];

// "datum" je UVEK lokalni kalendarski dan (new Date(godina, mesec, dan), bez vremena) - kalendar-db.ts
// normalizuje izvore koji interno čuvaju UTC kalendarski dan (fakture/ponavljajuće, isto kao
// formatDatum/rokFakture) na ovaj oblik PRE poziva ovde, da mrežа meseca ispod ne mora da zna razliku.
export type KalendarDogadjaj = {
  tip: DogadjajTip;
  datum: Date;
  kljuc: string; // jedinstven (tip + id) - za dedupliranje kasni/mesec skupova i React key
  // Kratak tekst stavke - ranije prikazan u ćeliji meseca (desktop), od "uskladi sa okvirima" druge
  // runde mreža ima samo tačkice (Kal1/Kal2), ovo polje sad koristi samo naslov reda u kartici izabranog
  // dana (desktop i telefon).
  celijaTekst: string;
  naslov: string; // pun naziv (klijent, ili "Porez i doprinosi za {mesec}") - bez broja fakture
  brojFakture: string | null; // "25/26-11" - samo za fakture (dospeva/kasni), Lista red ga dodaje ispred naziva
  tipLabela: string; // podnaslov reda u Listi NA DESKTOPU ("Država, za <mesec>", "Dospeva", "Kasni N dana"...)
  // Telefon Lista (uskladi sa okvirima, Lista/Godina runda): naslov/podnaslov SU drugačiji raspored od
  // desktopa (iznos ide uz naslov, puno ime klijenta ide uz podnaslov), zato poseban par ispod.
  mobilniNaslov: string; // "Faktura <broj>" (fakture, iznos ide pored u istom redu), "Porez i doprinosi" (država), "Ponavljajuća faktura"
  mobilniPodnaslov: string; // "<klijent> · Kasni N dana"/"Dospeva"/"Se šalje" (puno ime), "Država, za <mesec>", "Moj događaj"
  iznosPara: number | null;
  valuta: string;
  // Za dugme "Pošalji podsetnik" u redu izabranog dana (ispravka 10f-2, Kl2/PhKl2) - null za drzava/
  // ponavljajuca (to dugme postoji SAMO za dospeva/kasni, zadatak).
  billingEmail: string | null;
  jezik: "sr" | "en" | null;
  // Za dugme "Označi kao plaćeno" (Korak 10f-3) - trajni nalog NE dobija dugme (ekran poziva ručno
  // plaćanje preko iste logike kao /porez, trajni nalog se ne dira ovde) - null za dospeva/kasni/
  // ponavljajuca (dugme tamo zavisi od FAKTURE, ne od ovog polja, videti DetaljFakture.tsx).
  automatskoPlacanje: boolean | null;
};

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

// Skraćeni nazivi meseci (Korak 10f-5, PhKl8 - kartice su preuske za pun naziv na telefonu) - SAMO ovde
// (ne u porez-rokovi.ts uz MESECI_SR - ovo je kalendarski prikaz, ne poreska terminologija).
export const MESECI_SR_KRATKO = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Maj",
  "Jun",
  "Jul",
  "Avg",
  "Sep",
  "Okt",
  "Nov",
  "Dec",
];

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

// tipoviUDogadjajima (Korak 10f-5, Kl8/PhKl8 - kartica meseca u pogledu Godina: "po jedna tačka za svaku
// VRSTU događaja koja postoji u tom mesecu") - isti princip kao tipoviUDanu (redosled SVI_TIPOVI,
// jedinstveni), ali BEZ filtriranja po danu (dogadjaji su već ceo mesec) i BEZ ograničenja na 3 (zadatak
// ne pominje ograničenje ovde, za razliku od tipoviUDanu - ima samo 4 moguće vrste ukupno).
export function tipoviUDogadjajima(dogadjaji: KalendarDogadjaj[]): DogadjajTip[] {
  const prisutni = new Set(dogadjaji.map((d) => d.tip));
  return SVI_TIPOVI.filter((t) => prisutni.has(t));
}

// Prelaz Godina -> Mesec (Korak 10f-5, zadatak tačka A): "ide na tekući mesec ako je tekuća godina,
// inače na januar izabrane godine".
export function mesecIndeksZaPrelazIzGodine(godina: number, danas: Date): number {
  return godina === danas.getFullYear() ? danas.getMonth() : 0;
}

// Da li je mesecIndeks "tekući" u pogledu Godina (Korak 10f-5, okvir/"sad") - SAMO kad se gleda tekuća
// godina, zadatak.
export function jeTekuciMesecUGodini(godina: number, mesecIndeks: number, danas: Date): boolean {
  return godina === danas.getFullYear() && mesecIndeks === danas.getMonth();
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

export type StatusRokaPrikaz = "uskoro" | "izdata" | "placeno";

// statusRokaZaPrikaz (desna kartica "Sledeći rokovi", zadatak "uskladi Kalendar sa okvirima" tačka 2) -
// 3 moguća statusa iz okvira (Kal1/Kal2): "Uskoro" (rok u narednih 7 dana), "Izdata" (faktura izdata a
// nije plaćena - samo "dospeva" tip, koji je po definiciji neplaćen i još ne kasni), "Plaćeno" (plaćena
// faktura ili postojeća TaxPayment uplata za tu obavezu - STRUKTURNO se nikad ne vraća odavde: postojeća
// sastaviDogadjajeMeseca iznad nikad ne stavlja već plaćenu državnu obavezu niti plaćenu fakturu u
// dogadjajiMeseca, zadatak traži da se ta logika ne menja - videti izveštaj). Vraća null kad status ne
// može pouzdano da se odredi iz postojećih podataka (zadatak: "ako ne može... ne prikazuj oznaku...
// javi mi") - "kasni" (nema "kasni" status u ponuđena tri, "Izdata" bi bilo pogrešno za već kasnu
// stavku), "ponavljajuca"/"moj" (nisu ni faktura ni poreska obaveza), i "drzava" stavka čiji je rok već
// prošao a nije plaćena, ili je rok dalje od 7 dana unapred (redak slučaj - nema odgovarajuću oznaku od
// ponuđene tri, "Izdata" je rezervisano za fakture).
export function statusRokaZaPrikaz(dogadjaj: KalendarDogadjaj, danas: Date): StatusRokaPrikaz | null {
  const danaDoRoka = Math.round((dogadjaj.datum.getTime() - danas.getTime()) / 86400000);
  if (dogadjaj.tip === "dospeva") return danaDoRoka <= 7 ? "uskoro" : "izdata";
  if (dogadjaj.tip === "drzava") return danaDoRoka >= 0 && danaDoRoka <= 7 ? "uskoro" : null;
  return null;
}

// Pun datum "16.11.2026." (ispravka 10f-2, drawer Kl4/Kl5: "Rok 16.11.2026.", "Izdata 20.10.2026.") - NE
// koristi postojeći formatDatum (datum.ts), koji NAMERNO čita UTC getere (za fakture/rešenja koja čuvaju
// datum kao UTC-ponoćni kalendarski dan) - ovde su svi datumi VEĆ lokalni kalendarski dan (isti princip
// kao kratakDatum iznad), pa bi UTC čitanje moglo da pomeri dan za jedan u zavisnoj vremenskoj zoni.
export function datumPun(datum: Date): string {
  return `${kratakDatum(datum)}${datum.getFullYear()}.`;
}

// naslovDana (Lista, runda 2: pun naziv dana/meseca kao u Li1/PhLi1 - "Ponedeljak, 29. decembar" - a ne
// kratak "DD.MM." kao ranije. "Danas"/"Sutra" i dalje imaju prednost nad nazivom dana kad se poklapaju.
export function naslovDana(datum: Date, danas: Date): string {
  const puniDatum = `${datum.getDate()}. ${MESECI_SR[datum.getMonth()]}`;
  if (isteDatumi(datum, danas)) return `Danas, ${puniDatum}`;
  const sutra = new Date(danas);
  sutra.setDate(sutra.getDate() + 1);
  if (isteDatumi(datum, sutra)) return `Sutra, ${puniDatum}`;
  return `${DANI_SR_PUNO[datum.getDay()]}, ${puniDatum}`;
}

// Ključ izabranog dana u URL-u (ispravka 10f-2, Kl2/PhKl2) - "YYYY-MM-DD", lokalni kalendarski dan
// (isti obrazac kao "mesec" searchParam - prost string koji server čita/piše, bez klijentskog stanja).
export function danKljuc(datum: Date): string {
  const godina = String(datum.getFullYear()).padStart(4, "0");
  const mesec = String(datum.getMonth() + 1).padStart(2, "0");
  const dan = String(datum.getDate()).padStart(2, "0");
  return `${godina}-${mesec}-${dan}`;
}

// Obrnuto od danKljuc - null za neispravan oblik ILI nepostojeći datum (odbrambeno, isto pravilo kao
// parsiranje "mesec" parametra u page.tsx - neispravan URL se tiho ignoriše, ne ruši stranicu).
export function datumOdDanKljuca(kljuc: string): Date | null {
  const poklapanje = /^(\d{4})-(\d{2})-(\d{2})$/.exec(kljuc);
  if (!poklapanje) return null;
  const [, g, m, d] = poklapanje;
  const datum = new Date(Number(g), Number(m) - 1, Number(d));
  // new Date tiho prelama van-opsega vrednosti (npr. 32. dan bi postao sledeći mesec) - proveri poklapanje.
  if (datum.getFullYear() !== Number(g) || datum.getMonth() !== Number(m) - 1 || datum.getDate() !== Number(d)) {
    return null;
  }
  return datum;
}

const DANI_SR_PUNO = ["Nedelja", "Ponedeljak", "Utorak", "Sreda", "Četvrtak", "Petak", "Subota"];
const DANI_SR_GENITIV = ["nedelje", "ponedeljka", "utorka", "srede", "četvrtka", "petka", "subote"];

// naslovDanaPun (kartica izabranog dana, Kl2/PhKl2): "Ponedeljak, 16. novembar" - pun naziv dana i
// meseca (bez godine - dan je uvek u tekuće prikazanom mesecu, isto kao ostatak ekrana).
export function naslovDanaPun(datum: Date): string {
  return `${DANI_SR_PUNO[datum.getDay()]}, ${datum.getDate()}. ${MESECI_SR[datum.getMonth()]}`;
}

// "1 događaj" / "2 događaja" / "5 događaja" (srpska gramatika: 1 -> jednina, SVE ostalo -> "događaja" -
// za razliku od tekstBrojFakturaKasni iznad, ovde 2-4 i 5+ imaju IDENTIČAN oblik, zato nije potrebna
// posebna grana za 2-4 kao kod "faktura/fakture"). Izvezeno (Korak 10f-5) - kartica meseca u pogledu
// Godina ponovo koristi ISTI tekst ("srpska množina kao u 10f-2", zadatak), ne duplira ga.
export function tekstBrojDogadjaja(n: number): string {
  return n === 1 ? "1 događaj" : `${n} događaja`;
}

// oznakaDana (podnaslov kartice izabranog dana, Kl2/PhKl2): "Sutra, 2 događaja" / "Danas, 1 događaj" /
// samo "5 događaja" kad dan nije Danas/Sutra/Juče (zadatak: "relativna oznaka... ako važi, inače samo
// broj događaja"). "Juče" nije eksplicitno pomenuto u primerima zadatka, ali je dosledno sa
// Danas/Sutra paternom naslovDana iznad - prijavljeno kao odluka u izveštaju.
export function oznakaDana(datum: Date, danas: Date, brojDogadjaja: number): string {
  const brojTekst = tekstBrojDogadjaja(brojDogadjaja);
  if (isteDatumi(datum, danas)) return `Danas, ${brojTekst}`;
  const sutra = new Date(danas);
  sutra.setDate(sutra.getDate() + 1);
  if (isteDatumi(datum, sutra)) return `Sutra, ${brojTekst}`;
  const juce = new Date(danas);
  juce.setDate(juce.getDate() - 1);
  if (isteDatumi(datum, juce)) return `Juče, ${brojTekst}`;
  return brojTekst;
}

// napomenaPomerenogRoka (zelena napomena, Kl2/PhKl2) - PRIKAZATI SAMO kad rok NIJE 15. u mesecu (pomeren
// jer 15. pada u neradni dan - vikend ili praznik, "rok" je VEĆ pomeren datum iz rokPoreza, postojeća
// logika se samo POZIVA, ne duplira). Slično po ideji kao tekstKasnjenjaRoka (porez-rokovi.ts, koristi
// se na /porez/placanje), ali NAMERNO drugačiji tekst/format datuma - tačno po primeru iz zadatka ("Rok
// 15.11. pada u nedelju, zato je plaćanje do ponedeljka 16.11."), zato posebna funkcija ovde umesto
// preformulisanja postojeće (koja ima svoj, drugačiji, već prikazan tekst na /porez/placanje).
export function napomenaPomerenogRoka(rok: Date): string | null {
  if (rok.getDate() === 15) return null;
  const petnaesti = new Date(rok.getFullYear(), rok.getMonth(), 15);
  return (
    `Rok ${kratakDatum(petnaesti)} pada u ${DANI_SR_AKUZATIV[petnaesti.getDay()]}, zato je plaćanje do ` +
    `${DANI_SR_GENITIV[rok.getDay()]} ${kratakDatum(rok)}`
  );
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
  // Za dugme "Pošalji podsetnik" u redu izabranog dana (ispravka 10f-2) - isti podaci koje DetaljFakture
  // (kalendar-db.ts) čita posebno za drawer, ovde se samo PROSLEĐUJU (već su deo istog Prisma upita u
  // ucitajFaktureUlaze - client: true), ne traže novi.
  billingEmail: string | null;
  jezik: "sr" | "en";
};
export type UlazPonavljajuca = {
  id: string;
  klijentNaziv: string;
  datum: Date;
  iznosPara: number | null;
  valuta: string;
};
// Korak 10f-6 (Kl10/Kl11/PhKl10) - ručno dodat događaj ("Moj događaj"). napomena se NAMERNO ne prenosi
// u KalendarDogadjaj (zadatak: "Napomena... se ne prikazuje u redu nego samo u panelu izmene") - red/
// pilula/kartica dana je ne čita, samo obrazac za izmenu (koji učitava CalendarEvent direktno, ne preko
// sastaviDogadjajeMeseca).
export type UlazMojDogadjaj = {
  id: string;
  naslov: string;
  datum: Date;
};

// Validacija naslova/napomene (Korak 10f-6, zadatak B) - čista logika, deljena između server akcije
// (kreirajDogadjaj/izmeniDogadjaj) i Vitest testova. Poruke u postojećem stilu grešaka (srpski, kratke).
export const NASLOV_MAX_DUZINA = 80;
export const NAPOMENA_MAX_DUZINA = 500;

export function validirajNaslovDogadjaja(naslov: string): string | null {
  const trimovan = naslov.trim();
  if (trimovan.length === 0) return "Naslov je obavezan.";
  if (trimovan.length > NASLOV_MAX_DUZINA) return `Naslov može imati najviše ${NASLOV_MAX_DUZINA} znakova.`;
  return null;
}

export function validirajNapomenuDogadjaja(napomena: string): string | null {
  if (napomena.length > NAPOMENA_MAX_DUZINA) return `Napomena može imati najviše ${NAPOMENA_MAX_DUZINA} znakova.`;
  return null;
}

// sastaviDogadjajeMeseca - JEDAN događaj po poreskoj obavezi meseca (ako postoji rešenje), po jedna
// faktura (dospeva/kasni) i po jedna ponavljajuća stavka za prikazani mesec. "drzava" se NE pravi ako je
// placeno (plaćen mesec ne dobija događaj - isti princip kao zvonce, Korak 10e-13: plaćena obaveza se ne
// ističe korisniku). "automatskoPlacanje" (trajni nalog) i dalje pravi događaj (informativno), samo bez
// dugmeta kasnije (10f-3, nema interakcije u ovom koraku).
export function sastaviDogadjajeMeseca(ulaz: {
  drzava: UlazDrzava | null;
  fakture: UlazFaktura[];
  ponavljajuce: UlazPonavljajuca[];
  mojiDogadjaji?: UlazMojDogadjaj[];
}): KalendarDogadjaj[] {
  const dogadjaji: KalendarDogadjaj[] = [];

  if (ulaz.drzava && !ulaz.drzava.placeno) {
    const d = ulaz.drzava;
    // "Država, za {mesec}" (uskladi Kalendar sa okvirima, Lista/Godina runda, Li1/Li2) - podnaslov reda
    // Liste izmeren direktno iz okvira, zamenjuje raniju "Plaćanje državi"/"Za {mesec}" (dva različita
    // teksta za desktop/telefon) - sad su ISTA vrednost na oba uređaja.
    const labelaDrzava = `Država, za ${d.mesecUslugeNaziv}`;
    dogadjaji.push({
      tip: "drzava",
      datum: d.rok,
      kljuc: "drzava",
      celijaTekst: "Porez i doprinosi",
      naslov: `Porez i doprinosi za ${d.mesecUslugeNaziv}`,
      brojFakture: null,
      tipLabela: labelaDrzava,
      mobilniNaslov: "Porez i doprinosi",
      mobilniPodnaslov: labelaDrzava,
      iznosPara: d.ukupnoPara,
      valuta: "RSD",
      billingEmail: null,
      jezik: null,
      automatskoPlacanje: d.automatskoPlacanje,
    });
  }

  for (const f of ulaz.fakture) {
    // "Kasni N dana"/"Dospeva" (uskladi Kalendar sa okvirima, Lista/Godina runda, Li1/Li2) - podnaslov
    // reda Liste izmeren direktno iz okvira (kraći oblik, BEZ originalnog datuma roka - zamenjuje raniju
    // "Dospelo D.M., kasni N dana").
    const tipLabela = f.kasni ? `Kasni ${f.brojDanaKasnjenja} ${recDan(f.brojDanaKasnjenja)}` : "Dospeva";
    dogadjaji.push({
      tip: f.kasni ? "kasni" : "dospeva",
      datum: f.rokDatum,
      kljuc: `faktura-${f.id}`,
      celijaTekst: `${f.broj} ${f.kasni ? "dospela" : "dospeva"}`,
      naslov: f.klijentNaziv,
      brojFakture: f.broj,
      tipLabela,
      // Telefon Lista (ista runda, PhLi1/PhLi2) - naslov SAMO "Faktura {broj}" (iznos ide pored, u istom
      // redu), puno ime klijenta se seli u podnaslov zajedno sa statusom (" · ", okvir) - zamenjuje raniju
      // "<broj>, <prva reč klijenta>"/"Kasni N dana" (bez punog imena).
      mobilniNaslov: `Faktura ${f.broj}`,
      mobilniPodnaslov: `${f.klijentNaziv} · ${tipLabela}`,
      iznosPara: f.ukupnoPara,
      valuta: f.valuta,
      billingEmail: f.billingEmail,
      jezik: f.jezik,
      automatskoPlacanje: null,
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
      // Okvir ne prikazuje primer ovog tipa na telefonu - isti obrazac kao faktura iznad (puno ime, bez
      // skraćivanja na prvu reč), radi doslednosti sa ostalim tipovima (videti izveštaj).
      mobilniNaslov: "Ponavljajuća faktura",
      mobilniPodnaslov: `${p.klijentNaziv} · Se šalje`,
      iznosPara: p.iznosPara,
      valuta: p.valuta,
      billingEmail: null,
      jezik: null,
      automatskoPlacanje: null,
    });
  }

  for (const m of ulaz.mojiDogadjaji ?? []) {
    dogadjaji.push({
      tip: "moj",
      datum: m.datum,
      kljuc: `moj-${m.id}`,
      celijaTekst: m.naslov,
      naslov: m.naslov,
      brojFakture: null,
      tipLabela: "Moj događaj",
      mobilniNaslov: m.naslov,
      mobilniPodnaslov: "Moj događaj",
      iznosPara: null,
      valuta: "RSD",
      billingEmail: null,
      jezik: null,
      automatskoPlacanje: null,
    });
  }

  return dogadjaji.sort((a, b) => a.datum.getTime() - b.datum.getTime());
}
