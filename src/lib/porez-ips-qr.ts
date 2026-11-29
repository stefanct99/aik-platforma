// IPS QR kod za poresku uplatu (Korak 10c-3, ekran /porez/placanje/[mesec]) - čista funkcija, bez baze i
// bez slike (generisanje slike je porez-ips-qr-slika.ts). Payload je JEDNA linija teksta, polja razdvojena
// uspravnom crtom, tačno NBS IPS QR format (K/V/C/R/N/I/SF/S/RO).
import { dopuniRacunNa18Cifara, normalizujRacunPrimaoca } from "./racun-primaoca";
import type { VrstaStavke } from "./porez-resenje";

// Primalac je UVEK Poreska uprava (nikad uplatilac - to je firma/korisnik). Izvezeno (Korak 10d-1) - i
// ekran "Trajni nalog u banci" prikazuje ovaj naziv (red "Primalac", jednom na vrhu kartice).
export const NAZIV_PRIMAOCA = "Poreska uprava Republike Srbije";

// Šifra plaćanja iz zvaničnog primera uplatnice u poreskom rešenju Poreske uprave - ISTA za sve četiri
// stavke paušalnog poreza (porez, PIO, zdravstveno, nezaposlenost).
const SIFRA_PLACANJA = "253";

// Svrha uplate po stavci - godina je godina PORESKOG REŠENJA (TaxDecision.year), ne godina meseca
// plaćanja (zadatak - akontacija za decembar npr. dospeva u januaru naredne godine, ali svrha i dalje
// navodi godinu rešenja).
const SVRHA_PO_VRSTI: Record<VrstaStavke, (godinaResenja: number) => string> = {
  porez: (g) => `Porez na paušalni prihod za ${g}`,
  pio: (g) => `Doprinos za PIO za ${g}. godinu`,
  zdravstveno: (g) => `Doprinos za ZDRO za ${g}. godinu`,
  nezaposlenost: (g) => `Doprinos za NEZ za ${g}. godinu`,
};

export type RezultatIpsPayload = { ok: true; payload: string } | { ok: false; razlog: string };

// "I" polje - iznos BEZ hiljadarskog razdvajača, sa zapetom kao decimalnim separatorom, uvek dve
// decimale (npr. para=495000 -> "RSD4950,00") - NBS IPS QR format, različito od formatNovacPuno (koji je
// za prikaz korisniku, sa hiljadarskom tačkom i " din" sufiksom).
function formatIznosIPS(iznosPara: number): string {
  const iznos = iznosPara / 100;
  return `RSD${iznos.toFixed(2).replace(".", ",")}`;
}

export function napraviIpsQrPayload(args: {
  vrsta: VrstaStavke;
  racun: string | null;
  poziv: string | null;
  iznosPara: number;
  godinaResenja: number;
}): RezultatIpsPayload {
  const { vrsta, racun, poziv, iznosPara, godinaResenja } = args;

  if (!racun) return { ok: false, razlog: "Nema računa primaoca za ovu stavku." };
  if (!poziv) return { ok: false, razlog: "Nema poziva na broj za ovu stavku." };

  const racun18 = dopuniRacunNa18Cifara(normalizujRacunPrimaoca(racun));
  if (racun18.length !== 18) {
    return { ok: false, razlog: "Račun primaoca nije ispravnog formata (očekuje se 18 cifara)." };
  }

  // RO - "samo cifre" (zadatak): model i poziv na broj se unose zajedno (npr. "97 11-2026-0481"), u QR
  // ide bez razmaka/crtica ("97112026-0481" -> "9711" ne, nego sve cifre spojene).
  const ro = normalizujRacunPrimaoca(poziv);
  if (ro === "") {
    return { ok: false, razlog: "Poziv na broj ne sadrži nijednu cifru." };
  }

  const payload = [
    "K:PR",
    "V:01",
    "C:1",
    `R:${racun18}`,
    `N:${NAZIV_PRIMAOCA}`,
    `I:${formatIznosIPS(iznosPara)}`,
    `SF:${SIFRA_PLACANJA}`,
    `S:${SVRHA_PO_VRSTI[vrsta](godinaResenja)}`,
    `RO:${ro}`,
  ].join("|");

  return { ok: true, payload };
}
