// Korak "Mejlovi banke 8c" - testovi nad PRAVIM obrascima iz test-mejlovi/obrasci/ (van gita, sadrže prave
// lične podatke u popunjenim primercima). Testovi se SAMI PRESKAČU ako fajl ne postoji (zadatak tačka 5), i
// NIKAD ne ispisuju ličnu vrednost - proveravaju SAMO strukturu (broj polja, da li obrazac ima polja,
// otisak kao hex string), nikad sadržaj polja/natpisa.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { izracunajOtisakObrasca, izvuciPlanObrasca } from "./plan-obrasca";

const FOLDER = path.join(process.cwd(), "test-mejlovi", "obrasci");

function putanja(ime: string): string {
  return path.join(FOLDER, ime);
}
function postoji(ime: string): boolean {
  return fs.existsSync(putanja(ime));
}

describe("pravi obrasci - devizno obaveštenje (prazan)", () => {
  const ime = "Devizni prilivi pravna lica.pdf";
  it.skipIf(!postoji(ime))("ima AcroForm polja", async () => {
    const bajtovi = await fs.promises.readFile(putanja(ime));
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(true);
    expect(plan.polja.length).toBeGreaterThan(0);
    expect(izracunajOtisakObrasca(plan)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("pravi obrasci - dinarsko obaveštenje (ravan PDF, bez polja)", () => {
  for (const ime of ["Priliv 486483.pdf", "Priliv 485012.pdf"]) {
    it.skipIf(!postoji(ime))(`${ime} - nema AcroForm polja`, async () => {
      const bajtovi = await fs.promises.readFile(putanja(ime));
      const plan = await izvuciPlanObrasca(bajtovi);
      expect(plan.imaPolja).toBe(false);
      expect(plan.polja).toHaveLength(0);
      expect(plan.tekstualneStavke.length).toBeGreaterThan(0);
      expect(izracunajOtisakObrasca(plan)).toMatch(/^[0-9a-f]{64}$/);
    });
  }
});

describe("pravi obrasci - zahtev za prodaju deviza", () => {
  it.skipIf(!postoji("Zahtev za prodaju deviza.pdf"))("stari zahtev - 12 polja", async () => {
    const bajtovi = await fs.promises.readFile(putanja("Zahtev za prodaju deviza.pdf"));
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(true);
    expect(plan.polja).toHaveLength(12);
  });

  it.skipIf(!postoji("Zahtev za prodaju deviza - USD.pdf"))("novi zahtev - 11 polja", async () => {
    const bajtovi = await fs.promises.readFile(putanja("Zahtev za prodaju deviza - USD.pdf"));
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(true);
    expect(plan.polja).toHaveLength(11);
  });
});
