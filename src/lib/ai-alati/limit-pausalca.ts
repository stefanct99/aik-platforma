// AI knjigovođa, Korak 1 od 3 - alat "limit_pausalca": koliko je iskorišćeno od godišnjeg limita za
// paušalno oporezivanje, klizni prozor od 365 dana (ISTA logika kao kartica Limita na Početnoj/Knjizi
// prihoda - izracunajPausalniLimit, redoviZaZbir). Samo čitanje.
import { getPrihodiZaKorisnika } from "../prihodi-db";
import { redoviZaZbir } from "../prihodi";
import { izracunajPausalniLimit } from "../pausalni-limit";
import { naGlavnuJedinicu, parsirajOpcioniIsoDatum, type DefinicijaAlata, type KontekstAlata, type RezultatAlata } from "./tipovi";

export const definicija: DefinicijaAlata = {
  name: "limit_pausalca",
  description:
    "Koliko je korisnik iskoristio od godišnjeg limita za paušalno oporezivanje (6.000.000 din), računato kao klizni period od 365 dana unazad od datuma. Vraća ukupan potvrđen prihod u tom periodu, procenat limita i koliko još preostaje. Iznosi su u glavnoj jedinici valute (npr. dinari, evri), ne u parama ili centima.",
  input_schema: {
    type: "object",
    properties: {
      datum: {
        type: "string",
        description: "Datum do kog se računa period od 365 dana unazad, u ISO obliku (npr. '2026-12-26'). Podrazumevano: danas.",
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
  const rezultat = izracunajPausalniLimit(
    redovi.map((r) => ({ datum: new Date(r.datumIso), iznosRsd: r.iznosRsd })),
    danas,
  );

  return {
    ok: true,
    podaci: {
      ukupnoPrihod: naGlavnuJedinicu(rezultat.ukupno),
      limit: naGlavnuJedinicu(rezultat.limit),
      procenat: rezultat.procenat,
      preostalo: naGlavnuJedinicu(rezultat.preostalo),
      valuta: "RSD",
    },
  };
}
