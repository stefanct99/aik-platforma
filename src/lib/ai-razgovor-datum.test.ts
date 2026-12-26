import { describe, expect, it } from "vitest";
import { formatDatumRazgovora } from "./ai-razgovor-datum";

describe("formatDatumRazgovora", () => {
  const sada = new Date(2026, 11, 22, 14, 20);

  it("prikazuje 'Danas, HH:MM' za isti dan", () => {
    const datum = new Date(2026, 11, 22, 9, 5);
    expect(formatDatumRazgovora(datum, sada)).toBe("Danas, 09:05");
  });

  it("prikazuje 'Juče' za prethodni dan", () => {
    const datum = new Date(2026, 11, 21, 23, 59);
    expect(formatDatumRazgovora(datum, sada)).toBe("Juče");
  });

  it("prikazuje pun datum sa punim nazivom meseca za starije dane", () => {
    const datum = new Date(2026, 11, 18, 10, 0);
    expect(formatDatumRazgovora(datum, sada)).toBe("18. decembar");
  });

  it("prikazuje pun naziv meseca i za drugi mesec", () => {
    const datum = new Date(2026, 0, 9, 10, 0);
    expect(formatDatumRazgovora(datum, sada)).toBe("9. januar");
  });
});
