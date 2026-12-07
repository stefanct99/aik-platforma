// Mejlovi banke, Korak "Mejlovi banke 5" ("Treba mi tvoja pomoć") - čist test, bez baze.
import { describe, expect, it } from "vitest";
import {
  DOZVOLJENI_TIPOVI_PRILOGA,
  NAJVECA_VELICINA_PRILOGA,
  NAJVECI_BROJ_PRILOGA,
  dogadjajOdgovoreno,
  ocistiNazivFajla,
  ociscenNazivKlijenta,
  podrazumevaniOdgovorBanci,
  tekstUpozorenjaPriliv,
  validirajBrojPriloga,
  validirajOdgovorBanci,
  validirajPrilogOdgovora,
} from "./mejl-banke-pomoc";

describe("ociscenNazivKlijenta", () => {
  it("skraćuje/čisti razmake", () => {
    expect(ociscenNazivKlijenta("  Delta   Studio SRL  ")).toBe("Delta Studio SRL");
  });
  it("uklanja uglaste zagrade i kontrolne znakove (nepouzdan tekst iz mejla)", () => {
    expect(ociscenNazivKlijenta("Acme <script>\u0007 Inc.")).toBe("Acme script Inc.");
  });
  it("skraćuje na 120 znakova", () => {
    const dugacak = "A".repeat(200);
    expect(ociscenNazivKlijenta(dugacak)).toBe("A".repeat(120));
  });
  it("prazan/samo razmaci -> prazan string (pozivalac javlja grešku)", () => {
    expect(ociscenNazivKlijenta("   ")).toBe("");
  });
});

describe("tekstUpozorenjaPriliv", () => {
  it("tačan tekst iz frejma sa stvarnim podacima", () => {
    expect(tekstUpozorenjaPriliv({ amount: 125000, currency: "EUR", posiljalac: "Delta Studio SRL" })).toBe(
      "Nemam fakturu na 1.250,00 EUR za pošiljaoca Delta Studio SRL. Reci mi šta da radim.",
    );
  });
});

describe("podrazumevaniOdgovorBanci", () => {
  it("sadrži potpis vlasnika", () => {
    const tekst = podrazumevaniOdgovorBanci("Stefan Milošević");
    expect(tekst).toContain("Stefan Milošević");
    expect(tekst).toContain("Poštovani");
  });
});

describe("validirajOdgovorBanci", () => {
  it("prazan tekst (i samo razmaci) se odbija", () => {
    expect(validirajOdgovorBanci("")).toBe("Odgovor ne sme biti prazan.");
    expect(validirajOdgovorBanci("   \n  ")).toBe("Odgovor ne sme biti prazan.");
  });
  it("tekst preko 5000 znakova se odbija", () => {
    expect(validirajOdgovorBanci("a".repeat(5001))).not.toBeNull();
  });
  it("normalan tekst prolazi", () => {
    expect(validirajOdgovorBanci("Poštovani, u prilogu šaljem dokument.")).toBeNull();
  });
});

describe("validirajPrilogOdgovora", () => {
  it("prevelik fajl se odbija", () => {
    const greska = validirajPrilogOdgovora({ naziv: "veliki.pdf", velicina: NAJVECA_VELICINA_PRILOGA + 1, prepoznatTip: "pdf" });
    expect(greska).toBe('"veliki.pdf" je preko 10 MB, nije dodat.');
  });
  it("nepoznat/nedozvoljen tip sadržaja se odbija (bez obzira na ekstenziju)", () => {
    const greska = validirajPrilogOdgovora({ naziv: "lazni.pdf", velicina: 100, prepoznatTip: null });
    expect(greska).toBe('"lazni.pdf" mora biti PDF, JPG ili PNG.');
  });
  it("ispravan prilog prolazi", () => {
    for (const tip of DOZVOLJENI_TIPOVI_PRILOGA) {
      expect(validirajPrilogOdgovora({ naziv: "dokument", velicina: 1000, prepoznatTip: tip })).toBeNull();
    }
  });
});

describe("validirajBrojPriloga", () => {
  it(`dozvoljava do ${NAJVECI_BROJ_PRILOGA} priloga`, () => {
    expect(validirajBrojPriloga(NAJVECI_BROJ_PRILOGA)).toBeNull();
  });
  it("odbija više od limita", () => {
    expect(validirajBrojPriloga(NAJVECI_BROJ_PRILOGA + 1)).not.toBeNull();
  });
});

describe("ocistiNazivFajla", () => {
  it("uklanja putanju, ostaje samo ime fajla", () => {
    expect(ocistiNazivFajla("../../etc/malicious/ugovor.pdf")).toBe("ugovor.pdf");
    expect(ocistiNazivFajla("C:\\Users\\x\\faktura.pdf")).toBe("faktura.pdf");
  });
  it("uklanja kontrolne znakove", () => {
    expect(ocistiNazivFajla("ugovor\u0000.pdf")).toBe("ugovor.pdf");
  });
  it("prazno ime posle čišćenja -> 'prilog'", () => {
    expect(ocistiNazivFajla("")).toBe("prilog");
  });
  it("skraćuje preduge nazive", () => {
    expect(ocistiNazivFajla("a".repeat(300) + ".pdf").length).toBeLessThanOrEqual(200);
  });
});

describe("dogadjajOdgovoreno", () => {
  it("tačan tekst iz zadatka, sa vremenom klika", () => {
    const sada = new Date("2026-12-06T10:00:00.000Z");
    expect(dogadjajOdgovoreno(sada)).toEqual({ label: "Ti si odgovorio banci", at: sada.toISOString() });
  });
});
