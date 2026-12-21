import { describe, it, expect } from "vitest";
import { pozdravPoDobuDana, izaberiRecenicuStanja, jeRokHitan } from "./pocetna-status";

describe("pozdravPoDobuDana", () => {
  it("pre 11h je jutro", () => {
    expect(pozdravPoDobuDana(8)).toBe("Dobro jutro");
    expect(pozdravPoDobuDana(10)).toBe("Dobro jutro");
  });
  it("11h do 18h je dan", () => {
    expect(pozdravPoDobuDana(11)).toBe("Dobar dan");
    expect(pozdravPoDobuDana(17)).toBe("Dobar dan");
  });
  it("18h i kasnije je veče", () => {
    expect(pozdravPoDobuDana(18)).toBe("Dobro veče");
    expect(pozdravPoDobuDana(23)).toBe("Dobro veče");
  });
});

describe("izaberiRecenicuStanja", () => {
  const DANAS = new Date(2026, 10, 15);

  it("!allDone, nedostaje samo rešenje", () => {
    const r = izaberiRecenicuStanja({
      allDone: false,
      nedostajeSamoResenje: true,
      nacinPlacanjaAuto: false,
      limitProcenat: 0,
      hitniRokovi: [],
      danas: DANAS,
    });
    expect(r).toEqual({ tekst: "Još samo rešenje Poreske uprave i sve je spremno.", upozorenje: true });
  });

  it("!allDone, nedostaje i nešto drugo", () => {
    const r = izaberiRecenicuStanja({
      allDone: false,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: false,
      limitProcenat: 0,
      hitniRokovi: [],
      danas: DANAS,
    });
    expect(r).toEqual({
      tekst: "Nalog je spreman. Još par koraka i krećem da radim umesto tebe.",
      upozorenje: true,
    });
  });

  it("allDone, automatsko plaćanje, limit ispod 80%", () => {
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: true,
      limitProcenat: 64,
      hitniRokovi: [],
      danas: DANAS,
    });
    expect(r).toEqual({
      tekst: "Sve je pod kontrolom. Plaćanje poreza ide automatski iz banke.",
      upozorenje: false,
    });
  });

  it("allDone, automatsko plaćanje, limit 80%+ - pominje limit umesto 'sve pod kontrolom'", () => {
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: true,
      limitProcenat: 90,
      hitniRokovi: [],
      danas: DANAS,
    });
    expect(r).toEqual({
      tekst: "Prihod je blizu limita za paušalce. Plaćanje poreza ide automatski iz banke.",
      upozorenje: true,
    });
  });

  it("allDone, ručno plaćanje, bez hitnih rokova", () => {
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: false,
      limitProcenat: 50,
      hitniRokovi: [],
      danas: DANAS,
    });
    expect(r).toEqual({ tekst: "Sve je pod kontrolom.", upozorenje: false });
  });

  it("allDone, ručno plaćanje, rok sutra - jedna stvar", () => {
    const sutra = new Date(2026, 10, 16);
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: false,
      limitProcenat: 50,
      hitniRokovi: [{ rok: sutra }],
      danas: DANAS,
    });
    expect(r).toEqual({ tekst: "Jedna stvar čeka tebe. Rok za plaćanje je sutra.", upozorenje: true });
  });

  it("allDone, ručno plaćanje, rok danas", () => {
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: false,
      limitProcenat: 50,
      hitniRokovi: [{ rok: DANAS }],
      danas: DANAS,
    });
    expect(r.tekst).toBe("Jedna stvar čeka tebe. Rok za plaćanje je danas.");
  });

  it("allDone, ručno plaćanje, rok već prošao", () => {
    const juce = new Date(2026, 10, 14);
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: false,
      limitProcenat: 50,
      hitniRokovi: [{ rok: juce }],
      danas: DANAS,
    });
    expect(r.tekst).toBe("Jedna stvar čeka tebe. Kasni.");
  });

  it("allDone, ručno plaćanje, više hitnih rokova - množina", () => {
    const r = izaberiRecenicuStanja({
      allDone: true,
      nedostajeSamoResenje: false,
      nacinPlacanjaAuto: false,
      limitProcenat: 50,
      hitniRokovi: [{ rok: DANAS }, { rok: DANAS }],
      danas: DANAS,
    });
    expect(r).toEqual({ tekst: "2 stvari čekaju tebe.", upozorenje: true });
  });
});

describe("jeRokHitan", () => {
  const DANAS = new Date(2026, 10, 15);
  it("rok za 7 dana je hitan (granica)", () => {
    expect(jeRokHitan(new Date(2026, 10, 22), DANAS)).toBe(true);
  });
  it("rok za 8 dana nije hitan", () => {
    expect(jeRokHitan(new Date(2026, 10, 23), DANAS)).toBe(false);
  });
  it("rok u prošlosti je hitan", () => {
    expect(jeRokHitan(new Date(2026, 10, 1), DANAS)).toBe(true);
  });
});
