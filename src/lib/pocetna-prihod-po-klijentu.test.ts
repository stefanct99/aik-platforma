import { describe, expect, it } from "vitest";
import { izracunajPrihodPoKlijentu } from "./pocetna-prihod-po-klijentu";

const DANAS = new Date("2026-12-21T12:00:00.000Z");

function red(klijentIme: string | null, iznosRsd: number, datumIso = "2026-06-01") {
  return { klijentIme, iznosRsd, datumIso };
}

describe("izracunajPrihodPoKlijentu", () => {
  it("top 4 + 'Ostali', procenti u odnosu na ukupno tekuće godine", () => {
    const stavke = izracunajPrihodPoKlijentu(
      [
        red("Acme Inc.", 38_000),
        red("Northwind Ltd.", 24_000),
        red("Bluebird GmbH", 19_000),
        red("Joam Technologies LLC", 12_000),
        red("Peti Klijent", 4_000),
        red("Šesti Klijent", 3_000),
      ],
      DANAS,
    );
    expect(stavke).toEqual([
      { naziv: "Acme Inc.", procenat: 38 },
      { naziv: "Northwind Ltd.", procenat: 24 },
      { naziv: "Bluebird GmbH", procenat: 19 },
      { naziv: "Joam Technologies LLC", procenat: 12 },
      { naziv: "Ostali", procenat: 7 },
    ]);
  });

  it("manje od 4 klijenta - nema 'Ostali'", () => {
    const stavke = izracunajPrihodPoKlijentu([red("Acme Inc.", 70_000), red("Northwind Ltd.", 30_000)], DANAS);
    expect(stavke).toEqual([
      { naziv: "Acme Inc.", procenat: 70 },
      { naziv: "Northwind Ltd.", procenat: 30 },
    ]);
  });

  it("ignoriše prošlu godinu i buduće datume, i redove bez iznosRsd (kurs nije upisan)", () => {
    const stavke = izracunajPrihodPoKlijentu(
      [
        red("Acme Inc.", 100_000, "2026-06-01"),
        red("Acme Inc.", 999_999, "2025-06-01"),
        red("Acme Inc.", 999_999, "2026-12-25"),
        { klijentIme: "Acme Inc.", iznosRsd: null, datumIso: "2026-06-01" },
      ],
      DANAS,
    );
    expect(stavke).toEqual([{ naziv: "Acme Inc.", procenat: 100 }]);
  });

  it("bez klijenta (uplata nije povezana sa klijentom) - naziv 'Bez klijenta'", () => {
    const stavke = izracunajPrihodPoKlijentu([red(null, 100_000)], DANAS);
    expect(stavke).toEqual([{ naziv: "Bez klijenta", procenat: 100 }]);
  });

  it("nema prihoda tekuće godine - prazan niz", () => {
    expect(izracunajPrihodPoKlijentu([red("Acme Inc.", 100_000, "2025-06-01")], DANAS)).toEqual([]);
  });
});
