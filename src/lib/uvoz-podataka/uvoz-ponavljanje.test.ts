import { describe, it, expect } from "vitest";
import { oznaciPonavljajuceFakture, type OsnovaZaPonavljanje } from "./uvoz-ponavljanje";

function red(nadji: Partial<OsnovaZaPonavljanje>): OsnovaZaPonavljanje {
  return { clientName: "Acme Inc.", issueDate: new Date("2026-01-14T00:00:00Z"), amount: 120000, currency: "EUR", parseError: null, ...nadji };
}

describe("oznaciPonavljajuceFakture", () => {
  it("3 fakture istog klijenta/iznosa na ~mesec dana razmaka - najnovija je obeležena", () => {
    const kandidati = [
      red({ issueDate: new Date("2026-01-14T00:00:00Z") }),
      red({ issueDate: new Date("2026-02-13T00:00:00Z") }),
      red({ issueDate: new Date("2026-03-15T00:00:00Z") }),
    ];
    const rez = oznaciPonavljajuceFakture(kandidati);
    expect(rez.map((r) => r.isRecurringCandidate)).toEqual([false, false, true]);
  });

  it("samo 1 pojavljivanje - nije ponavljanje", () => {
    const rez = oznaciPonavljajuceFakture([red({})]);
    expect(rez[0].isRecurringCandidate).toBe(false);
  });

  it("2 fakture razmaknute 10 dana (ne mesečno) - nije ponavljanje", () => {
    const kandidati = [red({ issueDate: new Date("2026-01-01T00:00:00Z") }), red({ issueDate: new Date("2026-01-11T00:00:00Z") })];
    expect(oznaciPonavljajuceFakture(kandidati).every((r) => !r.isRecurringCandidate)).toBe(true);
  });

  it("različit iznos razbija grupu - svaka faktura je zasebna, nema ponavljanje", () => {
    const kandidati = [
      red({ issueDate: new Date("2026-01-14T00:00:00Z"), amount: 1000 }),
      red({ issueDate: new Date("2026-02-14T00:00:00Z"), amount: 2000 }),
    ];
    expect(oznaciPonavljajuceFakture(kandidati).every((r) => !r.isRecurringCandidate)).toBe(true);
  });

  it("red sa parseError se ne uzima u obzir za grupisanje", () => {
    const kandidati = [
      red({ issueDate: new Date("2026-01-14T00:00:00Z") }),
      red({ issueDate: new Date("2026-02-13T00:00:00Z"), parseError: "Nedostaje iznos." }),
    ];
    expect(oznaciPonavljajuceFakture(kandidati).every((r) => !r.isRecurringCandidate)).toBe(true);
  });

  it("dve odvojene grupe (dva klijenta) mogu obe biti ponavljajuće", () => {
    const kandidati = [
      red({ clientName: "Acme Inc.", issueDate: new Date("2026-01-14T00:00:00Z") }),
      red({ clientName: "Acme Inc.", issueDate: new Date("2026-02-13T00:00:00Z") }),
      red({ clientName: "Northwind Ltd.", amount: 50000, issueDate: new Date("2026-01-05T00:00:00Z") }),
      red({ clientName: "Northwind Ltd.", amount: 50000, issueDate: new Date("2026-02-04T00:00:00Z") }),
    ];
    const rez = oznaciPonavljajuceFakture(kandidati);
    expect(rez.filter((r) => r.isRecurringCandidate)).toHaveLength(2);
  });
});
