import { describe, expect, it } from "vitest";
import { naGlavnuJedinicu, ocistiTekst, sanitizujTekstTrecihStrana } from "./tipovi";

describe("naGlavnuJedinicu", () => {
  it("deli najmanju jedinicu (para/cent) sa 100", () => {
    expect(naGlavnuJedinicu(600_000_000)).toBe(6_000_000);
    expect(naGlavnuJedinicu(85_000)).toBe(850);
    expect(naGlavnuJedinicu(0)).toBe(0);
  });

  it("vraća najviše 2 decimale, bez greške plutajuće tačke", () => {
    expect(naGlavnuJedinicu(12345)).toBe(123.45);
    expect(naGlavnuJedinicu(29301)).toBe(293.01);
  });

  it("radi ispravno i za negativne vrednosti", () => {
    expect(naGlavnuJedinicu(-12345)).toBe(-123.45);
  });
});

describe("sanitizujTekstTrecihStrana", () => {
  it("maskira dug niz cifara sa crticama (npr. broj računa)", () => {
    expect(sanitizujTekstTrecihStrana("Uplata na račun 160-0000000000000-00, hvala")).toBe(
      "Uplata na račun [sakriveno], hvala",
    );
  });

  it("maskira IBAN oblik", () => {
    expect(sanitizujTekstTrecihStrana("IBAN RS35123456789012345678 primljen")).toBe("IBAN [sakriveno] primljen");
  });

  it("maskira niz cifara razdvojen razmacima (npr. telefon)", () => {
    expect(sanitizujTekstTrecihStrana("Pozovite 060 123 4567 za detalje")).toBe("Pozovite [sakriveno] za detalje");
  });

  it("NE maskira kratke brojeve (iznos do 7 cifara) ni godinu", () => {
    expect(sanitizujTekstTrecihStrana("Uplata 150000 din, 2026")).toBe("Uplata 150000 din, 2026");
  });

  it("seče na najviše 120 karaktera", () => {
    const dugacak = "a".repeat(200);
    const rezultat = sanitizujTekstTrecihStrana(dugacak);
    expect(rezultat.length).toBe(120);
  });

  it("uklanja kontrolne karaktere i prelome redova", () => {
    expect(sanitizujTekstTrecihStrana("Prvi red\nDrugi red\ttab")).toBe("Prvi red Drugi red tab");
  });
});

describe("ocistiTekst", () => {
  it("NE maskira cifre (npr. broj fakture), samo seče/čisti", () => {
    expect(ocistiTekst("25/26-11")).toBe("25/26-11");
  });

  it("seče na najviše 120 karaktera i čisti kontrolne karaktere", () => {
    const dugacak = `${"x".repeat(130)}\n`;
    const rezultat = ocistiTekst(dugacak);
    expect(rezultat.length).toBe(120);
    expect(rezultat).not.toContain("\n");
  });
});
