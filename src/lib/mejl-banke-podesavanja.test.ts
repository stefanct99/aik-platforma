// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8/PhMb8) - čist test, bez baze.
import { describe, expect, it } from "vitest";
import {
  efektivnoAutoSendKlijenta,
  ocisciFxSellPercent,
  tekstEfektivnogStanja,
  tekstPregledaOdluke,
  validirajPodesavanjaSlanja,
  validirajSifruOsnova,
} from "./mejl-banke-podesavanja";

describe("validirajPodesavanjaSlanja", () => {
  it("prihvata ispravnu kombinaciju (proknjizi, bez procenta)", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "proknjizi", fxSellPercent: null });
    expect(greske).toEqual({});
  });

  it("prihvata ispravnu kombinaciju (prodaj_deo, procenat 1-100)", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "auto", fxMode: "prodaj_deo", fxSellPercent: 50 });
    expect(greske).toEqual({});
  });

  it("odbija nepoznat autoSendMode", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "nasledi", fxMode: "proknjizi", fxSellPercent: null });
    expect(greske.autoSendMode).toBeDefined();
  });

  it("odbija nepoznat fxMode", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "nepoznato", fxSellPercent: null });
    expect(greske.fxMode).toBeDefined();
  });

  it("prodaj_deo bez procenta je greška", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: null });
    expect(greske.fxSellPercent).toBeDefined();
  });

  it("prodaj_deo sa procentom 0 je greška (mora biti 1-100)", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 0 });
    expect(greske.fxSellPercent).toBeDefined();
  });

  it("prodaj_deo sa procentom 101 je greška", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 101 });
    expect(greske.fxSellPercent).toBeDefined();
  });

  it("prodaj_deo sa necelim procentom je greška", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 50.5 });
    expect(greske.fxSellPercent).toBeDefined();
  });

  it("prodaj_sve ignoriše procenat (nije obavezan)", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask", fxMode: "prodaj_sve", fxSellPercent: null });
    expect(greske.fxSellPercent).toBeUndefined();
  });
});

describe("ocisciFxSellPercent", () => {
  it("čuva procenat samo za prodaj_deo", () => {
    expect(ocisciFxSellPercent("prodaj_deo", 50)).toBe(50);
  });
  it("vraća null za proknjizi, bez obzira na uneto", () => {
    expect(ocisciFxSellPercent("proknjizi", 50)).toBeNull();
  });
  it("vraća null za prodaj_sve, bez obzira na uneto", () => {
    expect(ocisciFxSellPercent("prodaj_sve", 50)).toBeNull();
  });
});

describe("efektivnoAutoSendKlijenta", () => {
  it("nasledi -> prati opšte ask", () => {
    expect(efektivnoAutoSendKlijenta("ask", "nasledi")).toBe(false);
  });
  it("nasledi -> prati opšte auto", () => {
    expect(efektivnoAutoSendKlijenta("auto", "nasledi")).toBe(true);
  });
  it("explicitno ask uvek false, bez obzira na opšte", () => {
    expect(efektivnoAutoSendKlijenta("auto", "ask")).toBe(false);
  });
  it("explicitno auto uvek true, bez obzira na opšte", () => {
    expect(efektivnoAutoSendKlijenta("ask", "auto")).toBe(true);
  });
});

describe("tekstEfektivnogStanja", () => {
  it("true -> 'Šaljem automatski'", () => {
    expect(tekstEfektivnogStanja(true)).toBe("Šaljem automatski");
  });
  it("false -> 'Tražim odobrenje'", () => {
    expect(tekstEfektivnogStanja(false)).toBe("Tražim odobrenje");
  });
});

describe("tekstPregledaOdluke", () => {
  it("auto + prodaj_sve (podrazumevano u prozoru, Mb9 raw HTML)", () => {
    expect(tekstPregledaOdluke("auto", "prodaj_sve")).toBe(
      "Kad banka javi priliv u evrima, pošaljem joj sva dokumenta i prodam ceo iznos. Dinarski račun se popuni odmah, a ti dobiješ mejl.",
    );
  });
  it("sve 4 kombinacije daju različit, neprazan tekst", () => {
    const kombinacije = [
      ["ask", "proknjizi"],
      ["ask", "prodaj_sve"],
      ["auto", "proknjizi"],
      ["auto", "prodaj_sve"],
    ] as const;
    const tekstovi = kombinacije.map(([a, f]) => tekstPregledaOdluke(a, f));
    for (const t of tekstovi) expect(t.length).toBeGreaterThan(0);
    expect(new Set(tekstovi).size).toBe(4);
  });
});

describe("validirajSifruOsnova", () => {
  it("prihvata tačno 3 cifre", () => {
    expect(validirajSifruOsnova("302")).toBeUndefined();
  });

  it("prihvata podrazumevanu vrednost 302", () => {
    expect(validirajSifruOsnova("302")).toBeUndefined();
  });

  it("odbija prazan unos", () => {
    expect(validirajSifruOsnova("")).toBeDefined();
  });

  it("odbija manje od 3 cifre", () => {
    expect(validirajSifruOsnova("30")).toBeDefined();
  });

  it("odbija više od 3 cifre", () => {
    expect(validirajSifruOsnova("3021")).toBeDefined();
  });

  it("odbija slova", () => {
    expect(validirajSifruOsnova("30a")).toBeDefined();
  });

  it("odbija razmak unutar unosa", () => {
    expect(validirajSifruOsnova("3 2")).toBeDefined();
  });
});
