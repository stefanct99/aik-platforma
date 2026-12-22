// Determinističko čitanje Excel (.xlsx) i CSV fajlova za uvoz podataka (zadatak tačka 2) - koristi
// postojeću "xlsx" biblioteku (već u package.json, SheetJS - čita i CSV, ne samo .xlsx). Bez baze, bez
// mreže - čista transformacija bajtova u kandidate (uvoz-podataka/tipovi.ts), isti princip odvajanja kao
// svuda u projektu (upis radi uvoz-db.ts).
import * as XLSX from "xlsx";
import { normalizujDecimalniZapis } from "../porez-resenje";
import { mapirajZaglavlja, type KljucKolone } from "./kolone-mapiranje";
import {
  oceniFakturu,
  oceniUplatu,
  type KandidatFakture,
  type KandidatUplate,
  type RezultatParsiranjaTabele,
} from "./tipovi";

export type RezultatCitanjaFajla = { ok: true; tabele: RezultatParsiranjaTabele } | { ok: false; razlog: string };

// Minimalno 1 kolona prepoznata I bar broj fakture/klijent/iznos/datum (bar DVE od te četiri) - inače je
// red/list "ne liči na tabelu" (npr. prazan list, naslovna stranica), ne greška u pojedinačnim poljima.
function izgledaKaoUpotrebljivoZaglavlje(kolone: Map<number, KljucKolone>): boolean {
  return kolone.size >= 2;
}

function celijaUTekst(vrednost: unknown): string {
  if (vrednost === null || vrednost === undefined) return "";
  if (vrednost instanceof Date) return vrednost.toISOString();
  return String(vrednost).trim();
}

