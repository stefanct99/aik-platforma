// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8/PhMb8) - čist test, bez baze.
import { describe, expect, it } from "vitest";
import {
  efektivnoAutoSendKlijenta,
  ocisciFxSellPercent,
  tekstEfektivnogStanja,
  validirajPodesavanjaSlanja,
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
