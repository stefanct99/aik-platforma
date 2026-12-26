// AI knjigovođa, Korak 1 od 3 (alati, samo čitanje) - zajednički tipovi za sve alate u ovom folderu.
// Svaki alat (limit-pausalca.ts, prihodi-pregled.ts, ...) izvozi `definicija` (za slanje modelu, Anthropic
// Messages tool-use oblik - name/description/input_schema) i `izvrsi` (prava funkcija, poziva se SAMO
// preko registar.ts: izvrsiAlat). businessId/userId NIKAD ne dolaze iz `ulaz` (ulaz modela) - isključivo
// iz `KontekstAlata`, koji registar.ts prosleđuje iz sesije (isti princip kao userId svuda u src/lib/*-db.ts).
export type KontekstAlata = {
  userId: string;
};

// JSON Schema podskup koji Anthropic Messages API prihvata za Tool.input_schema (isti oblik kao
// output_config.format u parsiranje-ai.ts/resenje-citanje.ts - type:"object" sa properties/required).
export type SemaUlaza = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: false;
};

export type DefinicijaAlata = {
  name: string;
  description: string;
  input_schema: SemaUlaza;
};

// Rezultat JE UVEK ovaj oblik, čak i na grešku - `poruka` je bezbedna za prikaz/slanje modelu, NIKAD stack
// trace ni sirova greška baze (videti registar.ts: izvrsiAlat hvata svaki throw i pretvara u ovo).
export type RezultatAlata =
  | { ok: true; podaci: unknown }
  | { ok: false; poruka: string };

export type DefinicijaIzvrsivogAlata = {
  definicija: DefinicijaAlata;
  izvrsi: (ulaz: unknown, kontekst: KontekstAlata) => Promise<RezultatAlata>;
};

// Zajednička granica za SVAKU listu koju alat vraća (zadatak: "maks. 20 stavki po alatu, uz polje
// 'ukupno'") - polje za ukupan broj stavki PRE sečenja je uvek `ukupnoStavki` (ne "ukupno" - ta reč je
// svuda u projektu već novčani zbir, npr. Prihodi pregled "ukupnoPrihod"/Porez "ukupnoMesecno" - dve
// različite stvari pod istim imenom bi zbunile model, zato su imena ovde namerno razdvojena).
export const MAKS_STAVKI_PO_ALATU = 20;

export function isecistavke<T>(stavke: T[]): { stavke: T[]; ukupnoStavki: number } {
  return { stavke: stavke.slice(0, MAKS_STAVKI_PO_ALATU), ukupnoStavki: stavke.length };
}

