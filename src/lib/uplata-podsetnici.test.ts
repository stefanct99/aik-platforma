// "Prihod na čekanju" (zadatak tačka 3) - tekst podsetnika u zvoncu. Čiste funkcije, bez baze.
import { describe, it, expect } from "vitest";
import { naslovUplataPodsetnika, tekstUplataPodsetnika } from "./uplata-podsetnici";

describe("naslovUplataPodsetnika", () => {
  it("vraća tačan naslov iz frejma", () => {
    expect(naslovUplataPodsetnika()).toBe("Da li je stigla uplata?");
  });
});

describe("tekstUplataPodsetnika", () => {
  it("rok je danas (danaKasnjenja=0) - frejm OvZ1: 'Bluebird GmbH, 2.400 €. Rok za fakturu 25/26-15 je danas.'", () => {
    expect(tekstUplataPodsetnika("Bluebird GmbH", "2.400 €", "25/26-15", 0)).toBe(
      "Bluebird GmbH, 2.400 €. Rok za fakturu 25/26-15 je danas.",
    );
  });

  it("negativan broj dana (rok u budućnosti, odbrambeno) i dalje daje 'je danas'", () => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", -3)).toBe(
      "Klijent, 100 €. Rok za fakturu 1/26-1 je danas.",
    );
  });

  it("1 dan kašnjenja -> jednina 'dan'", () => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", 1)).toBe(
      "Klijent, 100 €. Rok za fakturu 1/26-1 kasni 1 dan.",
    );
  });

  it.each([2, 3, 4])("%s dana kašnjenja -> 'dana'", (n) => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", n)).toBe(
      `Klijent, 100 €. Rok za fakturu 1/26-1 kasni ${n} dana.`,
    );
  });

  it.each([5, 10])("%s dana kašnjenja (van 2-4, van 11-14) -> 'dana'", (n) => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", n)).toBe(
      `Klijent, 100 €. Rok za fakturu 1/26-1 kasni ${n} dana.`,
    );
  });

  it.each([11, 12, 13, 14])("%s dana kašnjenja (11-14 uvek 'dana', uprkos zadnjoj cifri 1-4) -> 'dana'", (n) => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", n)).toBe(
      `Klijent, 100 €. Rok za fakturu 1/26-1 kasni ${n} dana.`,
    );
  });

  it("21 dan kašnjenja (zadnja cifra 1, van 11-14) -> jednina 'dan'", () => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", 21)).toBe(
      "Klijent, 100 €. Rok za fakturu 1/26-1 kasni 21 dan.",
    );
  });

  it.each([22, 23, 24])("%s dana kašnjenja (zadnja cifra 2-4, van 11-14) -> 'dana'", (n) => {
    expect(tekstUplataPodsetnika("Klijent", "100 €", "1/26-1", n)).toBe(
      `Klijent, 100 €. Rok za fakturu 1/26-1 kasni ${n} dana.`,
    );
  });
});
