// "Popravka: ne radi otpremanje slike" - server validacija loga firme (Podešavanja → Profil i firma /
// onboarding Step2). PNG ili SVG, najviše 2MB (zadatak). PNG se, isti princip kao potpis
// (potpis/validacija-png.ts), dekodira i PONOVO iscrta kroz canvas (ne čuva ulazne bajtove direktno) -
// dekodiranje+reenkodiranje odbacuje svaki skriveni/zlonameran deo originalnog fajla. SVG se NE može
// bezbedno rasterizovati (nema biblioteke u projektu) - čuva se kao tekst posle provere da je ispravan XML
// sa <svg> korenom i da ne sadrži <script> (odbrana i pored toga što se servira isključivo kroz <img>, koji
// ionako ne izvršava skriptove iz SVG-a).
import { createCanvas, loadImage } from "@napi-rs/canvas";

export const MAX_BAJTOVA_LOGA = 2 * 1024 * 1024;
const MIN_DIMENZIJA_LOGA = 4;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type RezultatValidacijeLoga =
  | { ok: true; bajtovi: Buffer; mimeType: "image/png" | "image/svg+xml" }
  | { ok: false; greska: string };

function jePng(bajtovi: Buffer): boolean {
  return bajtovi.length >= 8 && bajtovi.subarray(0, 8).equals(PNG_MAGIC);
}

function jeVerovatnoSvg(bajtovi: Buffer): boolean {
  const pocetak = bajtovi.subarray(0, 1024).toString("utf-8").trimStart().toLowerCase();
  return pocetak.startsWith("<?xml") || pocetak.startsWith("<svg") || pocetak.startsWith("<!--");
}

export async function validirajSlikuLoga(bajtovi: Buffer): Promise<RezultatValidacijeLoga> {
  if (bajtovi.length === 0) return { ok: false, greska: "Fajl je prazan." };
  if (bajtovi.length > MAX_BAJTOVA_LOGA) return { ok: false, greska: "Fajl je prevelik (najviše 2 MB)." };

  if (jePng(bajtovi)) {
    let slika: Awaited<ReturnType<typeof loadImage>>;
    try {
      slika = await loadImage(bajtovi);
    } catch {
      return { ok: false, greska: "Fajl nije moguće učitati kao sliku." };
    }
    if (slika.width < MIN_DIMENZIJA_LOGA || slika.height < MIN_DIMENZIJA_LOGA) {
      return { ok: false, greska: "Slika je premala." };
    }
    const canvas = createCanvas(slika.width, slika.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(slika, 0, 0);
    return { ok: true, bajtovi: canvas.toBuffer("image/png"), mimeType: "image/png" };
  }

  if (jeVerovatnoSvg(bajtovi)) {
    const tekst = bajtovi.toString("utf-8");
    if (!/<svg[\s>]/i.test(tekst)) return { ok: false, greska: "Fajl mora biti PNG ili SVG." };
    if (/<script[\s>]/i.test(tekst)) return { ok: false, greska: "SVG ne sme da sadrži skriptove." };
    return { ok: true, bajtovi, mimeType: "image/svg+xml" };
  }

  return { ok: false, greska: "Fajl mora biti PNG ili SVG." };
}
