// Relativno vreme u zvoncu (Korak 10e-13) - čist test, bez baze. Granice tumačenja su objašnjene u
// obavestenja-vreme.ts (zaglavlje) i u izveštaju.
import { describe, expect, it } from "vitest";
import { formatRelativnoVreme } from "./obavestenja-vreme";

const SADA = new Date(2026, 10, 20, 18, 0, 0); // 20. novembar 2026, 18:00

function minutaPre(min: number): Date {
  return new Date(SADA.getTime() - min * 60 * 1000);
}

describe("formatRelativnoVreme", () => {
  it("manje od sat vremena -> 'pre minut'", () => {
    expect(formatRelativnoVreme(minutaPre(1), SADA)).toBe("pre minut");
    expect(formatRelativnoVreme(minutaPre(59), SADA)).toBe("pre minut");
  });

  it("manje od 2h -> 'pre 1 h'", () => {
    expect(formatRelativnoVreme(minutaPre(61), SADA)).toBe("pre 1 h");
    expect(formatRelativnoVreme(minutaPre(119), SADA)).toBe("pre 1 h");
  });

  it("isti dan, 2h do 12h -> 'pre N h'", () => {
    expect(formatRelativnoVreme(minutaPre(2 * 60), SADA)).toBe("pre 2 h");
    expect(formatRelativnoVreme(minutaPre(5 * 60 + 10), SADA)).toBe("pre 5 h");
    expect(formatRelativnoVreme(new Date(2026, 10, 20, 6, 0, 0), SADA)).toBe("pre 12 h");
  });

  it("isti dan, preko 12h (npr. obaveštenje rano ujutru) -> 'jutros'", () => {
    expect(formatRelativnoVreme(new Date(2026, 10, 20, 0, 30, 0), SADA)).toBe("jutros");
  });

  it("prethodni kalendarski dan -> 'juče'", () => {
    expect(formatRelativnoVreme(new Date(2026, 10, 19, 23, 50, 0), SADA)).toBe("juče");
    expect(formatRelativnoVreme(new Date(2026, 10, 19, 8, 0, 0), SADA)).toBe("juče");
  });

  it("starije od juče -> datum 'D. mes' (skraćen mesec)", () => {
    expect(formatRelativnoVreme(new Date(2026, 10, 12, 9, 0, 0), SADA)).toBe("12. nov");
    expect(formatRelativnoVreme(new Date(2026, 0, 3, 9, 0, 0), SADA)).toBe("3. jan");
  });
});
