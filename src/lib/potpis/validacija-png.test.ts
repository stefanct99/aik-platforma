// Mejlovi banke, Korak 8d (potpis - validacija uploada) - čist test, bez baze. Fixture PNG-ovi se prave
// ovde preko @napi-rs/canvas (ista biblioteka kao validacija-png.ts), ne čitaju se iz fajla - nema potrebe
// za binarnim fixture-ima u repou za ovoliko jednostavne slučajeve.
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { MAX_BAJTOVA_POTPISA, MAX_DUZA_STRANICA_POTPISA, validirajINormalizujPotpisPng } from "./validacija-png";

function nacrtanPng(sirina = 40, visina = 20): Buffer {
  const canvas = createCanvas(sirina, visina);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1F2A6B";
  ctx.fillRect(2, 2, sirina - 4, visina - 4);
  return canvas.toBuffer("image/png");
}

function praznaPng(sirina = 40, visina = 20): Buffer {
  // Providan canvas bez ijednog poteza - @napi-rs/canvas je providan po podrazumevanoj vrednosti (bez
  // fillRect-a), isto kao ostatak koda u potpis/ (generisi-potpis.ts).
  return createCanvas(sirina, visina).toBuffer("image/png");
}

describe("validirajINormalizujPotpisPng", () => {
  it("prihvata ispravan PNG sa neprozirnim pikselima", async () => {
    const rezultat = await validirajINormalizujPotpisPng(nacrtanPng());
    expect(rezultat.ok).toBe(true);
    if (rezultat.ok) expect(rezultat.png.length).toBeGreaterThan(0);
  });

  it("odbija prazan fajl", async () => {
    const rezultat = await validirajINormalizujPotpisPng(Buffer.alloc(0));
    expect(rezultat.ok).toBe(false);
  });

  it("odbija fajl koji nije PNG (loš tip)", async () => {
    const rezultat = await validirajINormalizujPotpisPng(Buffer.from("ovo nije png, samo tekst"));
    expect(rezultat.ok).toBe(false);
  });

  it("odbija fajl preko 500 KB", async () => {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const prevelik = Buffer.concat([pngMagic, Buffer.alloc(MAX_BAJTOVA_POTPISA)]);
    const rezultat = await validirajINormalizujPotpisPng(prevelik);
    expect(rezultat.ok).toBe(false);
  });

  it("odbija oštećen PNG (ispravan magic broj, pokvareni podaci)", async () => {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const osteceno = Buffer.concat([pngMagic, Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])]);
    const rezultat = await validirajINormalizujPotpisPng(osteceno);
    expect(rezultat.ok).toBe(false);
  });

  it("odbija potpuno providnu (praznu) sliku", async () => {
    const rezultat = await validirajINormalizujPotpisPng(praznaPng());
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.greska).toBeDefined();
  });

  it("normalizuje veliku sliku na najdužu stranicu od 600px", async () => {
    const rezultat = await validirajINormalizujPotpisPng(nacrtanPng(2000, 500));
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const slika = await import("@napi-rs/canvas").then((m) => m.loadImage(rezultat.png));
    expect(Math.max(slika.width, slika.height)).toBeLessThanOrEqual(MAX_DUZA_STRANICA_POTPISA);
  });

  it("ne menja sliku koja je već manja od granice", async () => {
    const rezultat = await validirajINormalizujPotpisPng(nacrtanPng(100, 50));
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const slika = await import("@napi-rs/canvas").then((m) => m.loadImage(rezultat.png));
    expect(slika.width).toBe(100);
    expect(slika.height).toBe(50);
  });
});
