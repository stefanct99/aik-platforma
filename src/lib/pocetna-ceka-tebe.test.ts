import { describe, it, expect } from "vitest";
import { sastaviCekaTebe } from "./pocetna-ceka-tebe";

describe("sastaviCekaTebe", () => {
  it("prazno kad nema nijedne stavke", () => {
    expect(sastaviCekaTebe({ kasneFakture: [], mejloviZaPregled: [], mejloviZaPovezivanje: [] })).toEqual([]);
  });

  it("redosled: kasne fakture (rok) prvo, pa mejlovi banke (novac)", () => {
    const stavke = sastaviCekaTebe({
      kasneFakture: [{ id: "f1", number: "25/26-3", clientName: "Acme Inc." }],
      mejloviZaPregled: [{ id: "m1" }],
      mejloviZaPovezivanje: [{ id: "m2", naziv: "Northwind Ltd.", iznos: 85000, valuta: "EUR", predlogBroja: "2024-017" }],
    });
    expect(stavke.map((s) => s.vrsta)).toEqual(["rok", "novac", "novac"]);
    expect(stavke[0].naslov).toBe("Faktura 25/26-3 kasni");
    expect(stavke[0].opis).toBe("Acme Inc., pošalji podsetnik.");
    expect(stavke[0].ruta).toBe("/fakture/f1");
    expect(stavke[0].ton).toBe("crvena");
    expect(stavke[1].ton).toBe("limeta");
    expect(stavke[2].ton).toBe("cilibar");
  });

  it("mejl za pregled (ceka_odobrenje) postaje 'Obrazac za banku'", () => {
    const [stavka] = sastaviCekaTebe({
      kasneFakture: [],
      mejloviZaPregled: [{ id: "m1" }],
      mejloviZaPovezivanje: [],
    });
    expect(stavka).toMatchObject({
      naslov: "Obrazac za banku",
      opis: "Spreman, pregledaj pa pošalji.",
      cta: "Pregledaj",
      ruta: "/mejlovi-banke/m1",
    });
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
      mejloviZaPregled: [{ id: "m1" }],
      mejloviZaPovezivanje: [],
    });
    expect(stavke.map((s) => s.kljuc)).toEqual(["faktura-f1", "faktura-f2", "pregled-m1"]);
  });
});
