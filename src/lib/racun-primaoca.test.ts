import { describe, expect, it } from "vitest";
import {
  dopuniRacunNa18Cifara,
  formatirajRacunPrimaoca,
  normalizujRacunPrimaoca,
  validirajPozivNaBroj,
  validirajRacunPrimaoca,
} from "./racun-primaoca";

describe("normalizujRacunPrimaoca", () => {
  it("briše crtice", () => {
    expect(normalizujRacunPrimaoca("840-711122843-47")).toBe("84071112284347");
  });
  it("briše razmake", () => {
    expect(normalizujRacunPrimaoca("840 711122843 47")).toBe("84071112284347");
  });
  it("prazno ostaje prazno", () => {
    expect(normalizujRacunPrimaoca("")).toBe("");
  });
});

describe("dopuniRacunNa18Cifara (NBS uputstvo, primeri)", () => {
  it("165-55-74 -> 165000000000005574", () => {
    expect(dopuniRacunNa18Cifara("1655574")).toBe("165000000000005574");
  });
  it("310-1234567891211-86 (već 18 cifara, broj računa pun) -> nepromenjeno", () => {
    expect(dopuniRacunNa18Cifara("310123456789121186")).toBe("310123456789121186");
  });
});

describe("validirajRacunPrimaoca", () => {
  it("prazno polje je važeće (opciono)", () => {
    expect(validirajRacunPrimaoca("")).toEqual({ ok: true, cifre: "" });
    expect(validirajRacunPrimaoca("   ")).toEqual({ ok: true, cifre: "" });
  });

  it("ispravan račun iz NBS uputstva (310-1234567891211-86), sa crticama", () => {
    expect(validirajRacunPrimaoca("310-1234567891211-86")).toEqual({
      ok: true,
      cifre: "310123456789121186",
    });
  });

  it("ispravan račun iz NBS uputstva (165-55-74), bez crtica", () => {
    expect(validirajRacunPrimaoca("1655574")).toEqual({ ok: true, cifre: "1655574" });
  });

  it("neispravan kontrolni broj (poslednja cifra promenjena)", () => {
    expect(validirajRacunPrimaoca("310-1234567891211-87")).toEqual({
      ok: false,
      greska: "Kontrolni broj računa nije ispravan. Proveri broj računa.",
    });
  });

  it("previše kratko (manje od 6 cifara)", () => {
    const rezultat = validirajRacunPrimaoca("1234");
    expect(rezultat.ok).toBe(false);
  });

  it("previše dugačko (preko 18 cifara)", () => {
    const rezultat = validirajRacunPrimaoca("1234567890123456789");
    expect(rezultat.ok).toBe(false);
  });

  it("slova se ignorišu pri normalizaciji, pa validacija radi samo nad ciframa", () => {
    expect(validirajRacunPrimaoca("840-abc711122843-47")).toEqual(validirajRacunPrimaoca("840-711122843-47"));
  });
});

describe("formatirajRacunPrimaoca", () => {
  it("grupiše 3-X-2 prema stvarnoj dužini (ne dopunjuje na 18)", () => {
    expect(formatirajRacunPrimaoca("1655574")).toBe("165-55-74");
    expect(formatirajRacunPrimaoca("84071112284347")).toBe("840-711122843-47");
    expect(formatirajRacunPrimaoca("310123456789121186")).toBe("310-1234567891211-86");
  });
  it("prazno ostaje prazno", () => {
    expect(formatirajRacunPrimaoca("")).toBe("");
  });
});

describe("validirajPozivNaBroj", () => {
  it("prazno polje je važeće (opciono)", () => {
    expect(validirajPozivNaBroj("")).toEqual({ ok: true, vrednost: "" });
  });

  it("trimuje razmake na krajevima, čuva unutrašnje crtice/razmake", () => {
    expect(validirajPozivNaBroj("  97 11-2026-0481  ")).toEqual({
      ok: true,
      vrednost: "97 11-2026-0481",
    });
  });

  it("odbija predugačak unos", () => {
    const rezultat = validirajPozivNaBroj("1".repeat(31));
    expect(rezultat).toEqual({
      ok: false,
      greska: "Poziv na broj može imati najviše 30 karaktera.",
    });
  });

  it("odbija slova", () => {
    expect(validirajPozivNaBroj("97 AB-2026")).toEqual({
      ok: false,
      greska: "Poziv na broj može sadržati samo cifre, crtice i razmake.",
    });
  });
});
