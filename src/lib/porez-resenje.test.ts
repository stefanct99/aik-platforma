// Ručni unos rešenja (Korak 10b-1) - čiste funkcije, bez baze.
import { describe, it, expect } from "vitest";
import { parsirajIznosRucnogUnosa } from "./porez-resenje";

describe("parsirajIznosRucnogUnosa", () => {
  it("prihvata tačku kao decimalni separator", () => {
    expect(parsirajIznosRucnogUnosa("4950.00")).toEqual({ ok: true, iznosPara: 495000 });
  });

  it("prihvata zarez kao decimalni separator", () => {
    expect(parsirajIznosRucnogUnosa("4950,00")).toEqual({ ok: true, iznosPara: 495000 });
  });

  it("prihvata ceo broj (bez decimala)", () => {
    expect(parsirajIznosRucnogUnosa("500")).toEqual({ ok: true, iznosPara: 50000 });
  });

  it("prihvata jednu decimalu", () => {
    expect(parsirajIznosRucnogUnosa("384,7")).toEqual({ ok: true, iznosPara: 38470 });
  });

  it("zaokružuje para pravilno za iznose koji ne dele se tačno", () => {
    expect(parsirajIznosRucnogUnosa("5283,59")).toEqual({ ok: true, iznosPara: 528359 });
  });

  it("odbija prazno polje", () => {
    expect(parsirajIznosRucnogUnosa("")).toEqual({
      ok: false,
      greska: "Iznos mora biti broj veći od 0.",
    });
  });

  it("odbija 0", () => {
    expect(parsirajIznosRucnogUnosa("0")).toEqual({
      ok: false,
      greska: "Iznos mora biti broj veći od 0.",
    });
  });

  it("odbija negativan iznos (nije prihvaćen format - nema minusa)", () => {
    expect(parsirajIznosRucnogUnosa("-100")).toEqual({
      ok: false,
      greska: "Iznos mora biti broj veći od 0.",
    });
  });

  it("odbija tekst koji nije broj", () => {
    expect(parsirajIznosRucnogUnosa("abc")).toEqual({
      ok: false,
      greska: "Iznos mora biti broj veći od 0.",
    });
  });

  it("odbija više od 2 decimale", () => {
    expect(parsirajIznosRucnogUnosa("4950,123")).toEqual({
      ok: false,
      greska: "Iznos može imati najviše 2 decimale.",
    });
  });

  it("odbija iznos preko gornjeg limita", () => {
    const rezultat = parsirajIznosRucnogUnosa("10000000.01");
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.greska).toContain("ne može biti veći od");
  });

  it("prihvata tačno gornji limit", () => {
    expect(parsirajIznosRucnogUnosa("10000000")).toEqual({
      ok: true,
      iznosPara: 1_000_000_000,
    });
  });

  it("zanemaruje razmake oko unosa", () => {
    expect(parsirajIznosRucnogUnosa("  4950,00  ")).toEqual({ ok: true, iznosPara: 495000 });
  });
});
