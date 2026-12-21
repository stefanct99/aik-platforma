import { describe, expect, it } from "vitest";
import {
  formatNovacBezDecimala,
  formatNovacKompaktno,
  formatNovacPuno,
  formatProcenat,
  formatProcenatCeo,
  formatProcenatPrirodno,
} from "./money";

describe("formatNovacKompaktno (lista, kartice - Korak 8a ispravka)", () => {
  it("okrugli iznosi bez decimala, za svaku valutu (primeri iz zadatka)", () => {
    expect(formatNovacKompaktno(120000, "EUR")).toBe("1.200 €");
    expect(formatNovacKompaktno(85000, "EUR")).toBe("850 €");
    expect(formatNovacKompaktno(8500000, "RSD")).toBe("85.000 din");
    expect(formatNovacKompaktno(210000, "USD")).toBe("2.100 $");
  });

  it("neokrugli iznosi sa dve decimale (primer iz zadatka)", () => {
    expect(formatNovacKompaktno(44128, "USD")).toBe("441,28 $");
  });

  it("tačka kao hiljaditi razdvajač, zarez kao decimalni", () => {
    expect(formatNovacKompaktno(123456789, "EUR")).toBe("1.234.567,89 €");
  });
});

describe("formatNovacPuno (pregled fakture, forme, dokument - Korak 8a ispravka)", () => {
  it("uvek dve decimale, za svaku valutu uključujući RSD (primeri iz zadatka)", () => {
    expect(formatNovacPuno(120000, "EUR")).toBe("1.200,00 €");
    expect(formatNovacPuno(8500000, "RSD")).toBe("85.000,00 din");
    expect(formatNovacPuno(44128, "USD")).toBe("441,28 $");
  });

  it("nepoznata valuta koristi sam kod kao simbol", () => {
    expect(formatNovacPuno(10000, "GBP")).toBe("100,00 GBP");
  });
});

describe("formatNovacBezDecimala (kartica limita na Početnoj - ispravka)", () => {
  it("nikad ne prikazuje decimale, ni kad iznos nije ceo dinar", () => {
    expect(formatNovacBezDecimala(216000050, "RSD")).toBe("2.160.001 din");
    expect(formatNovacBezDecimala(600000000, "RSD")).toBe("6.000.000 din");
  });

  it("zaokružuje na najbliži ceo dinar", () => {
    expect(formatNovacBezDecimala(100049, "RSD")).toBe("1.000 din");
    expect(formatNovacBezDecimala(100050, "RSD")).toBe("1.001 din");
  });
});

describe("formatProcenat (kartica limita, baner upozorenja - Korak 9a/9f)", () => {
  it("jedna decimala, srpski format (zarez)", () => {
    expect(formatProcenat(83.7)).toBe("83,7");
    expect(formatProcenat(92.345)).toBe("92,3");
  });

  it("ceo broj dobija jednu decimalnu nulu", () => {
    expect(formatProcenat(80)).toBe("80,0");
  });
});

describe("formatProcenatCeo (baner limita na Početnoj - ispravka)", () => {
  it("nikad ne prikazuje decimalu, ni kad procenat nije ceo broj", () => {
    expect(formatProcenatCeo(92.345)).toBe("92");
    expect(formatProcenatCeo(80)).toBe("80");
  });

  it("zaokružuje na najbliži ceo broj", () => {
    expect(formatProcenatCeo(92.49)).toBe("92");
    expect(formatProcenatCeo(92.5)).toBe("93");
  });
});

describe("formatProcenatPrirodno (udeo klijenata - Korak 9g)", () => {
  it("ceo broj je bez suvišne ',0'", () => {
    expect(formatProcenatPrirodno(78)).toBe("78");
    expect(formatProcenatPrirodno(100)).toBe("100");
  });

  it("decimalni broj zadržava jednu decimalu", () => {
    expect(formatProcenatPrirodno(21.4)).toBe("21,4");
    expect(formatProcenatPrirodno(13.7)).toBe("13,7");
  });
});
