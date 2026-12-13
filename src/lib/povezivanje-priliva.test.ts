// Ručno povezivanje priliva sa fakturom (Korak 8e). Čista funkcija, bez baze.
import { describe, it, expect } from "vitest";
import { rasporediFaktureZaPovezivanje, type OtvorenaFaktura } from "./povezivanje-priliva";

function faktura(over: Partial<OtvorenaFaktura> & { id: string }): OtvorenaFaktura {
  return {
    number: over.id,
    clientName: "Nepoznat klijent",
    currency: "EUR",
    amount: 0,
    issueDate: new Date("2026-01-01T00:00:00.000Z"),
    ...over,
  };
}

describe("rasporediFaktureZaPovezivanje", () => {
  it("primer iz zadatka: isti klijent, isti iznos, druga valuta, bez oznake - tim redosledom", () => {
    const priliv = { amount: 1250_00, currency: "EUR", posiljalac: "Delta Studio SRL" };
    const fakture: OtvorenaFaktura[] = [
      faktura({ id: "delta-1200-eur", clientName: "Delta Studio SRL", currency: "EUR", amount: 1200_00 }),
      faktura({ id: "northwind-1250-eur", clientName: "Northwind Ltd.", currency: "EUR", amount: 1250_00 }),
      faktura({ id: "delta-1350-usd", clientName: "Delta Studio SRL", currency: "USD", amount: 1350_00 }),
      faktura({ id: "bluebird-2400-eur", clientName: "Bluebird GmbH", currency: "EUR", amount: 2400_00 }),
    ];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat.map((f) => f.id)).toEqual([
      "delta-1200-eur",
      "northwind-1250-eur",
      "delta-1350-usd",
      "bluebird-2400-eur",
    ]);
    expect(rezultat.map((f) => f.oznaka)).toEqual(["isti-klijent", "isti-iznos", "druga-valuta", null]);
    expect(rezultat.map((f) => f.bodovi)).toEqual([4, 3, 2, 0]);
  });

  it("izjednačeni bodovi - starija faktura (issueDate) prva", () => {
    const priliv = { amount: 100_00, currency: "EUR", posiljalac: "Nepoznat" };
    const fakture: OtvorenaFaktura[] = [
      faktura({ id: "novija", currency: "EUR", amount: 999_00, issueDate: new Date("2026-02-01") }),
      faktura({ id: "starija", currency: "EUR", amount: 999_00, issueDate: new Date("2026-01-01") }),
    ];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat.map((f) => f.id)).toEqual(["starija", "novija"]);
  });

  it("prazna lista faktura daje praznu listu", () => {
    const priliv = { amount: 100_00, currency: "EUR", posiljalac: "Neko" };
    expect(rasporediFaktureZaPovezivanje(priliv, [])).toEqual([]);
  });

  it("sve fakture u drugoj valuti - sve dobijaju oznaku 'druga-valuta' i negativne bodove", () => {
    const priliv = { amount: 100_00, currency: "EUR", posiljalac: "Neko" };
    const fakture: OtvorenaFaktura[] = [
      faktura({ id: "a", currency: "USD", amount: 100_00 }),
      faktura({ id: "b", currency: "RSD", amount: 999_00 }),
    ];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat.every((f) => f.oznaka === "druga-valuta")).toBe(true);
    expect(rezultat.every((f) => f.bodovi === -2)).toBe(true);
  });

  it("pošiljalac bez poklapajućeg klijenta - nijedna faktura ne dobija 'isti-klijent'", () => {
    const priliv = { amount: 50_00, currency: "EUR", posiljalac: "Nepostojeća Firma d.o.o." };
    const fakture: OtvorenaFaktura[] = [
      faktura({ id: "a", clientName: "Acme Inc.", currency: "EUR", amount: 999_00 }),
      faktura({ id: "b", clientName: "Northwind Ltd.", currency: "EUR", amount: 999_00 }),
    ];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat.every((f) => f.oznaka !== "isti-klijent")).toBe(true);
    expect(rezultat.every((f) => f.bodovi === 0)).toBe(true);
  });

  it("poklapanje imena klijenta je neosetljivo na veličinu slova i razmake", () => {
    const priliv = { amount: 50_00, currency: "EUR", posiljalac: "  delta STUDIO   srl  " };
    const fakture: OtvorenaFaktura[] = [faktura({ id: "a", clientName: "Delta Studio SRL", currency: "EUR", amount: 999_00 })];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat[0].oznaka).toBe("isti-klijent");
    expect(rezultat[0].bodovi).toBe(4);
  });

  it("isti klijent I isti iznos/valuta se saberu (7 bodova), oznaka ostaje 'isti-iznos' (prvenstvo)", () => {
    const priliv = { amount: 500_00, currency: "EUR", posiljalac: "Acme Inc." };
    const fakture: OtvorenaFaktura[] = [faktura({ id: "a", clientName: "Acme Inc.", currency: "EUR", amount: 500_00 })];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat[0].bodovi).toBe(7);
    expect(rezultat[0].oznaka).toBe("isti-iznos");
  });

  it("isti klijent ALI druga valuta - oznaka 'druga-valuta' ima prvenstvo nad 'isti-klijent'", () => {
    const priliv = { amount: 500_00, currency: "EUR", posiljalac: "Acme Inc." };
    const fakture: OtvorenaFaktura[] = [faktura({ id: "a", clientName: "Acme Inc.", currency: "USD", amount: 500_00 })];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat[0].oznaka).toBe("druga-valuta");
    expect(rezultat[0].bodovi).toBe(2);
  });

  it("isti iznos ali RAZLIČITA valuta ne broji kao 'isti iznos i ista valuta'", () => {
    const priliv = { amount: 500_00, currency: "EUR", posiljalac: "Neko" };
    const fakture: OtvorenaFaktura[] = [faktura({ id: "a", clientName: "Neko Drugi", currency: "USD", amount: 500_00 })];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat[0].oznaka).toBe("druga-valuta");
    expect(rezultat[0].bodovi).toBe(-2);
  });

  it("valuta se poredi bez obzira na veličinu slova/razmake", () => {
    const priliv = { amount: 500_00, currency: " eur ", posiljalac: "Neko" };
    const fakture: OtvorenaFaktura[] = [faktura({ id: "a", clientName: "Neko", currency: "EUR", amount: 500_00 })];

    const rezultat = rasporediFaktureZaPovezivanje(priliv, fakture);

    expect(rezultat[0].oznaka).toBe("isti-iznos");
  });
});
