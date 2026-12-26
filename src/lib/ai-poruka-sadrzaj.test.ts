import { describe, expect, it } from "vitest";
import { izvuciTekstIzSadrzaja } from "./ai-poruka-sadrzaj";

describe("izvuciTekstIzSadrzaja", () => {
  it("vraća tekst korisničke poruke (jedan text blok)", () => {
    expect(izvuciTekstIzSadrzaja([{ type: "text", text: "Koliko mi je ostalo do limita?" }])).toBe(
      "Koliko mi je ostalo do limita?",
    );
  });

  it("spaja više text blokova i preskače tool_use blokove (odgovor modela posle poziva alata)", () => {
    const sadrzaj = [
      { type: "tool_use", id: "t1", name: "limit_pausalca", input: {} },
      { type: "text", text: "Ostalo ti je 5.880.000 RSD." },
    ];
    expect(izvuciTekstIzSadrzaja(sadrzaj)).toBe("Ostalo ti je 5.880.000 RSD.");
  });

  it("vraća prazan string za content koji nije niz ili je prazan", () => {
    expect(izvuciTekstIzSadrzaja(null)).toBe("");
    expect(izvuciTekstIzSadrzaja(undefined)).toBe("");
    expect(izvuciTekstIzSadrzaja("nešto")).toBe("");
    expect(izvuciTekstIzSadrzaja([])).toBe("");
  });

  it("preskače blokove neispravnog oblika bez bacanja greške", () => {
    expect(izvuciTekstIzSadrzaja([null, { type: "text" }, { type: "text", text: 5 }, "x"])).toBe("");
  });
});
