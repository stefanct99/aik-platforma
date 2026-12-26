import { describe, expect, it } from "vitest";
import { parsirajSseBafer } from "./ai-sse-klijent";

describe("parsirajSseBafer", () => {
  it("parsira jedan kompletan događaj", () => {
    const { dogadjaji, ostatak } = parsirajSseBafer('event: razgovor\ndata: {"razgovorId":"r1"}\n\n');
    expect(dogadjaji).toEqual([{ tip: "razgovor", razgovorId: "r1" }]);
    expect(ostatak).toBe("");
  });

  it("parsira više događaja stiglih u jednom komadu", () => {
    const bafer =
      'event: alat\ndata: {"naziv":"limit_pausalca"}\n\n' +
      'event: tekst\ndata: {"deo":"Zdravo"}\n\n' +
      'event: tekst\ndata: {"deo":" svete"}\n\n';
    const { dogadjaji, ostatak } = parsirajSseBafer(bafer);
    expect(dogadjaji).toEqual([
      { tip: "alat", naziv: "limit_pausalca" },
      { tip: "tekst", deo: "Zdravo" },
      { tip: "tekst", deo: " svete" },
    ]);
    expect(ostatak).toBe("");
  });

  it("čuva nepotpun deo u ostatku dok se komad podeli na dva poziva (delimičan chunk)", () => {
    const prvi = parsirajSseBafer('event: tekst\ndata: {"deo":"Zdra');
    expect(prvi.dogadjaji).toEqual([]);
    expect(prvi.ostatak).toBe('event: tekst\ndata: {"deo":"Zdra');

    const drugi = parsirajSseBafer(prvi.ostatak + 'vo"}\n\nevent: kraj\ndata: {"porukaId":"p1"}\n\n');
    expect(drugi.dogadjaji).toEqual([{ tip: "tekst", deo: "Zdravo" }, { tip: "kraj", porukaId: "p1" }]);
    expect(drugi.ostatak).toBe("");
  });

  it("prekid toka ostavlja nedovršen blok trajno u ostatku (nikad ne postane događaj)", () => {
    const { dogadjaji, ostatak } = parsirajSseBafer('event: tekst\ndata: {"deo":"nedovrseno"');
    expect(dogadjaji).toEqual([]);
    expect(ostatak).toBe('event: tekst\ndata: {"deo":"nedovrseno"');
  });

  it("tiho preskače nepoznato ime događaja", () => {
    const { dogadjaji } = parsirajSseBafer('event: nepoznato\ndata: {"x":1}\n\n');
    expect(dogadjaji).toEqual([]);
  });

  it("tiho preskače neispravan JSON", () => {
    const { dogadjaji } = parsirajSseBafer("event: tekst\ndata: {nije json}\n\n");
    expect(dogadjaji).toEqual([]);
  });

  it("parsira događaj greška", () => {
    const { dogadjaji } = parsirajSseBafer('event: greska\ndata: {"poruka":"Ogranicenje dostignuto."}\n\n');
    expect(dogadjaji).toEqual([{ tip: "greska", poruka: "Ogranicenje dostignuto." }]);
  });
});
