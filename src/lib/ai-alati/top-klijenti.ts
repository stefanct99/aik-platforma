// AI knjigovođa, Korak 1 od 3 - alat "top_klijenti": udeo klijenata u prihodu, ISTA logika kao kartica
// "Udeo klijenata" (Korak 9g) - izracunajUdeoKlijenata, klizni period od 365 dana unazad od datuma (ta
// funkcija ne podržava proizvoljan "od/do" opseg - prošireno na proizvoljan period bi udvostručilo logiku
// sa knjiga-prihoda ekranom, odluka: ponovo koristi POSTOJEĆU funkciju kao što je zadatak i tražio,
// vidi izveštaj). Samo čitanje.
import { getPrihodiZaKorisnika } from "../prihodi-db";
import { redoviZaZbir } from "../prihodi";
import { izracunajUdeoKlijenata } from "../udeo-klijenata";
import {
  isecistavke,
  naGlavnuJedinicu,
  parsirajOpcioniIsoDatum,
  sanitizujTekstTrecihStrana,
  type DefinicijaAlata,
  type KontekstAlata,
  type RezultatAlata,
} from "./tipovi";

export const definicija: DefinicijaAlata = {
  name: "top_klijenti",
  description:
    "Udeo klijenata u prihodu za period od 365 dana unazad od datuma (isti klizni prozor kao limit za paušalce) - koji klijenti najviše donose, u procentima i RSD protivvrednosti, opadajuće. Iznosi su u glavnoj jedinici valute (npr. dinari, evri), ne u parama ili centima.",
  input_schema: {
    type: "object",
    properties: {
      datum: {
        type: "string",
        description: "Datum do kog se računa period od 365 dana unazad, u ISO obliku. Podrazumevano: danas.",
      },
    },
    additionalProperties: false,
  },
};

export async function izvrsi(ulaz: unknown, kontekst: KontekstAlata): Promise<RezultatAlata> {
  const sirovi = (ulaz ?? {}) as Record<string, unknown>;
  const datum = parsirajOpcioniIsoDatum(sirovi.datum);
  if (datum === null) return { ok: false, poruka: "Polje 'datum' nije ispravan datum." };
  const danas = datum ?? new Date();

  const redovi = redoviZaZbir(await getPrihodiZaKorisnika(kontekst.userId, danas));
  const rezultat = izracunajUdeoKlijenata(
    redovi.map((r) => ({ datum: new Date(r.datumIso), iznosRsd: r.iznosRsd, klijentId: r.klijentId, klijentIme: r.klijentIme })),
    danas,
  );

  const { stavke, ukupnoStavki } = isecistavke(rezultat.klijenti);
  // klijentIme je slobodan naziv koji je uneo korisnik - MOŽE sadržati zalepljen broj računa/IBAN.
  const klijenti = stavke.map((k) => ({
    ...k,
    klijentIme: sanitizujTekstTrecihStrana(k.klijentIme),
    iznos: naGlavnuJedinicu(k.iznos),
  }));

  return {
    ok: true,
    podaci: {
      ukupnoPrihod: naGlavnuJedinicu(rezultat.ukupno),
      valuta: "RSD",
      klijenti,
      ukupnoStavki,
    },
  };
}