// Datum: Date objekat (xlsx sa cellDates:true za stvarno tipizirane datumske ćelije) ILI tekst u
// uobičajenim oblicima - ISO (2026-01-14), srpski sa tačkama (14.01.2026. ili 14.1.2026) ili sa kosim
// crtama (14/01/2026 - DAN/MESEC/GODINA, srpska konvencija, PRETPOSTAVKA navedena u izveštaju: fajl sa
// američkim MM/DD/YYYY zapisom bi se pogrešno pročitao).
function parsirajDatumCelije(vrednost: unknown): Date | null {
  if (vrednost instanceof Date) {
    return Number.isNaN(vrednost.getTime()) ? null : vrednost;
  }
  const tekst = celijaUTekst(vrednost);
  if (!tekst) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(tekst);
  if (iso) {
    const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const saTackamaIliCrtama = /^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})\.?$/.exec(tekst);
  if (saTackamaIliCrtama) {
    const dan = Number(saTackamaIliCrtama[1]);
    const mesec = Number(saTackamaIliCrtama[2]);
    const godina = Number(saTackamaIliCrtama[3]);
    if (mesec < 1 || mesec > 12 || dan < 1 || dan > 31) return null;
    const d = new Date(Date.UTC(godina, mesec - 1, dan));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

// Iznos: broj (xlsx numerička ćelija - već u glavnoj jedinici valute, npr. 1200.5) ILI tekst sa srpskim
// ili engleskim decimalnim zapisom ("1.200,50", "1200.50", "1200"). Vraća pare (ceo broj), zaokruženo.
function parsirajIznosCelije(vrednost: unknown): number | null {
  if (typeof vrednost === "number") {
    return Number.isFinite(vrednost) ? Math.round(vrednost * 100) : null;
  }
  const tekst = celijaUTekst(vrednost).replace(/[^\d.,-]/g, "");
  if (!tekst) return null;
  const normalizovano = normalizujDecimalniZapis(tekst);
  const broj = Number(normalizovano);
  return Number.isFinite(broj) ? Math.round(broj * 100) : null;
}

function parsirajValutuCelije(vrednost: unknown): string | null {
  const tekst = celijaUTekst(vrednost).toUpperCase();
  return tekst ? tekst : null;
}

// Jedan "radni list" (xlsx sheet ili ceo CSV fajl) kao niz redova (svaki red je niz ćelija) - prvi
// NEPRAZAN red sa bar 2 neprazne ćelije je zaglavlje, sve posle su podaci. Prazni redovi PRE zaglavlja
// (čest slučaj - naslov/logo u prvom redu nekih izvoznih Excel fajlova) se preskaču.
function parsirajRadniList(aoa: unknown[][]): RezultatParsiranjaTabele {
  const fakture: KandidatFakture[] = [];
  const uplate: KandidatUplate[] = [];

  const indeksZaglavlja = aoa.findIndex((red) => red.filter((c) => celijaUTekst(c)).length >= 2);
  if (indeksZaglavlja === -1) return { fakture, uplate };

  const zaglavljaTekst = aoa[indeksZaglavlja].map(celijaUTekst);
  const { kolone, tipTabele } = mapirajZaglavlja(zaglavljaTekst);
  if (!izgledaKaoUpotrebljivoZaglavlje(kolone)) return { fakture, uplate };

  const vrati = (kljuc: KljucKolone, red: unknown[]): unknown => {
    for (const [i, k] of kolone) if (k === kljuc) return red[i];
    return null;
  };

  for (let i = indeksZaglavlja + 1; i < aoa.length; i++) {
    const red = aoa[i];
    if (!red || red.every((c) => !celijaUTekst(c))) continue; // prazan red - preskače se, nije greška.

    const invoiceNumber = celijaUTekst(vrati("brojFakture", red)) || null;
    const clientName = celijaUTekst(vrati("klijent", red)) || null;
    const amount = parsirajIznosCelije(vrati("iznos", red));
    const currency = parsirajValutuCelije(vrati("valuta", red));

    if (tipTabele === "fakture") {
      const issueDate = parsirajDatumCelije(vrati("datumIzdavanja", red));
      const osnova = { invoiceNumber, clientName, issueDate, amount, currency };
      fakture.push({ ...osnova, parseError: oceniFakturu(osnova) });
    } else {
      const paymentDate = parsirajDatumCelije(vrati("datumUplate", red));
      const osnova = { invoiceNumber, clientName, paymentDate, amount, currency };
      uplate.push({ ...osnova, parseError: oceniUplatu(osnova) });
    }
  }

  return { fakture, uplate };
}

function spojiTabele(a: RezultatParsiranjaTabele, b: RezultatParsiranjaTabele): RezultatParsiranjaTabele {
  return { fakture: [...a.fakture, ...b.fakture], uplate: [...a.uplate, ...b.uplate] };
}

// Ulazna tačka - čita SVE radne listove fajla (xlsx može imati više listova, npr. "Fakture" i "Uplate" u
// istoj radnoj svesci; CSV ima tačno jedan) i spaja kandidate iz svih. "" (prazan fajl, bez ijednog
// upotrebljivog zaglavlja) NIJE greška čitanja fajla - vraća se ok:true sa praznim nizovima, prikazuje se
// kao fajl bez redova (zadatak: pregled "0 faktura/uplata" radije nego lažna poruka o grešci fajla).
export function procitajExcelIliCsv(bajtovi: Buffer, tip: "xlsx" | "csv"): RezultatCitanjaFajla {
  let knjiga: XLSX.WorkBook;
  try {
    knjiga =
      tip === "csv"
        ? XLSX.read(bajtovi.toString("utf-8"), { type: "string", cellDates: true, raw: true })
        : XLSX.read(bajtovi, { type: "buffer", cellDates: true, raw: true });
  } catch {
    return { ok: false, razlog: tip === "xlsx" ? "Excel fajl je oštećen ili nije validan." : "CSV fajl nije moguće pročitati." };
  }

  if (knjiga.SheetNames.length === 0) {
    return { ok: false, razlog: "Fajl ne sadrži nijedan list sa podacima." };
  }

  let tabele: RezultatParsiranjaTabele = { fakture: [], uplate: [] };
  for (const ime of knjiga.SheetNames) {
    const list = knjiga.Sheets[ime];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(list, { header: 1, raw: true, defval: null });
    tabele = spojiTabele(tabele, parsirajRadniList(aoa));
  }
  return { ok: true, tabele };
}
