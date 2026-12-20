// Klijenti: dodavanje, izmena, obavezna polja (zadatak tačka 4).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.beforeEach(async ({ page }) => {
  await page.goto("/fakture/klijenti");
});

test("obavezna polja (Naziv, Adresa) blokiraju čuvanje praznog klijenta", async ({ page }) => {
  await page.getByRole("button", { name: "Novi klijent" }).first().click();
  await page.getByRole("button", { name: "Sačuvaj klijenta" }).click();

  await expect(page.getByText("Unesi naziv klijenta")).toBeVisible();
  await expect(page.getByText("Unesi adresu klijenta")).toBeVisible();
});

test("dodavanje novog klijenta", async ({ page }) => {
  const ime = `E2E Klijent ${Date.now()}`;
  await page.getByRole("button", { name: "Novi klijent" }).first().click();
  await page.getByLabel("Naziv klijenta").fill(ime);
  await page.getByLabel("Adresa").fill("Testna 5, Novi Sad");
  await page.getByLabel("Mejl za fakture").fill("e2e-novi@aik-test.local");
  await page.getByRole("button", { name: "Sačuvaj klijenta" }).click();

  // Tabela (desktop) i kartice (mobilni prikaz) su OBE u DOM-u istovremeno (CSS sakriva jednu po
  // širini ekrana) - .first() uzima tabelarni (desktop) prikaz, dovoljno da potvrdi da je sačuvano.
  await expect(page.getByText(ime).first()).toBeVisible();
});

test("izmena postojećeg klijenta se čuva", async ({ page }) => {
  await page.getByText("Acme Inc. (E2E)").first().click();
  const noviNaziv = "Acme Inc. (E2E, izmenjeno)";
  const poljeNaziv = page.getByLabel("Naziv klijenta");
  await poljeNaziv.fill(noviNaziv);
  await page.getByRole("button", { name: "Sačuvaj izmene" }).click();

  await expect(page.getByText(noviNaziv).first()).toBeVisible();

  // Vrati ime nazad (ostali testovi/pokretanja se oslanjaju na originalno ime klijenta).
  await page.getByText(noviNaziv).first().click();
  await page.getByLabel("Naziv klijenta").fill("Acme Inc. (E2E)");
  await page.getByRole("button", { name: "Sačuvaj izmene" }).click();
  await expect(page.getByText("Acme Inc. (E2E)").first()).toBeVisible();
});

// Korak 9k: panel klijenta više nema sekciju "Devizni priliv od ovog klijenta" (Client.fxMode više ništa
// ne odlučuje - izbor se pravi pri odobravanju/kroz "Prodaj devize"), samo "Mejlovi banke za ovog
// klijenta" ostaje. Čuvanje klijenta ne sme da dirne postojeću vrednost Client.fxMode u bazi.
test("panel klijenta nema sekciju za devizni priliv, čuvanje ne dira Client.fxMode", async ({ page }) => {
  const pre = e2eDb("find-client-by-name", { clientName: "Acme Inc. (E2E)" }) as { id: string | null; fxMode: string | null };
  expect(pre.id).not.toBeNull();

  await page.getByText("Acme Inc. (E2E)").first().click();
  await expect(page.getByText("Devizni priliv od ovog klijenta")).toHaveCount(0);
  await expect(page.getByText("Mejlovi banke za ovog klijenta")).toBeVisible();

  await page.getByRole("button", { name: "Sačuvaj izmene" }).click();
  await expect(page.getByRole("button", { name: "Sačuvaj izmene" })).toHaveCount(0);

  const posle = e2eDb("find-client-by-name", { clientName: "Acme Inc. (E2E)" }) as { fxMode: string | null };
  expect(posle.fxMode).toBe(pre.fxMode);
});
