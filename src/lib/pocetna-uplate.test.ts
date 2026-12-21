import { describe, it, expect } from "vitest";
import { poslednjeUplate, formatDatumUplate, indeksBojeAvatara } from "./pocetna-uplate";

describe("poslednjeUplate", () => {
  const BAZA = { id: "1", datumIso: "2026-11-15T09:12:00.000Z", valuta: "EUR", iznos: 100_00, iznosRsd: 11_000_00 };

  it("izbacuje uplate bez fakture i ograničava na limit", () => {
    const prihodi = [
      { ...BAZA, id: "a", klijentId: "k1", klijentIme: "Acme Inc.", brojFakture: "2024-015" },
      { ...BAZA, id: "b", klijentId: "k2", klijentIme: "Nepoznat", brojFakture: null },
      { ...BAZA, id: "c", klijentId: "k3", klijentIme: "Northwind Ltd.", brojFakture: "2024-017" },
      { ...BAZA, id: "d", klijentId: "k4", klijentIme: "Bluebird GmbH", brojFakture: "2024-014" },
    ];
    const r = poslednjeUplate(prihodi, 3);
    expect(r.map((u) => u.id)).toEqual(["a", "c", "d"]);
    expect(r[0].datum).toBeInstanceOf(Date);
  });
});

describe("formatDatumUplate", () => {
  const SADA = new Date(2026, 10, 15, 14, 0);

  it("isti dan: 'Danas, HH:MM'", () => {
    expect(formatDatumUplate(new Date(2026, 10, 15, 9, 12), SADA)).toBe("Danas, 09:12");
  });
  it("prethodni dan: 'Juče'", () => {
    expect(formatDatumUplate(new Date(2026, 10, 14, 18, 0), SADA)).toBe("Juče");
  });
  it("stariji datum: 'D. mesec'", () => {
    expect(formatDatumUplate(new Date(2026, 10, 12, 10, 0), SADA)).toBe("12. nov");
  });
});

describe("indeksBojeAvatara", () => {
  it("isti id uvek daje isti indeks", () => {
    const a = indeksBojeAvatara("klijent-1");
    const b = indeksBojeAvatara("klijent-1");
    expect(a).toBe(b);
  });
  it("indeks je uvek u opsegu 0-2", () => {
    for (const id of ["a", "bb", "ccc", "nesto-dugacko-123"]) {
      const i = indeksBojeAvatara(id);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThanOrEqual(2);
    }
  });
});
