// "Poslednje uplate" (Početna, spec 7.2 tačka 4, frejm Poc2/Dash4_*): poslednje 3 uplate POVEZANE sa
// fakturom (prototip referenca/prototip/js/pocetna.js PoslednjeUplateCard: "last 5 incomes (not
// noInvoice)" - ovde 3, po zadatku). Uplate bez fakture ("Uplata bez fakture") OSTAJU van ove liste - one
// su već obrađene/knjižene (korisnik je izabrao da ih ne povezuje), razlikuje se od "Čeka tebe" stavke
// "Uplata od X / Nemam fakturu" koja dolazi iz NEPOTVRĐENOG mejla banke (src/lib/pocetna-ceka-tebe.ts),
// ne iz već upisanog prihoda.
const MESECI_SR_KRATKO = [
  "jan",
  "feb",
  "mart",
  "apr",
  "maj",
  "jun",
  "jul",
  "avg",
  "sep",
  "okt",
  "nov",
  "dec",
];

export type PrihodUlaz = {
  id: string;
  datumIso: string;
  valuta: string;
  iznos: number;
  iznosRsd: number | null;
  klijentId: string | null;
  klijentIme: string | null;
  brojFakture: string | null;
};

export type UplataZaPrikaz = {
  id: string;
  klijentId: string;
  // null samo odbrambeno (uPrihodRed u praksi uvek vraća "Nije poznat") - nikad prazno u prikazu.
  klijentIme: string;
  brojFakture: string;
  datum: Date;
  iznos: number;
  valuta: string;
  iznosRsd: number | null;
};

export function poslednjeUplate(prihodi: PrihodUlaz[], limit = 3): UplataZaPrikaz[] {
  return prihodi
    .filter((p): p is PrihodUlaz & { brojFakture: string } => p.brojFakture != null)
    .slice(0, limit)
    .map((p) => ({
      id: p.id,
      // klijentId je uvek postavljen kad faktura postoji (p.brojFakture != null znači p.invoice postoji,
      // a svaka faktura ima klijenta) - "" je samo odbrambena vrednost, ne treba da se desi.
      klijentId: p.klijentId ?? "",
      klijentIme: p.klijentIme ?? "Nije poznat",
      brojFakture: p.brojFakture,
      datum: new Date(p.datumIso),
      iznos: p.iznos,
      valuta: p.valuta,
      iznosRsd: p.iznosRsd,
    }));
}

function kljucDana(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

// "Danas, 09:12" / "Juče" / "12. nov" (frejm Poc2) - različito od src/lib/obavestenja-vreme.ts
// formatRelativnoVreme (ta je za zvonce, "pre 2 h"/"jutros", ne nosi tačno vreme za "danas").
export function formatDatumUplate(datum: Date, sada: Date): string {
  if (kljucDana(datum) === kljucDana(sada)) {
    const sati = String(datum.getHours()).padStart(2, "0");
    const minuti = String(datum.getMinutes()).padStart(2, "0");
    return `Danas, ${sati}:${minuti}`;
  }
  const juce = new Date(sada);
  juce.setDate(juce.getDate() - 1);
  if (kljucDana(datum) === kljucDana(juce)) return "Juče";

  return `${datum.getDate()}. ${MESECI_SR_KRATKO[datum.getMonth()]}`;
}

// Boja avatara po klijentu (frejm Poc2: tri potvrđene nijanse, ciklično) - nema četvrte potvrđene boje
// nijednim frejmom, zato se ciklus ponavlja umesto da se izmišlja nova nijansa za četvrtog+ klijenta.
const BROJ_BOJA_AVATARA = 3;

export function indeksBojeAvatara(klijentId: string): number {
  let hash = 0;
  for (let i = 0; i < klijentId.length; i++) {
    hash = (hash * 31 + klijentId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % BROJ_BOJA_AVATARA;
}
