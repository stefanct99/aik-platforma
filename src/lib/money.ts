// Prikaz novca (Korak 8a, ispravka): iznos se čuva kao ceo broj u najmanjoj jedinici (para/cent), nikad
// float. Dva različita prikaza, tačno po zadatku:
// - formatNovacKompaktno (lista, kartice sa zbirom): okrugli iznosi bez decimala, neokrugli sa dve -
//   isto za svaku valutu (1.200 €, 850 €, 85.000 din, 2.100 $, ali 441,28 $).
// - formatNovacPuno (pregled fakture, forme, sam dokument fakture): UVEK dve decimale, bez obzira na
//   valutu (1.200,00 €, 85.000,00 din).
// - formatNovacBezDecimala (kartica limita na Početnoj, Korak izgradnje Početne - ispravka): frejmovi
//   (Dash4_ima/Poc1/Poc2) NIKAD ne prikazuju decimale za ove iznose, ni kad iznos nije ceo dinar
//   (zaokruženo na ceo dinar) - za razliku od formatNovacKompaktno, koji bi neokrugao iznos ipak prikazao
//   sa dve decimale.
const SIMBOLI: Record<string, string> = { EUR: "€", USD: "$", RSD: "din" };

function simbolZaValutu(valuta: string): string {
  return SIMBOLI[valuta] ?? valuta;
}

export function formatNovacPuno(iznosUNajmanjojJedinici: number, valuta: string): string {
  const iznos = iznosUNajmanjojJedinici / 100;
  const broj = iznos.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${broj} ${simbolZaValutu(valuta)}`;
}

export function formatNovacKompaktno(iznosUNajmanjojJedinici: number, valuta: string): string {
  const iznos = iznosUNajmanjojJedinici / 100;
  const broj = iznos.toLocaleString("sr-RS", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${broj} ${simbolZaValutu(valuta)}`;
}

export function formatNovacBezDecimala(iznosUNajmanjojJedinici: number, valuta: string): string {
  const iznos = Math.round(iznosUNajmanjojJedinici / 100);
  const broj = iznos.toLocaleString("sr-RS");
  return `${broj} ${simbolZaValutu(valuta)}`;
}

// Mejlovi banke (Korak "Mejlovi banke 1", Mb3/Mb10/Mb11): naslov i telo mejla/kartica UVEK prikazuju
// ISO kod valute (EUR/USD/RSD), nikad simbol - mejlovi banke imitiraju prave bankarske naloge, koji tako
// pišu iznose (potvrđeno raw HTML-om sva tri frejma, npr. "Priliv 1.200,00 EUR"). Lista/kartice (Mb1/
// PhMb1) i dalje koriste formatNovacPuno (simbol) - to OSTAJE nepromenjeno.
export function formatNovacPunoKod(iznosUNajmanjojJedinici: number, valuta: string): string {
  const iznos = iznosUNajmanjojJedinici / 100;
  const broj = iznos.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${broj} ${valuta}`;
}

// Procenat limita (Korak 9a/9f: kartica "Ukupan prihod u [godina]" i baner upozorenja na limit) - jedna
// decimala, srpski format (zarez). Premešteno ovde iz KnjigaPrihodaTab.tsx (Korak 9f) da je ne duplira
// sadrzajLimitBanera u pausalni-limit.ts.
export function formatProcenat(p: number): string {
  return p.toLocaleString("sr-RS", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

// Procenat limita na Početnoj (Korak izgradnje Početne - ispravka): frejm Poc2 NIKAD ne prikazuje
// decimalu za procenat ("92%", ne "92,3%"/"92,0%") - za razliku od formatProcenat (Knjiga prihoda/
// sadrzajLimitBanera), koji ostaje nepromenjen jer njegov frejm (Kp7) decimalu ima.
export function formatProcenatCeo(p: number): string {
  return Math.round(p).toLocaleString("sr-RS");
}

// Procenat udela klijenta (Korak 9g, Kp11/Kp12) - jedna decimala, ali BEZ suvišne ",0" (zadatak: "78%",
// ne "78,0%"; "21,4%" ostaje). Različito od formatProcenat iznad (koji UVEK ima jednu decimalu, npr.
// "21,9%" za limit) - namerna razlika, frejmovi Kp1/Kp7 i Kp11/Kp12 pokazuju svaki svoj obrazac.
export function formatProcenatPrirodno(p: number): string {
  return p.toLocaleString("sr-RS", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

// Mejlovi banke (Korak "Mejlovi banke 3"): dokumenta "Raspored priliva"/"Nalog za prodaju deviza" prikazuju
// go iznose BEZ koda/simbola valute u nekoliko redova tabele (valuta je već posebno napisana, npr. "Valuta:
// EUR" iznad) - ISTI srpski format (zarez, dve decimale) kao formatNovacPunoKod, samo bez ${valuta} na kraju.
export function formatNovacBrojSrpski(iznosUNajmanjojJedinici: number): string {
  const iznos = iznosUNajmanjojJedinici / 100;
  return iznos.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
