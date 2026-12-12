// Korak "Mejlovi banke 8c" - format brojeva/datuma po vrsti obrasca.
import { describe, expect, it } from "vitest";
import { formatirajDatumZaObrazac, formatirajIznosZaObrazac } from "./format-vrednosti";

describe("formatirajIznosZaObrazac", () => {
  it("obavestenje_devizno - zarez, bez razdvajanja hiljada", () => {
    expect(formatirajIznosZaObrazac("obavestenje_devizno", 1919.97)).toBe("1919,97");
  });

  it("zahtev_prodaja_deviza - tačka, bez razdvajanja hiljada", () => {
    expect(formatirajIznosZaObrazac("zahtev_prodaja_deviza", 1919.97)).toBe("1919.97");
  });

  it("obavestenje_dinarsko - zarez za hiljade, tačka za decimale, sufiks RSD", () => {
    expect(formatirajIznosZaObrazac("obavestenje_dinarsko", 271136.78)).toBe("271,136.78 RSD");
  });

  it("obavestenje_dinarsko - iznos ispod hiljadu nema zarez", () => {
    expect(formatirajIznosZaObrazac("obavestenje_dinarsko", 97.5)).toBe("97.50 RSD");
  });
});

describe("formatirajDatumZaObrazac", () => {
  it("dd.mm.yyyy. sa tačkom na kraju", () => {
    expect(formatirajDatumZaObrazac(new Date(2026, 11, 7))).toBe("07.12.2026.");
  });

  it("dan i mesec ispod 10 su popunjeni nulom", () => {
    expect(formatirajDatumZaObrazac(new Date(2026, 0, 5))).toBe("05.01.2026.");
  });
});
