// AI knjigovođa, Korak 1 od 3 - alat "fakture_lista": spisak faktura sa filterima status/klijent/period,
// ISTI status kao svuda u aplikaciji (efektivniStatus - "kasni" je izvedeno, ne upisano polje, videti
// invoice-status.ts). Samo čitanje.
import { getInvoicesForUser } from "../invoices";
import { efektivniStatus, izracunajUkupno, rokFakture, type EfektivniStatus, type StatusFakture } from "../invoice-status";
import {
  isecistavke,
  jeNepraznString,
  naGlavnuJedinicu,
  ocistiTekst,
  parsirajOpcioniIsoDatum,
  sanitizujTekstTrecihStrana,
  type DefinicijaAlata,
  type KontekstAlata,
  type RezultatAlata,
} from "./tipovi";

const DOZVOLJENI_STATUSI: EfektivniStatus[] = ["nacrt", "poslata", "placena", "kasni"];

export const definicija: DefinicijaAlata = {
  name: "fakture_lista",
  description:
    "Spisak faktura, najnovije prvo (najviše 20). Filteri: status (nacrt/poslata/placena/kasni), deo naziva klijenta, period izdavanja (od/do). Vraća broj fakture, klijenta, iznos, valutu, datum izdavanja i rok. Iznosi su u glavnoj jedinici valute (npr. dinari, evri), ne u parama ili centima.",
  input_schema: {
    type: "object",
    properties: {
      status: { type: "string", enum: DOZVOLJENI_STATUSI, description: "Filter po statusu." },
      klijent: { type: "string", description: "Deo naziva klijenta za filter (opciono)." },
      od: { type: "string", description: "Početak perioda izdavanja, ISO datum (opciono)." },
      do: { type: "string", description: "Kraj perioda izdavanja, ISO datum (opciono)." },
    },
    additionalProperties: false,
  },
};

export async function izvrsi(ulaz: unknown, kontekst: KontekstAlata): Promise<RezultatAlata> {
  const sirovi = (ulaz ?? {}) as Record<string, unknown>;

  if (sirovi.status !== undefined && !DOZVOLJENI_STATUSI.includes(sirovi.status as EfektivniStatus)) {
    return { ok: false, poruka: "Polje 'status' mora biti jedno od: nacrt, poslata, placena, kasni." };
  }
  const statusFilter = sirovi.status as EfektivniStatus | undefined;

  const odDatum = parsirajOpcioniIsoDatum(sirovi.od);
  if (odDatum === null) return { ok: false, poruka: "Polje 'od' nije ispravan datum." };
  const doDatum = parsirajOpcioniIsoDatum(sirovi.do);
  if (doDatum === null) return { ok: false, poruka: "Polje 'do' nije ispravan datum." };

  const klijentFilter = jeNepraznString(sirovi.klijent) ? sirovi.klijent.trim().toLowerCase() : null;

  const danas = new Date();
  const fakture = await getInvoicesForUser(kontekst.userId);

  const redovi = fakture
    .map((f) => ({
      broj: f.number,
      klijent: f.client.name,
      iznos: izracunajUkupno(f.items),
      valuta: f.currency,
      datum: f.issueDate,
      rok: rokFakture(f.issueDate, f.dueDays),
      status: efektivniStatus(f.status as StatusFakture, f.issueDate, f.dueDays, danas),
    }))
    .filter((f) => !statusFilter || f.status === statusFilter)
    .filter((f) => !klijentFilter || f.klijent.toLowerCase().includes(klijentFilter))
    .filter((f) => !odDatum || f.datum.getTime() >= odDatum.getTime())
    .filter((f) => !doDatum || f.datum.getTime() <= doDatum.getTime())
    .sort((a, b) => b.datum.getTime() - a.datum.getTime())
    .map((f) => ({
      // broj fakture je generiše aplikacija (invoice-numbering.ts), ne treća strana - samo osnovna
      // higijena (dužina/kontrolni karakteri), BEZ maskiranja cifara (to bi uništilo sam broj fakture).
      broj: ocistiTekst(f.broj),
      // naziv klijenta je slobodan tekst koji je uneo korisnik - MOŽE sadržati zalepljen broj računa/IBAN.
      klijent: sanitizujTekstTrecihStrana(f.klijent),
      iznos: naGlavnuJedinicu(f.iznos),
      valuta: f.valuta,
      datum: f.datum.toISOString().slice(0, 10),
      rok: f.rok.toISOString().slice(0, 10),
      status: f.status,
    }));

  const { stavke, ukupnoStavki } = isecistavke(redovi);
  return { ok: true, podaci: { fakture: stavke, ukupnoStavki } };
}
