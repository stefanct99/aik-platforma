// Mejlovi banke, Korak 8d - server validacija potpisa (uploadovan preko "Nacrtaj" ILI generisan preko
// "Ukucaj ime" - ISTI prolaz za oba, zadatak: "Nemoj verovati klijentu"). Samo PNG, najviše 500KB, mora da
// se dekodira, odbij prazan (bez ijednog neprozirnog piksela), normalizuj najdužu stranicu na 600px. Uvek
// PONOVO iscrtava kroz canvas (ne čuva ulazne bajtove direktno) - dekodiranje+reenkodiranje odbacuje svaki
// skriveni/zlonameran deo originalnog fajla, čuva se samo stvarno dekodirana slika.
import { createCanvas, loadImage } from "@napi-rs/canvas";

export const MAX_BAJTOVA_POTPISA = 500 * 1024;
export const MAX_DUZA_STRANICA_POTPISA = 600;
const MIN_DIMENZIJA_POTPISA = 4;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type RezultatValidacijePng = { ok: true; png: Buffer } | { ok: false; greska: string };

function jePngPotpis(bajtovi: Buffer): boolean {
  return bajtovi.length >= 8 && bajtovi.subarray(0, 8).equals(PNG_MAGIC);
}

export async function validirajINormalizujPotpisPng(bajtovi: Buffer): Promise<RezultatValidacijePng> {
  if (bajtovi.length === 0) return { ok: false, greska: "Fajl je prazan." };
  if (bajtovi.length > MAX_BAJTOVA_POTPISA) return { ok: false, greska: "Fajl je prevelik (najviše 500 KB)." };
  if (!jePngPotpis(bajtovi)) return { ok: false, greska: "Fajl mora biti PNG." };

  let slika: Awaited<ReturnType<typeof loadImage>>;
  try {
    slika = await loadImage(bajtovi);
  } catch {
    return { ok: false, greska: "Fajl nije moguće učitati kao sliku." };
  }

  if (slika.width < MIN_DIMENZIJA_POTPISA || slika.height < MIN_DIMENZIJA_POTPISA) {
    return { ok: false, greska: "Slika je premala." };
  }

  const razmera = Math.min(1, MAX_DUZA_STRANICA_POTPISA / Math.max(slika.width, slika.height));
  const sirina = Math.max(1, Math.round(slika.width * razmera));
  const visina = Math.max(1, Math.round(slika.height * razmera));

  const canvas = createCanvas(sirina, visina);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(slika, 0, 0, sirina, visina);

  const imageData = ctx.getImageData(0, 0, sirina, visina);
  let imaNeprozirnihPiksela = false;
  for (let i = 3; i < imageData.data.length; i += 4) {
    if (imageData.data[i] > 0) {
      imaNeprozirnihPiksela = true;
      break;
    }
  }
  if (!imaNeprozirnihPiksela) return { ok: false, greska: "Potpis je prazan." };

  return { ok: true, png: canvas.toBuffer("image/png") };
}
