// Korak "Mejlovi banke 8c" - format brojeva/datuma po VRSTI obrasca, kao JEDNA konfigurisana funkcija
// (zadatak: "ne razbacano po kodu"). Primeri iz zadatka: obaveštenje devizno "1919,97" (zarez, bez
// razdvajanja hiljada), zahtev "1919.97" (tačka, bez razdvajanja hiljada), obaveštenje dinarsko
// "271,136.78 RSD" (zarez za hiljade, tačka za decimale, sufiks RSD - kako banka ispisuje dinarski iznos).
import type { VrstaObrasca } from "./mapa-obrasca";

export function formatirajIznosZaObrazac(vrsta: VrstaObrasca, broj: number): string {
  const dvoDecimale = broj.toFixed(2);
  if (vrsta === "obavestenje_devizno") {
    return dvoDecimale.replace(".", ",");
  }
  if (vrsta === "zahtev_prodaja_deviza") {
    return dvoDecimale;
  }
  if (vrsta === "obavestenje_dinarsko") {
    const [celi, decimalni] = dvoDecimale.split(".");
    const celiSaHiljadama = celi.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return `${celiSaHiljadama}.${decimalni} RSD`;
  }
  return dvoDecimale;
}

// dd.mm.yyyy. - ista konvencija (tačka na kraju) kao recenicaDatumValute u mejl-banke-obrada-db.ts.
export function formatirajDatumZaObrazac(datum: Date): string {
  const dan = String(datum.getDate()).padStart(2, "0");
  const mesec = String(datum.getMonth() + 1).padStart(2, "0");
  const godina = datum.getFullYear();
  return `${dan}.${mesec}.${godina}.`;
}
