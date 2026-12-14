// Korak 9h, zadatak tačka 6 - parsiranje NBS XML-a (čista funkcija, fixture je sanitizovan/javni odgovor
// od 11.12.2026, videti CITAJ_ME.md). Bez mreže.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsirajNbsXml } from "./nbs";

const FIKSTURA = readFileSync(join(__dirname, "__fixtures__", "nbs-srednji.xml"), "utf-8");

describe("parsirajNbsXml", () => {
  it("čita broj liste i datum liste iz header-a", () => {
    const lista = parsirajNbsXml(FIKSTURA);
    expect(lista).not.toBeNull();
    expect(lista!.stavke[0].listNumber).toBe(237);
    expect(lista!.stavke[0].listDate.toISOString()).toBe("2026-12-11T00:00:00.000Z");
  });

  it("čita sve stavke sa jedinicom 1 kao rate = Middle_Rate", () => {
    const lista = parsirajNbsXml(FIKSTURA)!;
    const eur = lista.stavke.find((s) => s.currency === "EUR");
    expect(eur).toMatchObject({ rate: 117.7042, jedinica: 1 });
  });

  it("deli rate jedinicom za valute navedene za 100 jedinica (JPY, HUF)", () => {
    const lista = parsirajNbsXml(FIKSTURA)!;
    const jpy = lista.stavke.find((s) => s.currency === "JPY");
    const huf = lista.stavke.find((s) => s.currency === "HUF");
    expect(jpy).toMatchObject({ rate: 0.6988, jedinica: 100 });
    expect(huf).toMatchObject({ rate: 0.2945, jedinica: 100 });
  });

  it("vraća null za prazan/neočekivan odgovor", () => {
    expect(parsirajNbsXml("<html>nešto drugo</html>")).toBeNull();
    expect(parsirajNbsXml("")).toBeNull();
  });
});
