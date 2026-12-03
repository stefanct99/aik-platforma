// "Novo rešenje za {godina}." (Korak 10e-12, PorNov) - čiste funkcije, bez baze.
import { describe, expect, it } from "vitest";
import {
  formatRazlikaNovca,
  izracunajPoredjenje,
  izracunajZnacku,
  jePrikaziPorNov,
} from "./porez-novo-resenje";
import type { IznosiPoVrsti } from "./porez-resenje-db";

describe("jePrikaziPorNov", () => {
  it("true kad je nova godina VEĆA od najnovije sačuvane", () => {
    expect(jePrikaziPorNov(2027, 2026)).toBe(true);
  });

  it("false kad je nova godina ISTA kao najnovija sačuvana", () => {
    expect(jePrikaziPorNov(2026, 2026)).toBe(false);
  });

  it("false kad je nova godina STARIJA od najnovije sačuvane", () => {
    expect(jePrikaziPorNov(2025, 2026)).toBe(false);
  });

  it("false kad firma NEMA nijedno sačuvano rešenje (null) - to je PorOk, ne PorNov", () => {
    expect(jePrikaziPorNov(2026, null)).toBe(false);
  });
});

describe("izracunajZnacku", () => {
  it("'veci' kad je ukupna razlika pozitivna", () => {
    expect(izracunajZnacku(100)).toBe("veci");
  });
  it("'manji' kad je ukupna razlika negativna", () => {
    expect(izracunajZnacku(-100)).toBe("manji");
  });
  it("'isti' kad je ukupna razlika nula", () => {
    expect(izracunajZnacku(0)).toBe("isti");
  });
});

const STARO: IznosiPoVrsti = { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };

describe("izracunajPoredjenje", () => {
  it("računa razliku po stavci i ukupno, znacka 'veci' kad je zbir veći", () => {
    const novo: IznosiPoVrsti = { porez: 510_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };
    const p = izracunajPoredjenje(STARO, novo);
    const porez = p.stavke.find((s) => s.vrsta === "porez");
    expect(porez?.razlikaPara).toBe(15_000);
    expect(p.ukupnoStaroPara).toBe(495_000 + 1_231_128 + 528_359 + 38_473);
    expect(p.ukupnoNovoPara).toBe(510_000 + 1_231_128 + 528_359 + 38_473);
    expect(p.ukupnoRazlikaPara).toBe(15_000);
    expect(p.znacka).toBe("veci");
  });

  it("znacka 'manji' kad je zbir manji", () => {
    const novo: IznosiPoVrsti = { porez: 480_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };
    const p = izracunajPoredjenje(STARO, novo);
    expect(p.ukupnoRazlikaPara).toBe(-15_000);
    expect(p.znacka).toBe("manji");
  });

  it("znacka 'isti' kad su svi iznosi identični (razlika nula)", () => {
    const p = izracunajPoredjenje(STARO, STARO);
    expect(p.ukupnoRazlikaPara).toBe(0);
    expect(p.znacka).toBe("isti");
    expect(p.stavke.every((s) => s.razlikaPara === 0)).toBe(true);
  });

  it("razlike po stavci se mogu i poništiti (jedna veća, druga manja za isti zbir) - znacka prati UKUPNO", () => {
    const novo: IznosiPoVrsti = { porez: 505_000, pio: 1_221_128, zdravstveno: 528_359, nezaposlenost: 38_473 };
    const p = izracunajPoredjenje(STARO, novo);
    expect(p.ukupnoRazlikaPara).toBe(0);
    expect(p.znacka).toBe("isti");
  });
});

describe("formatRazlikaNovca", () => {
  it("pozitivna razlika dobija znak '+' i dve decimale", () => {
    expect(formatRazlikaNovca(18_000, "RSD")).toBe("+180,00 din");
  });
  it("negativna razlika zadržava '-' (toLocaleString ga već stavlja) i dve decimale", () => {
    expect(formatRazlikaNovca(-18_000, "RSD")).toBe("-180,00 din");
  });
  it("nulta razlika je bez znaka", () => {
    expect(formatRazlikaNovca(0, "RSD")).toBe("0,00 din");
  });
  it("zaokružuje na dve decimale i za vrednosti koje nisu ceo broj dinara", () => {
    expect(formatRazlikaNovca(1, "RSD")).toBe("+0,01 din");
  });
});
