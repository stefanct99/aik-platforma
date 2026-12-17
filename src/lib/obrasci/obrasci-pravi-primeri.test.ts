// Korak "Mejlovi banke 8c" - testovi nad PRAVIM obrascima iz test-mejlovi/obrasci/ (van gita, sadrže prave
// lične podatke u popunjenim primercima). Testovi se SAMI PRESKAČU ako fajl ne postoji (zadatak tačka 5), i
// NIKAD ne ispisuju ličnu vrednost - proveravaju SAMO strukturu (broj polja, da li obrazac ima polja,
// otisak kao hex string), nikad sadržaj polja/natpisa.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { izracunajOtisakObrasca, izvuciPlanObrasca, jeDegenerisanPlanObrasca } from "./plan-obrasca";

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

// Korak "Mejlovi banke 8h" - stabilnost otiska: DVA RAZLIČITA prava primerka ISTOG obrasca (različita
// transakcija) moraju dati ISTI otisak (preduslov za prepoznavanje u FormTemplate), a RAZLIČITI tipovi
// obrasca moraju dati RAZLIČIT otisak. Dokazano na pravim primercima (izveštaj) - ovde samo trajna provera,
// bez ikakve lične vrednosti (samo poređenje hex stringova).
describe("pravi obrasci - stabilnost otiska preko različitih primeraka", () => {
  const deviznoA = "Devizni prilivi pravna lica-FT25268NZ317.pdf";
  const deviznoB = "Devizni prilivi pravna lica-FT25280BHXXQ.pdf";
  it.skipIf(!postoji(deviznoA) || !postoji(deviznoB))("devizno obaveštenje - dva prava primerka, isti otisak", async () => {
    const planA = await izvuciPlanObrasca(await fs.promises.readFile(putanja(deviznoA)));
    const planB = await izvuciPlanObrasca(await fs.promises.readFile(putanja(deviznoB)));
    expect(izracunajOtisakObrasca(planA)).toBe(izracunajOtisakObrasca(planB));
  });

  const dinarskoA = "Priliv 485012.pdf";
  const dinarskoB = "Priliv 486483.pdf";
  it.skipIf(!postoji(dinarskoA) || !postoji(dinarskoB))("dinarsko obaveštenje - dva prava primerka, isti otisak", async () => {
    const planA = await izvuciPlanObrasca(await fs.promises.readFile(putanja(dinarskoA)));
    const planB = await izvuciPlanObrasca(await fs.promises.readFile(putanja(dinarskoB)));
    expect(izracunajOtisakObrasca(planA)).toBe(izracunajOtisakObrasca(planB));
  });

  it.skipIf(!postoji(deviznoA) || !postoji(dinarskoA))("devizno i dinarsko obaveštenje - različit otisak", async () => {
    const planDevizno = await izvuciPlanObrasca(await fs.promises.readFile(putanja(deviznoA)));
    const planDinarsko = await izvuciPlanObrasca(await fs.promises.readFile(putanja(dinarskoA)));
    expect(izracunajOtisakObrasca(planDevizno)).not.toBe(izracunajOtisakObrasca(planDinarsko));
  });
});

// Korak 8h (poslednje pre pregleda, tačka 1): poznata tri obrasca (devizno sa poljima, dinarsko BEZ polja
// ali sa stabilnim natpisima, zahtev sa poljima) moraju ostati prepoznata kao NEDEGENERISANI - inače bi
// mapirajObrazac (mapa-obrasca.ts) netačno odbio da ih ikad upiše/pogodi u FormTemplate kešu.
describe("pravi obrasci - nisu degenerisani (keš i dalje radi)", () => {
  for (const ime of [
    "Devizni prilivi pravna lica.pdf",
    "Priliv 485012.pdf",
    "Priliv 486483.pdf",
    "Zahtev za prodaju deviza.pdf",
    "Zahtev za prodaju deviza - USD.pdf",
  ]) {
    it.skipIf(!postoji(ime))(`${ime} - nije degenerisan plan`, async () => {
      const plan = await izvuciPlanObrasca(await fs.promises.readFile(putanja(ime)));
      expect(jeDegenerisanPlanObrasca(plan)).toBe(false);
    });
  }
});
