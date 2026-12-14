// Korak 9h, zadatak tačka 6 - parsiranje odgovora agregatora kurs.resenje.org (čista funkcija, fixture je
// sanitizovan/javni odgovor, uklj. BGN sa STARIJOM listom - čest slučaj ređe menjanih valuta, videti
// CITAJ_ME.md). Bez mreže.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsirajResenjeOdgovor } from "./resenje";

const FIKSTURA = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "resenje-rates.json"), "utf-8"));

describe("parsirajResenjeOdgovor", () => {
  it("čita rate/jedinicu/listNumber/listDate po valuti", () => {
    const lista = parsirajResenjeOdgovor(FIKSTURA)!;
    const eur = lista.stavke.find((s) => s.currency === "EUR");
    expect(eur).toMatchObject({ rate: 117.7042, jedinica: 1, listNumber: 237 });
    expect(eur!.listDate.toISOString()).toBe("2026-12-11T00:00:00.000Z");
  });

  it("deli rate parity-jem (JPY)", () => {
    const lista = parsirajResenjeOdgovor(FIKSTURA)!;
    const jpy = lista.stavke.find((s) => s.currency === "JPY");
    expect(jpy).toMatchObject({ rate: 0.6988, jedinica: 100 });
  });

  it("čuva RAZLIČIT (stariji) listNumber/listDate po valuti kad se razlikuje (BGN)", () => {
    const lista = parsirajResenjeOdgovor(FIKSTURA)!;
    const bgn = lista.stavke.find((s) => s.currency === "BGN");
    expect(bgn).toMatchObject({ listNumber: 251 });
    expect(bgn!.listDate.toISOString()).toBe("2025-12-31T00:00:00.000Z");
  });

  it("vraća null za neočekivan oblik", () => {
    expect(parsirajResenjeOdgovor({})).toBeNull();
    expect(parsirajResenjeOdgovor(null)).toBeNull();
    expect(parsirajResenjeOdgovor({ rates: [] })).toBeNull();
  });
});
