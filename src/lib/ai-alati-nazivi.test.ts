import { describe, expect, it } from "vitest";
import { nazivAlataZaPrikaz } from "./ai-alati-nazivi";

describe("nazivAlataZaPrikaz", () => {
  it("mapira svih 7 alata u njihove nazive za prikaz", () => {
    expect(nazivAlataZaPrikaz("limit_pausalca")).toBe("Limit za paušalce");
    expect(nazivAlataZaPrikaz("prihodi_pregled")).toBe("Knjiga prihoda");
    expect(nazivAlataZaPrikaz("top_klijenti")).toBe("Klijenti");
    expect(nazivAlataZaPrikaz("fakture_lista")).toBe("Fakture");
    expect(nazivAlataZaPrikaz("rokovi_i_porez")).toBe("Rokovi i porez");
    expect(nazivAlataZaPrikaz("mejlovi_banke")).toBe("Mejlovi banke");
    expect(nazivAlataZaPrikaz("kursevi")).toBe("Kursevi");
  });

  it("vraća interni naziv kao rezervu za nepoznat alat", () => {
    expect(nazivAlataZaPrikaz("nepostojeci_alat")).toBe("nepostojeci_alat");
  });
});