// Parsira ISO datum iz ulaza modela (string) - undefined kad polje nije poslato, null kad JESTE poslato
// ali nije ispravan datum (poziv tad treba da vrati {ok:false}, ne da tiho padne na podrazumevanu vrednost).
export function parsirajOpcioniIsoDatum(x: unknown): Date | null | undefined {
  if (x === undefined || x === null) return undefined;
  if (typeof x !== "string") return null;
  const d = new Date(x);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function jeNepraznString(x: unknown): x is string {
  return typeof x === "string" && x.trim().length > 0;
}

// Svako novčano polje u celoj bazi (Income.amount, InvoiceItem.price, BankEmail.amount, TaxObligation.
// monthlyAmount, ...) je ceo broj u NAJMANJOJ jedinici valute (para za RSD, cent za EUR/USD/GBP/CHF - sve
// valute koje ovaj projekat podržava, videti kursevi/tipovi.ts DOZVOLJENE_VALUTE, imaju tačno 2 decimale
// po ISO 4217, pa je deljenje sa 100 ispravno za SVAKU od njih bez izuzetka - proveriti ponovo SAMO ako
// se doda valuta bez 2 decimale, npr. JPY). AI alati (za razliku od ostatka aplikacije, koji iznos u
// najmanjoj jedinici čuva/računa interno i tek UI deli sa 100 za prikaz) vraćaju model-u već PRETVOREN
// broj u glavnoj jedinici (zadatak: "model se može zbuniti i pokazati iznos 100x veći/manji") - ovo je
// JEDINO mesto koje to radi, nijedan alat ne deli ručno. toFixed(2) pa Number(...) (ne samo /100) da se
// izbegne plutajuća tačka koja za pojedine vrednosti vraća npr. 123.44999999999999 umesto 123.45.
export function naGlavnuJedinicu(minorna: number): number {
  return Number((minorna / 100).toFixed(2));
}

const MAKS_DUZINA_TEKSTA_TRECE_STRANE = 120;

function ukloniKontrolneKaraktereISazmiRazmake(tekst: string): string {
  // Kontrolni karakteri (uključujući \n/\r/\t) -> razmak (ne prazan string - da se reči ne zalepe), pa
  // sažimanje niza razmaka u jedan.
  return tekst.replace(/[\x00-\x1F\x7F]/g, " ").replace(/\s+/g, " ").trim();
}

// Maskira ono što LIČI na broj računa/poziv na broj/IBAN u slobodnom tekstu koji je napisala treća strana
// (npr. subject mejla banke) - NE dira kratke brojeve (iznosi do 7 cifara, godine), jer bi inače uništila
// čitljivost običnog teksta (zadatak, tačka a).
function maskirajDugeNizoveCifara(tekst: string): string {
  // IBAN oblik (2 slova + 2 cifre + dug alfanumerički niz, npr. "RS35123456789012345678") - PRE opšteg
  // pravila ispod, inače bi slova (RS/DE/...) ostala vidljiva, maskirale bi se samo cifre unutra.
  let rezultat = tekst.replace(/\b[A-Za-z]{2}\d{2}[A-Za-z0-9]{10,}\b/g, "[sakriveno]");

  // Bilo koji niz od 8+ cifara - dozvoljeni separatori IZMEĐU grupa cifara su razmak/crtica/tačka
  // (zadatak), npr. "160-0000000000000-00" ili "060 123 4567". Drugi separatori (npr. "/" u broju
  // fakture "25/26-11") NAMERNO prekidaju niz - svaka grupa tad ostaje kratka i netaknuta.
  rezultat = rezultat.replace(/\d[\d \-.]*\d|\d/g, (podudaranje) => {
    const brojCifara = (podudaranje.match(/\d/g) ?? []).length;
    return brojCifara >= 8 ? "[sakriveno]" : podudaranje;
  });

  return rezultat;
}

// Samo sečenje dužine + čišćenje kontrolnih karaktera (BEZ maskiranja cifara) - za polja koja tehnički
// nisu slobodan tekst treće strane (npr. broj fakture, aplikacija ga generiše u fiksnom formatu), ali
// zadatak ipak traži osnovnu higijenu dužine/kontrolnih karaktera na svakom polju koje izlazi iz alata.
export function ocistiTekst(tekst: string, maksDuzina: number = MAKS_DUZINA_TEKSTA_TRECE_STRANE): string {
  const ocisceno = ukloniKontrolneKaraktereISazmiRazmake(tekst);
  return ocisceno.length > maksDuzina ? ocisceno.slice(0, maksDuzina) : ocisceno;
}

// Pun tretman za tekst koji je napisala treća strana i koji AI alat vraća modelu kao PODATAK (nikad kao
// uputstvo) - čišćenje kontrolnih karaktera, maskiranje dugih nizova cifara (broj računa/poziv na broj/
// IBAN), pa sečenje na maksDuzina. Sečenje je NAMERNO POSLE maskiranja (zadatak) - da se dugačak broj ne
// prepolovi tačno na granici od 120 karaktera i ostavi pola cifara vidljivo.
export function sanitizujTekstTrecihStrana(tekst: string, maksDuzina: number = MAKS_DUZINA_TEKSTA_TRECE_STRANE): string {
  const ocisceno = maskirajDugeNizoveCifara(ukloniKontrolneKaraktereISazmiRazmake(tekst));
  return ocisceno.length > maksDuzina ? ocisceno.slice(0, maksDuzina) : ocisceno;
}
