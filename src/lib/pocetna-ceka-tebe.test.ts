import { describe, it, expect } from "vitest";
import { sastaviCekaTebe } from "./pocetna-ceka-tebe";

describe("sastaviCekaTebe", () => {
  it("prazno kad nema nijedne stavke", () => {
    expect(sastaviCekaTebe({ kasneFakture: [], mejloviZaPregled: [], mejloviZaPovezivanje: [] })).toEqual([]);
  });

  it("redosled: kasne fakture (rok) prvo, pa mejlovi banke (novac)", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [{ id: "f1", number: "25/26-3", clientName: "Acme Inc." }],
      mejloviZaPregled: [{ id: "m1", senderName: "Erste Bank", amount: 125000, currency: "EUR" }],
      mejloviZaPovezivanje: [{ id: "m2", naziv: "Northwind Ltd.", iznos: 85000, valuta: "EUR", predlogBroja: "2024-017" }],
    });
    expect(stavke.map((s) => s.vrsta)).toEqual(["rok", "novac", "novac"]);
    expect(stavke[0].naslov).toBe("Faktura 25/26-3 kasni");
    expect(stavke[0].opis).toBe("Acme Inc., pošalji podsetnik.");
    expect(stavke[0].ruta).toBe("/fakture/f1");
    expect(stavke[0].ton).toBe("crvena");
    expect(stavke[1].ton).toBe("cilibar");
    expect(stavke[2].ton).toBe("cilibar");
  });

  it("rok za porez (hitan) postaje treća vrsta stavke, poslednji u redu (frejm Po1)", () => {
    const rok = new Date("2027-01-15T00:00:00.000Z");
    const stavke = sastaviCekaTebe({
      kasneFakture: [{ id: "f1", number: "25/26-3", clientName: "Acme Inc." }],
      mejloviZaPregled: [{ id: "m1", senderName: "Erste Bank", amount: 125000, currency: "EUR" }],
      mejloviZaPovezivanje: [],
      porezRok: { rok, danaDoRoka: 27 },
    });
    expect(stavke.map((s) => s.vrsta)).toEqual(["rok", "novac", "porez"]);
    expect(stavke[2]).toMatchObject({
      kljuc: "porez-rok",
      ton: "neutralna",
      naslov: "Porez i doprinosi",
      opis: "Rok 15.01.2027.",
      cta: "27 dana",
      ruta: "/porez",
    });
  });

  it("bez rok za porez (nije hitan ili nema ga) - nema stavke", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [],
      porezRok: null,
    });
    expect(stavke).toEqual([]);
  });

  it("'Prvi ulaz' (onboarding deo 1/2): bez rešenja (imaResenje=false) dodaje podsetnik, bez poreskog roka", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [],
      imaResenje: false,
    });
    expect(stavke).toEqual([
      {
        kljuc: "porez-nema-resenje",
        vrsta: "porez",
        ton: "neutralna",
        naslov: "Dodaj rešenje da vidiš rokove",
        opis: "Bez njega ne računam akontacije i rokove.",
        cta: "Dodaj",
        ruta: "/porez/dodaj-resenje",
      },
    ]);
  });

  it("'Prvi ulaz' deo 2: bez mejlova banke (imaMejlBanke=false) dodaje simetričan podsetnik, poslednji u redu", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [],
      imaResenje: true,
      imaMejlBanke: false,
    });
    expect(stavke).toEqual([
      {
        kljuc: "mejlovi-nije-povezano",
        vrsta: "novac",
        ton: "neutralna",
        naslov: "Poveži mejlove banke",
        opis: "Da sama vidim uplate iz inostranstva.",
        cta: "Poveži",
        ruta: "/mejlovi-banke",
      },
    ]);
  });

  it("'Prvi ulaz' deo 2: oba podsetnika (rešenje i mejlovi) mogu da se pojave zajedno, rešenje prvo", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [],
      imaResenje: false,
      imaMejlBanke: false,
    });
    expect(stavke.map((s) => s.kljuc)).toEqual(["porez-nema-resenje", "mejlovi-nije-povezano"]);
  });

  it("'Prvi ulaz': kad postoji hitan rok za porez, podsetnik se NE dodaje (rok ima prednost)", () => {
    const rok = new Date("2027-01-15T00:00:00.000Z");
    const stavke = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [],
      porezRok: { rok, danaDoRoka: 27 },
      imaResenje: false,
    });
    expect(stavke.map((s) => s.kljuc)).toEqual(["porez-rok"]);
  });

  it("'Prvi ulaz': kad rešenje postoji (imaResenje=true) i nema hitnog roka, nema ni jedne poreske stavke", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [],
      imaResenje: true,
    });
    expect(stavke).toEqual([]);
  });

  it("mejl za pregled (ceka_odobrenje) postaje 'Odobri mejl banke', opis je banka + iznos (frejm Po1)", () => {
    const [stavka] = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [{ id: "m1", senderName: "Erste Bank", amount: 125000, currency: "EUR" }],
      mejloviZaPovezivanje: [],
    });
    expect(stavka).toMatchObject({
      naslov: "Odobri mejl banke",
      opis: "Erste · 1.250,00 EUR",
      cta: "Odobri",
      ruta: "/mejlovi-banke/m1",
    });
  });

  it("naziv banke bez završnog 'Bank'/'banka' ostaje nepromenjen", () => {
    const [stavka] = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [{ id: "m2", senderName: "Raiffeisen", amount: 50000, currency: "EUR" }],
      mejloviZaPovezivanje: [],
    });
    expect(stavka.opis).toBe("Raiffeisen · 500,00 EUR");
  });

  it("mejl za povezivanje SA predlogom fakture nudi 'Potvrdi'", () => {
    const [stavka] = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [{ id: "m2", naziv: "Northwind Ltd.", iznos: 85000_00, valuta: "EUR", predlogBroja: "2024-017" }],
    });
    expect(stavka).toMatchObject({
      naslov: "Uplata od Northwind Ltd.",
      opis: "Za fakturu 2024-017?",
      cta: "Potvrdi",
    });
  });

  it("mejl za povezivanje BEZ predloga fakture nudi 'Poveži' i prikazuje iznos", () => {
    const [stavka] = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [],
      mejloviZaPovezivanje: [{ id: "m3", naziv: "Nepoznat pošiljalac", iznos: 85000_00, valuta: "EUR", predlogBroja: null }],
    });
    expect(stavka).toMatchObject({
      naslov: "Uplata od Nepoznat pošiljalac",
      opis: "Nemam fakturu za 85.000,00 €.",
      cta: "Poveži",
    });
  });

  it("više kasnih faktura zadržava sopstveni redosled ispred mejlova", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [
        { id: "f1", number: "25/26-3", clientName: "Acme Inc." },
        { id: "f2", number: "25/26-4", clientName: "Northwind Ltd." },
      ],
      mejloviZaPregled: [{ id: "m1", senderName: "Erste Bank", amount: 125000, currency: "EUR" }],
      mejloviZaPovezivanje: [],
    });
    expect(stavke.map((s) => s.kljuc)).toEqual(["faktura-f1", "faktura-f2", "pregled-m1"]);
  });
});
