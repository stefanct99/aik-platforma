import { randomInt } from "node:crypto";

// Spec 1.5: domen je "tvojaiknjigovodja.rs", adresa za prijem "<korisnik>@prijem.tvojaiknjigovodja.rs".
// Domen još nije stvaran (nema pravog mejl servisa), zato je konstanta iz env promenljive sa
// podrazumevanom vrednošću, ne hardkodovana za svaku upotrebu.
export const INBOUND_MAIL_DOMAIN = process.env.INBOUND_MAIL_DOMAIN || "prijem.tvojaiknjigovodja.rs";

function translit(tekst: string): string {
  return tekst
    .replace(/[čć]/g, "c")
    .replace(/đ/g, "dj")
    .replace(/š/g, "s")
    .replace(/ž/g, "z");
}

export function slugifyBusinessName(name: string): string {
  const osnovno = translit(name.toLowerCase())
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
  return osnovno || "firma";
}

const ALFABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function generateInboundCode(duzina = 4): string {
  let kod = "";
  for (let i = 0; i < duzina; i++) {
    kod += ALFABET[randomInt(ALFABET.length)];
  }
  return kod;
}

export function composeInboundAddress(slug: string, code: string): string {
  return `${slug}-${code}@${INBOUND_MAIL_DOMAIN}`;
}

// Korak 10e-9: rastavlja adresu primljenog mejla ("to") na (slug, kod) - obrnuto od composeInboundAddress
// iznad. Lokalni deo je "<slug>-<kod>" - KOD je poslednji deo POSLE POSLEDNJE crtice (slug sâm MOŽE
// sadržati crtice, zato ne sme naivan split("-")[0]/[1]). Domen mora biti TAČNO INBOUND_MAIL_DOMAIN
// (bez razlike velikih/malih slova) - bilo šta drugo nije naša adresa za prijem, null (nepoznata adresa).
export function rasclaniInboundAdresu(adresa: string): { slug: string; code: string } | null {
  const na = adresa.indexOf("@");
  if (na <= 0) return null;
  const lokalniDeo = adresa.slice(0, na).toLowerCase();
  const domen = adresa.slice(na + 1).toLowerCase();
  if (domen !== INBOUND_MAIL_DOMAIN.toLowerCase()) return null;

  const poslednjaCrtica = lokalniDeo.lastIndexOf("-");
  if (poslednjaCrtica <= 0 || poslednjaCrtica === lokalniDeo.length - 1) return null;
  return { slug: lokalniDeo.slice(0, poslednjaCrtica), code: lokalniDeo.slice(poslednjaCrtica + 1) };
}

// Korak 10e-9: "from" zaglavlje mejla može biti "Ime <adresa@primer.rs>" ili gola adresa - uzima se SAMO
// adresa (poređenje sa mejlom vlasnika firme ne sme zavisiti od prikazanog imena).
export function izvuciMejlAdresu(poljeOd: string): string {
  const poklapanje = poljeOd.match(/<([^>]+)>/);
  return (poklapanje ? poklapanje[1] : poljeOd).trim();
}
