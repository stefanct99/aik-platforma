// Mejlovi banke, Korak 8d ("Ukucaj ime", Mb17) - čist test, bez baze.
import { describe, expect, it } from "vitest";
import { generisiPotpisOdImena, TINTA_POTPISA } from "./generisi-potpis";
import { validirajINormalizujPotpisPng } from "./validacija-png";
import { STILOVI_POTPISA } from "./stilovi";

describe("generisiPotpisOdImena", () => {
  it.each(STILOVI_POTPISA)("generiše validan, neprazan PNG za stil '%s'", async (stil) => {
    const png = generisiPotpisOdImena("Test Korisnik", stil);
    expect(png.length).toBeGreaterThan(0);

    const rezultat = await validirajINormalizujPotpisPng(png);
    expect(rezultat.ok).toBe(true);
  });

  it("različiti stilovi daju različite slike za isto ime", () => {
    const slike = STILOVI_POTPISA.map((stil) => generisiPotpisOdImena("Test Korisnik", stil).toString("base64"));
    expect(new Set(slike).size).toBe(STILOVI_POTPISA.length);
  });

  it("ima providnu pozadinu (nije sve neprozirno)", async () => {
    const png = generisiPotpisOdImena("Test Korisnik", STILOVI_POTPISA[0]);
    const { loadImage, createCanvas } = await import("@napi-rs/canvas");
    const slika = await loadImage(png);
    const canvas = createCanvas(slika.width, slika.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(slika, 0, 0);
    const podaci = ctx.getImageData(0, 0, slika.width, slika.height).data;

    let providnih = 0;
    let neprozirnih = 0;
    for (let i = 3; i < podaci.length; i += 4) {
      if (podaci[i] === 0) providnih++;
      else if (podaci[i] > 0) neprozirnih++;
    }
    expect(providnih).toBeGreaterThan(0);
    expect(neprozirnih).toBeGreaterThan(0);
  });

  it("koristi tačnu tintu #1F2A6B (bez omekšanih ivica se vidi makar jedan čist piksel te boje)", async () => {
    const png = generisiPotpisOdImena("I", STILOVI_POTPISA[0]);
    const { loadImage, createCanvas } = await import("@napi-rs/canvas");
    const slika = await loadImage(png);
    const canvas = createCanvas(slika.width, slika.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(slika, 0, 0);
    const podaci = ctx.getImageData(0, 0, slika.width, slika.height).data;

    expect(TINTA_POTPISA.toLowerCase()).toBe("#1f2a6b");
    let imaTacnuBoju = false;
    for (let i = 0; i < podaci.length; i += 4) {
      if (podaci[i] === 0x1f && podaci[i + 1] === 0x2a && podaci[i + 2] === 0x6b && podaci[i + 3] === 255) {
        imaTacnuBoju = true;
        break;
      }
    }
    expect(imaTacnuBoju).toBe(true);
  });

  it("menja se sa unetim imenom (duže ime -> šira slika)", () => {
    const kratko = generisiPotpisOdImena("A", STILOVI_POTPISA[0]);
    const dugacko = generisiPotpisOdImena("Test Korisnik Veoma Dugacko Ime", STILOVI_POTPISA[0]);
    // Ne dekodiramo dimenzije ovde (već pokriveno u drugim testovima) - samo bajtovi, dugačko ime mora dati
    // veći PNG.
    expect(dugacko.length).toBeGreaterThan(kratko.length);
  });
});
