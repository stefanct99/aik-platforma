import { describe, it, expect } from "vitest";
import { prepoznajKolonu, mapirajZaglavlja } from "./kolone-mapiranje";

describe("prepoznajKolonu", () => {
  it("prepoznaje srpske i engleske nazive, bez obzira na veličinu slova/akcente", () => {
    expect(prepoznajKolonu("Broj fakture")).toBe("brojFakture");
    expect(prepoznajKolonu("INVOICE NUMBER")).toBe("brojFakture");
    expect(prepoznajKolonu("Klijent")).toBe("klijent");
    expect(prepoznajKolonu("Naziv klijenta")).toBe("klijent");
    expect(prepoznajKolonu("Customer")).toBe("klijent");
    expect(prepoznajKolonu("Datum izdavanja")).toBe("datumIzdavanja");
    expect(prepoznajKolonu("Datum uplate")).toBe("datumUplate");
    expect(prepoznajKolonu("Payment Date")).toBe("datumUplate");
    expect(prepoznajKolonu("Iznos")).toBe("iznos");
    expect(prepoznajKolonu("Amount")).toBe("iznos");
    expect(prepoznajKolonu("Valuta")).toBe("valuta");
    expect(prepoznajKolonu("Currency")).toBe("valuta");
  });

  it("nepoznat naziv vraća null", () => {
    expect(prepoznajKolonu("Beleška")).toBeNull();
    expect(prepoznajKolonu("")).toBeNull();
  });

  it("samostalan 'Datum'/'Date' je nejasan dok se ne zna tip tabele", () => {
    expect(prepoznajKolonu("Datum")).toBe("datumNejasan");
    expect(prepoznajKolonu("Date")).toBe("datumNejasan");
  });
});

describe("mapirajZaglavlja", () => {
  it("tabela sa brojem fakture je 'fakture', nejasan Datum postaje datumIzdavanja", () => {
    const { kolone, tipTabele } = mapirajZaglavlja(["Broj fakture", "Klijent", "Datum", "Iznos", "Valuta"]);
    expect(tipTabele).toBe("fakture");
    expect(kolone.get(2)).toBe("datumIzdavanja");
  });

  it("tabela sa 'Datum uplate' bez broja fakture je 'uplate'", () => {
    const { kolone, tipTabele } = mapirajZaglavlja(["Klijent", "Datum uplate", "Iznos", "Valuta"]);
    expect(tipTabele).toBe("uplate");
    expect(kolone.get(1)).toBe("datumUplate");
  });

  it("bez broja fakture i bez 'datum uplate' - podrazumevano fakture, nejasan Datum postaje datumIzdavanja", () => {
    const { kolone, tipTabele } = mapirajZaglavlja(["Klijent", "Datum", "Iznos"]);
    expect(tipTabele).toBe("fakture");
    expect(kolone.get(1)).toBe("datumIzdavanja");
  });
});
