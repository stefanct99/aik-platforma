// Udeo klijenata u prihodu, test samostalnosti 70% (Korak 9g). Čista funkcija, bez baze.
import { describe, it, expect } from "vitest";
import {
  izracunajUdeoKlijenata,
  redoviZaPrikazUdela,
  klijentPrekoPraga,
  PRAG_SAMOSTALNOSTI,
} from "./udeo-klijenata";

const DANAS = new Date("2026-11-27T00:00:00.000Z");

function uplata(klijentId: string, iznosRsd: number | null, klijentIme = klijentId, datum = DANAS) {
  return { datum, iznosRsd, klijentId, klijentIme };
}

describe("izracunajUdeoKlijenata", () => {
  it("prazan niz uplata daje ukupno 0 i praznu listu klijenata", () => {
    const r = izracunajUdeoKlijenata([], DANAS);
    expect(r).toEqual({ ukupno: 0, klijenti: [] });
  });

  it("jedan klijent sa svim prihodom ima udeo 100%", () => {
    const r = izracunajUdeoKlijenata([uplata("k1", 100_00)], DANAS);
    expect(r.ukupno).toBe(100_00);
    expect(r.klijenti).toEqual([{ klijentId: "k1", klijentIme: "k1", iznos: 100_00, udeo: 100 }]);
  });

  it("dva klijenta - udeo i sortiranje opadajuće po iznosu", () => {
    const r = izracunajUdeoKlijenata(
      [uplata("mali", 30_00), uplata("veliki", 70_00)],
      DANAS,
    );
    expect(r.ukupno).toBe(100_00);
    expect(r.klijenti.map((k) => k.klijentId)).toEqual(["veliki", "mali"]);
    expect(r.klijenti[0].udeo).toBe(70);
    expect(r.klijenti[1].udeo).toBe(30);
  });

  it("sabira više uplata istog klijenta", () => {
    const r = izracunajUdeoKlijenata(
      [uplata("k1", 40_00), uplata("k1", 60_00)],
      DANAS,
    );
    expect(r.klijenti).toEqual([{ klijentId: "k1", klijentIme: "k1", iznos: 100_00, udeo: 100 }]);
  });

  it("isključuje uplatu bez upisanog kursa (iznosRsd null)", () => {
    const r = izracunajUdeoKlijenata(
      [uplata("k1", 100_00), uplata("k2", null)],
      DANAS,
    );
    expect(r.ukupno).toBe(100_00);
    expect(r.klijenti).toHaveLength(1);
    expect(r.klijenti[0].klijentId).toBe("k1");
  });

  it("isključuje uplatu bez klijenta ('Nepoznat pošiljalac')", () => {
    const r = izracunajUdeoKlijenata(
      [uplata("k1", 100_00), { datum: DANAS, iznosRsd: 50_00, klijentId: null, klijentIme: null }],
      DANAS,
    );
    expect(r.ukupno).toBe(100_00);
    expect(r.klijenti).toHaveLength(1);
  });

  it("prihod stariji od 365 dana ne ulazi u zbir", () => {
    const stara = new Date(DANAS);
    stara.setUTCDate(stara.getUTCDate() - 366);
    const r = izracunajUdeoKlijenata([uplata("k1", 100_00, "k1", stara)], DANAS);
    expect(r.ukupno).toBe(0);
    expect(r.klijenti).toHaveLength(0);
  });

  it("prihod tačno 365 dana unazad ulazi u zbir (granica je uključena)", () => {
    const tacno365 = new Date(DANAS);
    tacno365.setUTCDate(tacno365.getUTCDate() - 365);
    const r = izracunajUdeoKlijenata([uplata("k1", 100_00, "k1", tacno365)], DANAS);
    expect(r.ukupno).toBe(100_00);
  });

  it("zaokruživanje procenata na jednu decimalu (zbir redova ne mora biti tačno 100)", () => {
    const r = izracunajUdeoKlijenata(
      [uplata("a", 1), uplata("b", 1), uplata("c", 1)],
      DANAS,
    );
    // 1/3 = 33.33...% -> zaokruženo na 33.3 za svakog, zbir 99.9 != 100
    expect(r.klijenti.map((k) => k.udeo)).toEqual([33.3, 33.3, 33.3]);
  });
});

describe("redoviZaPrikazUdela", () => {
  it("4 ili manje klijenata - nema reda 'Ostali'", () => {
    const r = izracunajUdeoKlijenata(
      [uplata("a", 50_00), uplata("b", 30_00), uplata("c", 20_00)],
      DANAS,
    );
    const prikaz = redoviZaPrikazUdela(r);
    expect(prikaz).toHaveLength(3);
    expect(prikaz.map((p) => p.klijentId)).toEqual(["a", "b", "c"]);
  });

  it("više od 4 klijenta - 4 najveća + 'Ostali' sa zbirom ostalih", () => {
    const r = izracunajUdeoKlijenata(
      [
        uplata("a", 40_00),
        uplata("b", 25_00),
        uplata("c", 15_00),
        uplata("d", 10_00),
        uplata("e", 6_00),
        uplata("f", 4_00),
      ],
      DANAS,
    );
    const prikaz = redoviZaPrikazUdela(r);
    expect(prikaz).toHaveLength(5);
    expect(prikaz.map((p) => p.klijentId)).toEqual(["a", "b", "c", "d", null]);
    expect(prikaz[4].naziv).toBe("Ostali");
    expect(prikaz[4].iznos).toBe(10_00);
    expect(prikaz[4].prekoPraga).toBe(false);
  });

  it("tačno 70,0% udeo ulazi u prag (prekoPraga true)", () => {
    const r = izracunajUdeoKlijenata([uplata("a", 70_00), uplata("b", 30_00)], DANAS);
    const prikaz = redoviZaPrikazUdela(r);
    expect(prikaz[0].udeo).toBe(70);
    expect(prikaz[0].prekoPraga).toBe(true);
  });

  it("69,9% udeo NE ulazi u prag", () => {
    const r = izracunajUdeoKlijenata([uplata("a", 699), uplata("b", 301)], DANAS);
    expect(r.klijenti[0].udeo).toBe(69.9);
    const prikaz = redoviZaPrikazUdela(r);
    expect(prikaz[0].prekoPraga).toBe(false);
  });
});

describe("klijentPrekoPraga", () => {
  it("vraća null kad nijedan klijent nije na pragu", () => {
    const r = izracunajUdeoKlijenata([uplata("a", 50_00), uplata("b", 50_00)], DANAS);
    expect(klijentPrekoPraga(r)).toBeNull();
  });

  it("vraća klijenta sa udelom >= 70%", () => {
    const r = izracunajUdeoKlijenata([uplata("a", 78_00), uplata("b", 22_00)], DANAS);
    const k = klijentPrekoPraga(r);
    expect(k?.klijentId).toBe("a");
    expect(k?.udeo).toBe(78);
  });

  it("PRAG_SAMOSTALNOSTI je 70", () => {
    expect(PRAG_SAMOSTALNOSTI).toBe(70);
  });
});
