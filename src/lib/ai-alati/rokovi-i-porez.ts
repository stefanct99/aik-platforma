// AI knjigovođa, Korak 1 od 3 - alat "rokovi_i_porez": stavke poreskog rešenja i sledeći rokovi uplate,
// ISTA logika kao glavni ekran "Porez i rokovi" (getPoreskiPregled). Samo čitanje.
import { getPoreskiPregled } from "../porez-pregled-db";
import { naGlavnuJedinicu, type DefinicijaAlata, type KontekstAlata, type RezultatAlata } from "./tipovi";

export const definicija: DefinicijaAlata = {
  name: "rokovi_i_porez",
  description:
    "Stavke poreskog rešenja (porez/doprinosi, mesečni iznosi, da li su plaćeni za najbliži rok) i sledeći rokovi uplate sa iznosima koji ostaju za plaćanje. Podrazumevano za tekuću godinu. Iznosi su u glavnoj jedinici valute (npr. dinari, evri), ne u parama ili centima.",
  input_schema: {
    type: "object",
    properties: {
      godina: { type: "integer", description: "Godina rešenja. Podrazumevano: tekuća godina." },
    },
    additionalProperties: false,
  },
};

export async function izvrsi(ulaz: unknown, kontekst: KontekstAlata): Promise<RezultatAlata> {
  const sirovi = (ulaz ?? {}) as Record<string, unknown>;
  const danas = new Date();

  let godina = danas.getFullYear();
  if (sirovi.godina !== undefined) {
    if (typeof sirovi.godina !== "number" || !Number.isInteger(sirovi.godina) || sirovi.godina < 2000 || sirovi.godina > 2100) {
      return { ok: false, poruka: "Polje 'godina' mora biti ceo broj (npr. 2026)." };
    }
    godina = sirovi.godina;
  }

  const pregled = await getPoreskiPregled(kontekst.userId, godina, danas);
  if (!pregled) {
    return { ok: true, podaci: { postojiResenje: false, godina } };
  }

  return {
    ok: true,
    podaci: {
      postojiResenje: true,
      godina: pregled.godina,
      nacinPlacanja: pregled.nacinPlacanja,
      ukupnoMesecno: naGlavnuJedinicu(pregled.ukupnoMesecno),
      valuta: "RSD",
      stavke: pregled.stavke.map((s) => ({ naziv: s.naziv, iznosMesecno: naGlavnuJedinicu(s.iznosMesecno), placeno: s.placeno })),
      sledeceUplate: pregled.sledeceUplate.map((s) => ({
        mesec: s.kljucMeseca,
        nazivMesecaUsluge: s.nazivMesecaUsluge,
        rok: s.rok.toISOString().slice(0, 10),
        ukupno: naGlavnuJedinicu(s.ukupno),
        preostalo: naGlavnuJedinicu(s.preostalo),
      })),
    },
  };
}
