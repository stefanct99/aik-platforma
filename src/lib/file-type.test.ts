import { describe, expect, it } from "vitest";
import { ekstenzijaZaTip, mimeTipZa, prepoznajTipFajla } from "./file-type";

describe("prepoznajTipFajla", () => {
  it("prepoznaje PDF po magičnim bajtovima (%PDF-)", () => {
    const bajtovi = Buffer.from("%PDF-1.7\n%âãÏÓ\n", "latin1");
    expect(prepoznajTipFajla(bajtovi)).toEqual({ ok: true, tip: "pdf" });
  });

  it("prepoznaje JPEG po magičnim bajtovima (FF D8 FF)", () => {
    const bajtovi = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    expect(prepoznajTipFajla(bajtovi)).toEqual({ ok: true, tip: "jpg" });
  });

  it("prepoznaje PNG po magičnim bajtovima (8-bajtni potpis)", () => {
    const bajtovi = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    expect(prepoznajTipFajla(bajtovi)).toEqual({ ok: true, tip: "png" });
  });

  it("odbija sadržaj koji nije ni PDF ni JPG ni PNG, bez obzira na ekstenziju", () => {
    // Tekstualni fajl preimenovan u "resenje.pdf" - sadržaj odlučuje, ne ime/ekstenzija.
    const bajtovi = Buffer.from("ovo je obican tekst, ne PDF", "utf-8");
    expect(prepoznajTipFajla(bajtovi)).toEqual({
      ok: false,
      razlog: "Fajl mora biti PDF, JPG ili PNG.",
    });
  });

  it("odbija prazan fajl", () => {
    expect(prepoznajTipFajla(Buffer.alloc(0))).toEqual({
      ok: false,
      razlog: "Fajl mora biti PDF, JPG ili PNG.",
    });
  });

  it("odbija fajl kraći od potrebnih magičnih bajtova (ne puca, samo odbija)", () => {
    expect(prepoznajTipFajla(Buffer.from([0xff, 0xd8]))).toEqual({
      ok: false,
      razlog: "Fajl mora biti PDF, JPG ili PNG.",
    });
  });

  it("GIF potpis (nije podržan tip) se ispravno odbija", () => {
    const bajtovi = Buffer.from("GIF89a", "ascii");
    expect(prepoznajTipFajla(bajtovi).ok).toBe(false);
  });
});

describe("ekstenzijaZaTip / mimeTipZa", () => {
  it("vraća tačnu ekstenziju i MIME tip za svaki prepoznati tip", () => {
    expect(ekstenzijaZaTip("pdf")).toBe(".pdf");
    expect(ekstenzijaZaTip("jpg")).toBe(".jpg");
    expect(ekstenzijaZaTip("png")).toBe(".png");
    expect(mimeTipZa("pdf")).toBe("application/pdf");
    expect(mimeTipZa("jpg")).toBe("image/jpeg");
    expect(mimeTipZa("png")).toBe("image/png");
  });
});
