import { describe, expect, it } from "vitest";
import {
  izracunajDevizniPriliviTraka,
  izracunajNaplacenoTraka,
  izracunajNeplaceneFaktureTraka,
  izracunajRokZaPorezTraka,
} from "./pocetna-traka";

const DANAS = new Date("2026-12-21T12:00:00.000Z");

describe("izracunajNaplacenoTraka", () => {
  it("sabira samo poslednjih 30 dana, ignoriše devizne redove bez iznosRsd (kurs nije upisan)", () => {
    const rezultat = izracunajNaplacenoTraka(
      [
        { datumIso: "2026-12-10T00:00:00.000Z", iznosRsd: 100_000 },
        { datumIso: "2026-12-05T00:00:00.000Z", iznosRsd: null },
        { datumIso: "2026-10-01T00:00:00.000Z", iznosRsd: 999_999 },
      ],
      DANAS,
    );
    expect(rezultat.iznosRsd).toBe(100_000);
  });

  it("računa procenat promene u odnosu na prethodnih 30 dana", () => {
    const rezultat = izracunajNaplacenoTraka(
      [
        { datumIso: "2026-12-10T00:00:00.000Z", iznosRsd: 110_000 },
        { datumIso: "2026-11-10T00:00:00.000Z", iznosRsd: 100_000 },
      ],
      DANAS,
    );
    expect(rezultat.iznosRsd).toBe(110_000);
    expect(rezultat.promenaProcenat).toBeCloseTo(10, 5);
  });

  it("nema ničega u prethodnom periodu - promena je null (ne beskonačnost)", () => {
    const rezultat = izracunajNaplacenoTraka([{ datumIso: "2026-12-10T00:00:00.000Z", iznosRsd: 50_000 }], DANAS);
    expect(rezultat.promenaProcenat).toBeNull();
  });

  it("budući datum (posle 'danas') se ignoriše", () => {
    const rezultat = izracunajNaplacenoTraka([{ datumIso: "2026-12-25T00:00:00.000Z", iznosRsd: 100_000 }], DANAS);
    expect(rezultat.iznosRsd).toBe(0);
  });
});

describe("izracunajNeplaceneFaktureTraka", () => {
  it("broji 'poslata' i 'kasni', ne broji 'placena'/'nacrt'/'stornirana'", () => {
    const rezultat = izracunajNeplaceneFaktureTraka(
      [
        { status: "poslata", issueDate: new Date("2026-12-15"), dueDays: 30 },
        { status: "poslata", issueDate: new Date("2026-10-01"), dueDays: 10 },
        { status: "placena", issueDate: new Date("2026-11-01"), dueDays: 10 },
        { status: "nacrt", issueDate: new Date("2026-12-01"), dueDays: 10 },
        { status: "stornirana", issueDate: new Date("2026-10-01"), dueDays: 10 },
      ],
      DANAS,
    );
    expect(rezultat.brojUkupno).toBe(2);
    expect(rezultat.brojKasni).toBe(1);
  });
});

describe("izracunajDevizniPriliviTraka", () => {
  it("vraća valutu sa najvećim zbirom u poslednjih 30 dana", () => {
    const rezultat = izracunajDevizniPriliviTraka(
      [
        { datumIso: "2026-12-10T00:00:00.000Z", valuta: "EUR", vrsta: "devizni", iznos: 2000 },
        { datumIso: "2026-12-11T00:00:00.000Z", valuta: "EUR", vrsta: "devizni", iznos: 1480 },
        { datumIso: "2026-12-05T00:00:00.000Z", valuta: "USD", vrsta: "devizni", iznos: 500 },
        { datumIso: "2026-12-05T00:00:00.000Z", valuta: "RSD", vrsta: "dinarski", iznos: 999_999 },
      ],
      DANAS,
    );
    expect(rezultat).toEqual({ valuta: "EUR", iznos: 3480 });
  });

  it("nema deviznih priliva u poslednjih 30 dana - null", () => {
    expect(izracunajDevizniPriliviTraka([{ datumIso: "2026-01-01", valuta: "EUR", vrsta: "devizni", iznos: 100 }], DANAS)).toBeNull();
  });
});

describe("izracunajRokZaPorezTraka", () => {
  it("računa broj dana do roka prve sledeće uplate", () => {
    const rezultat = izracunajRokZaPorezTraka([{ rok: new Date("2027-01-15T00:00:00.000Z") }], DANAS);
    expect(rezultat).not.toBeNull();
    expect(rezultat!.danaDoRoka).toBe(25);
  });

  it("nema sledećih uplata (nema rešenja/svi obaveze podešene) - null", () => {
    expect(izracunajRokZaPorezTraka([], DANAS)).toBeNull();
  });
});
