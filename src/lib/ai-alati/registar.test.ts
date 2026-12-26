import { describe, expect, it, vi } from "vitest";

// Jedan alat se namerno "pokvari" (baca umesto da vrati {ok:false}) da se testira da registar.ts hvata
// SVAKI throw, ne samo greške koje sam alat predvidi - vi.mock mora biti pre importa registar.ts.
vi.mock("./kursevi", async (originalImport) => {
  const original = await originalImport<typeof import("./kursevi")>();
  return {
    ...original,
    izvrsi: async () => {
      throw new Error("tajna greška baze");
    },
  };
});

import { DEFINICIJE_ALATA, izvrsiAlat } from "./registar";

describe("registar alata", () => {
  it("DEFINICIJE_ALATA sadrži svih 7 alata sa name/description/input_schema", () => {
    expect(DEFINICIJE_ALATA.map((d) => d.name).sort()).toEqual(
      [
        "fakture_lista",
        "kursevi",
        "limit_pausalca",
        "mejlovi_banke",
        "prihodi_pregled",
        "rokovi_i_porez",
        "top_klijenti",
      ].sort(),
    );
    for (const def of DEFINICIJE_ALATA) {
      expect(def.description.length).toBeGreaterThan(0);
      expect(def.input_schema.type).toBe("object");
    }
  });

  it("nepoznat alat vraća {ok:false}, ne baca", async () => {
    const rezultat = await izvrsiAlat("ne_postoji", {}, { userId: "nebitno" });
    expect(rezultat).toEqual({ ok: false, poruka: "Nepoznat alat." });
  });

  it("neočekivan throw unutar alata se hvata - bezbedna poruka, nikad stack trace", async () => {
    const konzola = vi.spyOn(console, "error").mockImplementation(() => {});
    const rezultat = await izvrsiAlat("kursevi", { valuta: "RSD" }, { userId: "nebitno" });
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.poruka).not.toContain("tajna greška baze");
    expect(rezultat.poruka).not.toMatch(/Error|stack/i);
    konzola.mockRestore();
  });
});
