// Korak 10e-7d: tekst/odluke ekrana kad fali jedno od dva rešenja.
import { describe, expect, it } from "vitest";
import { grupaKojaFali, grupaStavke, tekstCekaSeFajl, tekstCekaSeStavka, tekstDugmetaOtpremi } from "./prikaz-spojenog";

describe("grupaStavke", () => {
  it("porez je svoja grupa, pio/zdravstveno/nezaposlenost su doprinosi", () => {
    expect(grupaStavke("porez")).toBe("porez");
    expect(grupaStavke("pio")).toBe("doprinosi");
    expect(grupaStavke("zdravstveno")).toBe("doprinosi");
    expect(grupaStavke("nezaposlenost")).toBe("doprinosi");
  });
});

describe("grupaKojaFali", () => {
  it("'fali_porez' -> 'porez', 'fali_doprinosi' -> 'doprinosi'", () => {
    expect(grupaKojaFali("fali_porez")).toBe("porez");
    expect(grupaKojaFali("fali_doprinosi")).toBe("doprinosi");
  });
  it("'potpuno' i 'nepotpuno_drugo' -> null (nema dugme 'Otpremi rešenje o ...')", () => {
    expect(grupaKojaFali("potpuno")).toBeNull();
    expect(grupaKojaFali("nepotpuno_drugo")).toBeNull();
  });
});

describe("tekst za grupu koja fali", () => {
  it("porez", () => {
    expect(tekstCekaSeFajl("porez")).toBe("Rešenje o porezu: čeka se");
    expect(tekstCekaSeStavka("porez")).toBe("Čeka rešenje o porezu");
    expect(tekstDugmetaOtpremi("porez")).toBe("Otpremi rešenje o porezu");
  });
  it("doprinosi", () => {
    expect(tekstCekaSeFajl("doprinosi")).toBe("Rešenje o doprinosima: čeka se");
    expect(tekstCekaSeStavka("doprinosi")).toBe("Čeka rešenje o doprinosima");
    expect(tekstDugmetaOtpremi("doprinosi")).toBe("Otpremi rešenje o doprinosima");
  });
});
