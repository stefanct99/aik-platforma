import { describe, expect, it } from "vitest";
import { vratiSeNaKorakAction } from "./actions";

// Dodatak: server akcije su dostupne preko sirovog HTTP poziva, ne samo kroz TS tip "number" na klijentu
// - ove provere su NAMERNO prve u funkciji (pre trenutniKorisnik()/headers()), tako da se mogu testirati
// bez mokovanja sesije/kolačića (videti i src/lib/business.test.ts, "Prvi ulaz: validacija unosa").
describe("vratiSeNaKorakAction: validacija unosa (dodatak)", () => {
  it("baca grešku za brojeve van 1-3", async () => {
    await expect(vratiSeNaKorakAction(0)).rejects.toThrow();
    await expect(vratiSeNaKorakAction(4)).rejects.toThrow();
    await expect(vratiSeNaKorakAction(-1)).rejects.toThrow();
  });

  it("baca grešku za necele brojeve", async () => {
    await expect(vratiSeNaKorakAction(1.5)).rejects.toThrow();
  });
});
