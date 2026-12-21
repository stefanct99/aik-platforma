// "Čeka tebe" (Početna, spec 7.2 tačka 3, frejm Poc2/Dash4_*): stavke koje traže odluku korisnika.
// Redosled: prvo najhitnije (rokovi - kasne fakture), pa novac (mejlovi banke). Spec/prototip
// (referenca/prototip/js/selectors.js waitingForYouItems) dodaju i "rok za porez" kao treću vrstu stavke
// ovde - ALI frejmovi Dash4_ima (rok za porez dospeva sutra) i Dash4_auto (bez dospevanja) imaju
// IDENTIČNU Čeka tebe karticu (ista 2 stavke, isti redosled) - rok za porez se NE duplira ovde jer je već
// prikazan u kartici "Nadolazeći rokovi" i u rečenici stanja (src/lib/pocetna-status.ts). Frejm pobeđuje
// - ovo je neslaganje prijavljeno u izveštaju.
import { formatNovacPuno } from "./money";

export type VrstaStavkeCekaTebe = "rok" | "novac";
// Boja ikonice (frejm Poc2): "Obrazac za banku" je limeta (isto kao icon-chip token), "Uplata od X" je
// ćilibar/amber (isto kao podsetnik-ikona token) - obe su "novac", ali razlikuju se bojom. Kasna faktura
// (rok) nema frejm u dostupnom setu - crvenkasta nijansa je ista kao "Kasni" značka drugde u aplikaciji
// (badge-danger token), razumna pretpostavka navedena u izveštaju.
export type TonStavkeCekaTebe = "limeta" | "cilibar" | "crvena";

export type StavkaCekaTebe = {
  kljuc: string;
  vrsta: VrstaStavkeCekaTebe;
  ton: TonStavkeCekaTebe;
  naslov: string;
  opis: string;
  cta: string;
  ruta: string;
};

export type KasnaFakturaUlaz = { id: string; number: string; clientName: string };
export type MejlZaPregledUlaz = { id: string };
// predlogBroja: broj fakture najboljeg predloga (src/lib/povezivanje-priliva.ts
// rasporediFaktureZaPovezivanje, prvi element sortirane liste) - null kad nijedna otvorena faktura ne
// postoji da se predloži (prototip nema ovaj slučaj u frejmu, tekst je ipak uzet iz
// referenca/prototip/js/selectors.js kao jedini postojeći izvor za ovu granu).
export type MejlZaPovezivanjeUlaz = {
  id: string;
  naziv: string;
  iznos: number;
  valuta: string;
  predlogBroja: string | null;
};

export function sastaviCekaTebe(ulaz: {
  kasneFakture: KasnaFakturaUlaz[];
  mejloviZaPregled: MejlZaPregledUlaz[];
  mejloviZaPovezivanje: MejlZaPovezivanjeUlaz[];
}): StavkaCekaTebe[] {
  const rokovi: StavkaCekaTebe[] = ulaz.kasneFakture.map((f) => ({
    kljuc: `faktura-${f.id}`,
    vrsta: "rok",
    ton: "crvena",
    naslov: `Faktura ${f.number} kasni`,
    opis: `${f.clientName}, pošalji podsetnik.`,
    cta: "Pošalji podsetnik",
    ruta: `/fakture/${f.id}`,
  }));

  const novac: StavkaCekaTebe[] = [
    ...ulaz.mejloviZaPregled.map((m) => ({
      kljuc: `pregled-${m.id}`,
      vrsta: "novac" as const,
      ton: "limeta" as const,
      naslov: "Obrazac za banku",
      opis: "Spreman, pregledaj pa pošalji.",
      cta: "Pregledaj",
      ruta: `/mejlovi-banke/${m.id}`,
    })),
    ...ulaz.mejloviZaPovezivanje.map((m) =>
      m.predlogBroja
        ? {
            kljuc: `povezivanje-${m.id}`,
            vrsta: "novac" as const,
            ton: "cilibar" as const,
            naslov: `Uplata od ${m.naziv}`,
            opis: `Za fakturu ${m.predlogBroja}?`,
            cta: "Potvrdi",
            ruta: `/mejlovi-banke/${m.id}`,
          }
        : {
            kljuc: `povezivanje-${m.id}`,
            vrsta: "novac" as const,
            ton: "cilibar" as const,
            naslov: `Uplata od ${m.naziv}`,
            opis: `Nemam fakturu za ${formatNovacPuno(m.iznos, m.valuta)}.`,
            cta: "Poveži",
            ruta: `/mejlovi-banke/${m.id}`,
          },
    ),
  ];

  return [...rokovi, ...novac];
}
