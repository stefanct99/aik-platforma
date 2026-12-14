import { describe, expect, it } from "vitest";
import { trebaIgnorisatiMock, ucitajMockListu } from "./mock";

const DAN = new Date("2026-12-11T00:00:00.000Z");

describe("ucitajMockListu", () => {
  it("vraća null kad vrednost nije postavljena", () => {
    // Namerno "" (ne undefined) - undefined bi pokrenuo podrazumevanu vrednost parametra (pravo čitanje
    // mock fajla sa diska), što ovaj test ne sme da zavisi od toga da li taj fajl trenutno postoji.
    expect(ucitajMockListu(DAN, "")).toBeNull();
  });

  it("parsira mapu valuta->kurs", () => {
    const lista = ucitajMockListu(DAN, JSON.stringify({ EUR: 117.5, USD: 109.1 }))!;
    expect(lista.stavke.find((s) => s.currency === "EUR")).toMatchObject({ rate: 117.5, jedinica: 1 });
    expect(lista.stavke.find((s) => s.currency === "USD")).toMatchObject({ rate: 109.1, jedinica: 1 });
  });

  it("vraća null za neispravan JSON", () => {
    expect(ucitajMockListu(DAN, "ovo nije json")).toBeNull();
  });

  it("preskače vrednosti koje nisu pozitivan broj", () => {
    const lista = ucitajMockListu(DAN, JSON.stringify({ EUR: 117.5, GBP: -1, CHF: "nevalidno" }))!;
    expect(lista.stavke.map((s) => s.currency)).toEqual(["EUR"]);
  });
});

describe("trebaIgnorisatiMock (brana za produkciju)", () => {
  it("ignoriše mock fajl kad je NODE_ENV=production", () => {
    expect(trebaIgnorisatiMock("production")).toBe(true);
  });

  it("koristi mock fajl van produkcije", () => {
    expect(trebaIgnorisatiMock("test")).toBe(false);
    expect(trebaIgnorisatiMock("development")).toBe(false);
    expect(trebaIgnorisatiMock(undefined)).toBe(false);
  });
});
