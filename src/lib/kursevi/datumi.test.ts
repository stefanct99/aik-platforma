import { describe, expect, it } from "vitest";
import { beogradskiDan, beogradskiDanKaoUtcDate, datumZaNbsUpit, datumZaResenjeUpit, jeUBuducnosti } from "./datumi";

describe("beogradskiDan", () => {
  it("vraća kalendarski dan po Europe/Belgrade zoni (ne UTC)", () => {
    // 23:30 UTC 11.12. je već 00:30 u Beogradu 12.12. (UTC+1 zimi) - razlika od "golog" UTC dana je
    // NAMERNO testirana, to je i razlog zašto modul uopšte postoji (videti komentar u datumi.ts).
    expect(beogradskiDan(new Date("2026-12-11T23:30:00.000Z"))).toBe("2026-12-12");
  });
});

describe("jeUBuducnosti", () => {
  it("false za danas i prošlost, true za sutra (po Beogradu)", () => {
    const danas = new Date("2026-12-13T10:00:00.000Z");
    expect(jeUBuducnosti(new Date("2026-12-13T05:00:00.000Z"), danas)).toBe(false);
    expect(jeUBuducnosti(new Date("2026-12-01T00:00:00.000Z"), danas)).toBe(false);
    expect(jeUBuducnosti(new Date("2026-12-14T00:00:00.000Z"), danas)).toBe(true);
  });
});

describe("formati za upite", () => {
  it("NBS format je DD.MM.YYYY. sa tačkom na kraju", () => {
    expect(datumZaNbsUpit(new Date("2026-12-11T00:00:00.000Z"))).toBe("11.12.2026.");
  });
  it("resenje.org format je YYYY-MM-DD", () => {
    expect(datumZaResenjeUpit(new Date("2026-12-11T00:00:00.000Z"))).toBe("2026-12-11");
  });
});

describe("beogradskiDanKaoUtcDate", () => {
  it("vraća ponoć UTC za kalendarski dan u Beogradu", () => {
    expect(beogradskiDanKaoUtcDate(new Date("2026-12-11T23:30:00.000Z")).toISOString()).toBe(
      "2026-12-12T00:00:00.000Z",
    );
  });
});
