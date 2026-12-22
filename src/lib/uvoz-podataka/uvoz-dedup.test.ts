import { describe, it, expect } from "vitest";
import { oznaciDuplikateFaktura, oznaciDuplikateUplata } from "./uvoz-dedup";
import type { KandidatFakture, KandidatUplate } from "./tipovi";

function faktura(nadji: Partial<KandidatFakture>): KandidatFakture {
  return {
    invoiceNumber: null,
    clientName: "Acme Inc.",
    issueDate: new Date("2026-01-14T00:00:00Z"),
    amount: 120000,
    currency: "EUR",
    parseError: null,
    ...nadji,
  };
}

describe("oznaciDuplikateFaktura", () => {
  it("isti broj fakture kao postojeća je duplikat", () => {
    const rez = oznaciDuplikateFaktura(
      [faktura({ invoiceNumber: "26/1-1" })],
      [{ number: "26/1-1", clientName: "Neko drugi", issueDate: new Date("2020-01-01"), amountIzvorno: 1, currency: "EUR" }],
    );
    expect(rez[0]).toMatchObject({ isDuplicate: true, duplicateReason: "broj_fakture" });
  });

  it("isti klijent+datum+iznos+valuta kao postojeća je duplikat kad broj fakture ne postoji", () => {
    const rez = oznaciDuplikateFaktura(
      [faktura({})],
      [{ number: "drugi-broj", clientName: "Acme Inc.", issueDate: new Date("2026-01-14T00:00:00Z"), amountIzvorno: 120000, currency: "EUR" }],
    );
    expect(rez[0]).toMatchObject({ isDuplicate: true, duplicateReason: "klijent_datum_iznos" });
  });

  it("različit iznos NIJE duplikat", () => {
    const rez = oznaciDuplikateFaktura(
      [faktura({})],
      [{ number: "x", clientName: "Acme Inc.", issueDate: new Date("2026-01-14T00:00:00Z"), amountIzvorno: 999, currency: "EUR" }],
    );
    expect(rez[0].isDuplicate).toBe(false);
  });

  it("poklapanje nazivu klijenta nije osetljivo na velika/mala slova i razmake", () => {
    const rez = oznaciDuplikateFaktura(
      [faktura({ clientName: "  ACME inc.  " })],
      [{ number: "x", clientName: "acme inc.", issueDate: new Date("2026-01-14T00:00:00Z"), amountIzvorno: 120000, currency: "EUR" }],
    );
    expect(rez[0].isDuplicate).toBe(true);
  });

  it("duplikat UNUTAR istog uvoza (isti broj fakture ponovljen) - prvi ostaje original, drugi je duplikat", () => {
    const rez = oznaciDuplikateFaktura([faktura({ invoiceNumber: "26/1-1" }), faktura({ invoiceNumber: "26/1-1" })], []);
    expect(rez[0].isDuplicate).toBe(false);
    expect(rez[1].isDuplicate).toBe(true);
  });

  it("red sa parseError se ne označava kao duplikat (nema šta pouzdano da se poredi)", () => {
    const rez = oznaciDuplikateFaktura(
      [faktura({ invoiceNumber: "26/1-1", parseError: "Nedostaje klijent." })],
      [{ number: "26/1-1", clientName: "x", issueDate: new Date(), amountIzvorno: 1, currency: "EUR" }],
    );
    expect(rez[0].isDuplicate).toBe(false);
  });
});

describe("oznaciDuplikateUplata", () => {
  function uplata(nadji: Partial<KandidatUplate>): KandidatUplate {
    return {
      invoiceNumber: null,
      clientName: "Bluebird GmbH",
      paymentDate: new Date("2026-02-21T00:00:00Z"),
      amount: 240000,
      currency: "EUR",
      parseError: null,
      ...nadji,
    };
  }

  it("isti klijent+datum+iznos+valuta kao postojeća uplata je duplikat", () => {
    const rez = oznaciDuplikateUplata(
      [uplata({})],
      [{ clientName: "Bluebird GmbH", date: new Date("2026-02-21T00:00:00Z"), amount: 240000, currency: "EUR" }],
    );
    expect(rez[0]).toMatchObject({ isDuplicate: true, duplicateReason: "klijent_datum_iznos" });
  });

  it("različita valuta za isti iznos NIJE duplikat", () => {
    const rez = oznaciDuplikateUplata(
      [uplata({})],
      [{ clientName: "Bluebird GmbH", date: new Date("2026-02-21T00:00:00Z"), amount: 240000, currency: "USD" }],
    );
    expect(rez[0].isDuplicate).toBe(false);
  });
});
