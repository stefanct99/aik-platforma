import { describe, expect, it } from "vitest";
import { izracunajGrafikonPrihoda, izracunajPrihodGodisnje } from "./pocetna-prihod-godisnje";

const DANAS = new Date("2026-12-21T12:00:00.000Z");

describe("izracunajPrihodGodisnje", () => {
  it("sabira samo tekuću godinu, do 'danas' (YTD)", () => {
    const rezultat = izracunajPrihodGodisnje(
      [
        { datumIso: "2026-03-01", iznosRsd: 100_000 },
        { datumIso: "2026-12-25", iznosRsd: 999_999 }, // posle "danas" - ne računa se
        { datumIso: "2025-06-01", iznosRsd: 50_000 },
      ],
      DANAS,
    );
    expect(rezultat.iznosRsd).toBe(100_000);
    expect(rezultat.godina).toBe(2026);
    expect(rezultat.godinaProsla).toBe(2025);
  });

  it("poredi sa ISTIM periodom prošle godine (1. januar - isti dan)", () => {
    const rezultat = izracunajPrihodGodisnje(
      [
        { datumIso: "2026-06-01", iznosRsd: 110_000 },
        { datumIso: "2025-06-01", iznosRsd: 100_000 },
      ],
      DANAS,
    );
    expect(rezultat.iznosRsd).toBe(110_000);
    expect(rezultat.promenaProcenat).toBeCloseTo(10, 5);
  });

  it("prošle godine ništa u tom periodu - promena je null", () => {
    const rezultat = izracunajPrihodGodisnje([{ datumIso: "2026-06-01", iznosRsd: 100_000 }], DANAS);
    expect(rezultat.promenaProcenat).toBeNull();
  });
});

describe("izracunajGrafikonPrihoda", () => {
  it("'godina' - januar tekuće godine do tekući mesec (YTD), ne kompletnih 12", () => {
    const tacke = izracunajGrafikonPrihoda([{ datumIso: "2026-03-15", iznosRsd: 50_000 }], DANAS, "godina");
    expect(tacke).toHaveLength(12); // jan..dec, dec je tekući mesec (getMonth()+1 = 12)
    expect(tacke[0].nazivMeseca).toBe("jan");
    expect(tacke.at(-1)!.nazivMeseca).toBe("dec");
    expect(tacke[2].iznosRsd).toBe(50_000); // mart = indeks 2
  });

  it("'sest-meseci' - tačno 6 tačaka, poslednja je tekući mesec", () => {
    const tacke = izracunajGrafikonPrihoda([], DANAS, "sest-meseci");
    expect(tacke.map((t) => t.nazivMeseca)).toEqual(["jul", "avg", "sep", "okt", "nov", "dec"]);
  });

  it("prelazak preko godine (6 meseci unazad od februara ide u prošlu godinu)", () => {
    const februar = new Date("2026-02-10T00:00:00.000Z");
    const tacke = izracunajGrafikonPrihoda(
      [{ datumIso: "2025-10-05", iznosRsd: 20_000 }],
      februar,
      "sest-meseci",
    );
    expect(tacke.map((t) => t.nazivMeseca)).toEqual(["sep", "okt", "nov", "dec", "jan", "feb"]);
    expect(tacke[1].iznosRsd).toBe(20_000); // okt 2025
  });
});
