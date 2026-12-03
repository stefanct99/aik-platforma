// Logika podsetnika za rok poreza (Korak 10e-13) - čist test, bez baze.
import { describe, expect, it } from "vitest";
import { rokPoreza } from "./porez-rokovi";
import { naslovPodsetnika, tekstPodsetnika, vrstaPodsetnikaZaRok } from "./porez-podsetnici";

function dan(godina: number, mesec: number, dan: number): Date {
  return new Date(godina, mesec - 1, dan);
}

describe("vrstaPodsetnikaZaRok", () => {
  const rok = dan(2026, 11, 20);

  it("tačno 7 dana unapred -> 'sedam_dana'", () => {
    expect(vrstaPodsetnikaZaRok(rok, dan(2026, 11, 13))).toBe("sedam_dana");
  });

  it("tačno 3 dana unapred -> 'tri_dana'", () => {
    expect(vrstaPodsetnikaZaRok(rok, dan(2026, 11, 17))).toBe("tri_dana");
  });

  it("na sam dan roka -> 'na_dan'", () => {
    expect(vrstaPodsetnikaZaRok(rok, dan(2026, 11, 20))).toBe("na_dan");
  });

  it("nijedna od tri tačke (npr. 1, 2, 4, 5, 6, 8 dana unapred) -> null", () => {
    for (const daniUnapred of [1, 2, 4, 5, 6, 8, 10]) {
      const danas = new Date(rok);
      danas.setDate(danas.getDate() - daniUnapred);
      expect(vrstaPodsetnikaZaRok(rok, danas)).toBeNull();
    }
  });

  it("rok već prošao (bilo koliko dana) -> null (bez podsetnika)", () => {
    for (const daniPosle of [1, 3, 7, 30]) {
      const danas = new Date(rok);
      danas.setDate(danas.getDate() + daniPosle);
      expect(vrstaPodsetnikaZaRok(rok, danas)).toBeNull();
    }
  });

  it("vikend/praznik pomeren rok - koristi STVARAN (pomeren) datum iz rokPoreza, ne nominalni 15.", () => {
    // Novembar 2026: 15. je nedelja -> stvaran rok je 16. novembar (isti primer kao ostatak aplikacije).
    const pomerenRok = rokPoreza("2026-11");
    expect(pomerenRok.getDate()).toBe(16);

    // 7 dana PRE POMERENOG roka (16.), ne pre nominalnog 15.
    expect(vrstaPodsetnikaZaRok(pomerenRok, dan(2026, 11, 9))).toBe("sedam_dana");
    // Dan koji bi bio "7 dana pre NOMINALNOG 15." (8. novembar) ne pogađa pomeren rok.
    expect(vrstaPodsetnikaZaRok(pomerenRok, dan(2026, 11, 8))).toBeNull();
    expect(vrstaPodsetnikaZaRok(pomerenRok, dan(2026, 11, 16))).toBe("na_dan");
  });
});

describe("naslovPodsetnika", () => {
  it("tačan tekst za svaku vrstu (spec 7.11/Kl7, 8.10)", () => {
    expect(naslovPodsetnika("sedam_dana")).toBe("Rok za akontaciju je za 7 dana");
    expect(naslovPodsetnika("tri_dana")).toBe("Rok za akontaciju je za 3 dana");
    expect(naslovPodsetnika("na_dan")).toBe("Rok za akontaciju je danas");
  });
});

describe("tekstPodsetnika", () => {
  it("'Akontacija za {mesec}, {iznos} din.' u srpskom formatu, bez simbola valute ispred din.", () => {
    expect(tekstPodsetnika("oktobar", 2_292_960)).toBe("Akontacija za oktobar, 22.929,60 din.");
  });
});
