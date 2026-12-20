// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8/PhMb8) - čist test, bez baze.
import { describe, expect, it } from "vitest";
import {
  efektivnoAutoSendKlijenta,
  tekstEfektivnogStanja,
  tekstPregledaOdluke,
  validirajPodesavanjaSlanja,
  validirajSifruOsnova,
} from "./mejl-banke-podesavanja";

describe("validirajPodesavanjaSlanja", () => {
  it("prihvata ispravan autoSendMode", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "ask" });
    expect(greske).toEqual({});
  });

  it("odbija nepoznat autoSendMode", () => {
    const greske = validirajPodesavanjaSlanja({ autoSendMode: "nasledi" });
    expect(greske.autoSendMode).toBeDefined();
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

describe("tekstPregledaOdluke (Korak 9k: bez fxMode)", () => {
  it("auto (podrazumevano u prozoru, Mb9 raw HTML)", () => {
    expect(tekstPregledaOdluke("auto")).toBe(
      "Kad banka javi priliv, pročitam mejl, popunim dokumenta i pošaljem ih banci. Dobiješ mejl kad je gotovo. Devize ostaju na deviznom računu dok ih ti ne prodaš.",
    );
  });
  it("ask", () => {
    expect(tekstPregledaOdluke("ask")).toBe(
      "Kad banka javi priliv, pripremim dokumenta i sačekam tvoje odobrenje. Devizni priliv ostaje na računu dok ne odlučiš da li i koliko prodaješ.",
    );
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
