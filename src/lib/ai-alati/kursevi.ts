// AI knjigovođa, Korak 1 od 3 - alat "kursevi": srednji kurs NBS za valutu na dan, ISTA funkcija kao
// ostatak aplikacije (getSrednjiKurs - keš pa NBS pa agregator pa null, Korak 9h). Samo čitanje.
import { getSrednjiKurs } from "../kursevi/kursevi-db";
import { DOZVOLJENE_VALUTE } from "../prihodi-db";
import { parsirajOpcioniIsoDatum, type DefinicijaAlata, type RezultatAlata } from "./tipovi";

// Iste valute koje aplikacija uopšte podržava za devizni prihod (prihodi-db.ts) + RSD (kurs uvek 1,
// getSrednjiKurs). Ne proizvoljan ISO 4217 kod - za valutu koju aplikacija ne podržava nema smisla da AI
// uopšte pita za kurs.
const PODRZANE_VALUTE = [...DOZVOLJENE_VALUTE, "RSD"];

export const definicija: DefinicijaAlata = {
  name: "kursevi",
  description: "Srednji kurs Narodne banke Srbije za valutu na zadati dan (podrazumevano: danas).",
  input_schema: {
    type: "object",
    properties: {
      valuta: { type: "string", enum: PODRZANE_VALUTE, description: "Valuta (EUR, USD, GBP, CHF ili RSD)." },
      datum: { type: "string", description: "Dan za koji se traži kurs, ISO datum. Podrazumevano: danas." },
    },
    required: ["valuta"],
    additionalProperties: false,
  },
};

// Nema kontekst parametar (kurs nije vezan za firmu/korisnika - za razliku od ostalih alata ovde),
// dozvoljeno TypeScript-om (funkcija sa manje parametara je podtip DefinicijaIzvrsivogAlata.izvrsi).
export async function izvrsi(ulaz: unknown): Promise<RezultatAlata> {
  const sirovi = (ulaz ?? {}) as Record<string, unknown>;

  if (typeof sirovi.valuta !== "string" || !PODRZANE_VALUTE.includes(sirovi.valuta.toUpperCase())) {
    return { ok: false, poruka: `Polje 'valuta' mora biti jedno od: ${PODRZANE_VALUTE.join(", ")}.` };
  }
  const valuta = sirovi.valuta.toUpperCase();

  const datum = parsirajOpcioniIsoDatum(sirovi.datum);
  if (datum === null) return { ok: false, poruka: "Polje 'datum' nije ispravan datum." };

  const kurs = await getSrednjiKurs(valuta, datum ?? new Date()).catch(() => null);
  if (!kurs) return { ok: true, podaci: { valuta, poznat: false } };

  return {
    ok: true,
    podaci: {
      valuta,
      poznat: true,
      kurs: kurs.rate,
      datumListe: kurs.listDate.toISOString().slice(0, 10),
      izvor: kurs.source,
    },
  };
}
