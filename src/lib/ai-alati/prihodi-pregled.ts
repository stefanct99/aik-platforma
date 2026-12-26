// AI knjigovođa, Korak 1 od 3 - alat "prihodi_pregled": ukupan potvrđen prihod (RSD protivvrednost) za
// zadati period, i raščlanjen po mesecu - isti princip kao Knjiga prihoda (redoviZaZbir isključuje
// "na_cekanju" redove, ukupanPrihodUGodini zbraja iznosRsd). Samo čitanje.
import { getPrihodiZaKorisnika } from "../prihodi-db";
import { redoviZaZbir } from "../prihodi";
import { jeNepraznString, naGlavnuJedinicu, parsirajOpcioniIsoDatum, type DefinicijaAlata, type KontekstAlata, type RezultatAlata } from "./tipovi";

export const definicija: DefinicijaAlata = {
  name: "prihodi_pregled",
  description:
    "Ukupan potvrđen prihod (RSD protivvrednost) za zadati period, raščlanjen po mesecu. Opciono filtrira po klijentu (deo naziva, bez razlike velikih/malih slova). Period podrazumevano je tekuća kalendarska godina do danas. Iznosi su u glavnoj jedinici valute (npr. dinari, evri), ne u parama ili centima.",
  input_schema: {
    type: "object",
    properties: {
      od: { type: "string", description: "Početak perioda, ISO datum (npr. '2026-01-01'). Podrazumevano: 1. januar tekuće godine." },
      do: { type: "string", description: "Kraj perioda, ISO datum. Podrazumevano: danas." },
      klijent: { type: "string", description: "Deo naziva klijenta za filter (opciono)." },
    },
    additionalProperties: false,
  },
};

export async function izvrsi(ulaz: unknown, kontekst: KontekstAlata): Promise<RezultatAlata> {
  const sirovi = (ulaz ?? {}) as Record<string, unknown>;

  const doDatum = parsirajOpcioniIsoDatum(sirovi.do);
  if (doDatum === null) return { ok: false, poruka: "Polje 'do' nije ispravan datum." };
  const do_ = doDatum ?? new Date();

  const odDatum = parsirajOpcioniIsoDatum(sirovi.od);
  if (odDatum === null) return { ok: false, poruka: "Polje 'od' nije ispravan datum." };
  const od = odDatum ?? new Date(Date.UTC(do_.getUTCFullYear(), 0, 1));

  if (od.getTime() > do_.getTime()) {
    return { ok: false, poruka: "'od' mora biti pre ili jednako 'do'." };
  }

  const klijentFilter = jeNepraznString(sirovi.klijent) ? sirovi.klijent.trim().toLowerCase() : null;

  const sviRedovi = redoviZaZbir(await getPrihodiZaKorisnika(kontekst.userId, do_));
  const uPeriodu = sviRedovi.filter((r) => {
    const t = new Date(r.datumIso).getTime();
    if (t < od.getTime() || t > do_.getTime()) return false;
    if (klijentFilter && !r.klijentIme?.toLowerCase().includes(klijentFilter)) return false;
    return true;
  });

  const ukupnoPrihod = uPeriodu.reduce((zbir, r) => zbir + (r.iznosRsd ?? 0), 0);

  const poMesecuMapa = new Map<string, number>();
  for (const r of uPeriodu) {
    if (r.iznosRsd == null) continue;
    const mesec = r.datumIso.slice(0, 7); // "YYYY-MM"
    poMesecuMapa.set(mesec, (poMesecuMapa.get(mesec) ?? 0) + r.iznosRsd);
  }
  const poMesecu = Array.from(poMesecuMapa.entries())
    .map(([mesec, iznos]) => ({ mesec, iznos: naGlavnuJedinicu(iznos) }))
    .sort((a, b) => a.mesec.localeCompare(b.mesec));

  return {
    ok: true,
    podaci: {
      od: od.toISOString().slice(0, 10),
      do: do_.toISOString().slice(0, 10),
      ukupnoPrihod: naGlavnuJedinicu(ukupnoPrihod),
      valuta: "RSD",
      poMesecu,
    },
  };
}
