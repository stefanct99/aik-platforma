// Mejlovi banke - lista (Korak "Mejlovi banke 1", Mb1/Mb2, PhMb1/PhMb2): prazno stanje, 4 filter taba
// (Sve/Čeka tebe/Obrađeno/Problemi) i značka u meniju (zadatak tačke 2 i 4). Isti princip kao
// e2e/kalendar.spec.ts - "mejlovi-cisti" čisti SAMO BankEmail redove E2E firme (ne diraju ostale testove).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test("prazno stanje (Mb2/PhMb2) - bez ijednog mejla, onboarding kartica, bez tabele/filtera", async ({
  page,
}) => {
  ociscenaBaza();
  await page.goto("/mejlovi-banke");
  await expect(page.getByRole("heading", { name: "Mejlovi banke" })).toBeVisible();
  await expect(page.getByText("Još nije stigao nijedan mejl banke").first()).toBeVisible();
  await expect(page.getByText("Kopiraj svoju adresu").first()).toBeVisible();
  await expect(page.getByText("Nema mejlova za ovaj filter.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Sve/ })).toHaveCount(0);

  // Korak 9j (Mb31): korak 2 "Javi banci" nudi DVE kartice, svaka sa sopstvenim uputstvom.
  const desktop = page.getByTestId("mejlovi-desktop");
  await expect(desktop.getByText("Podesi u banci").first()).toBeVisible();
  await expect(desktop.getByText("Automatsko prosleđivanje").first()).toBeVisible();
  const uputstva = desktop.getByRole("link", { name: "Otvori uputstvo" });
  await expect(uputstva).toHaveCount(2);
  await expect(uputstva.nth(0)).toHaveAttribute("href", "/mejlovi-banke/uputstvo/podesi-u-banci");
  await expect(uputstva.nth(1)).toHaveAttribute("href", "/mejlovi-banke/uputstvo/prosledjivanje");

  // Značka u meniju mora biti skrivena na 0 (zadatak tačka 4).
  const sidebarStavka = page.locator("nav[aria-label='Glavni meni']").getByRole("link", { name: /Mejlovi banke/ });
  await expect(sidebarStavka).toBeVisible();
  await expect(sidebarStavka.locator("span")).toHaveCount(0);
});

test.describe("4 filter taba sa realnim podacima (6/1/3/2 princip - ovde manji skup)", () => {
  test.beforeAll(() => {
    ociscenaBaza();
    e2eDb("create-bank-email", {
      subject: "Priliv 1.200,00 EUR, potrebna dokumentacija",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      clientName: "Acme",
      status: "ceka_odobrenje",
    });
    e2eDb("create-bank-email", {
      subject: "Priliv 50.000,00 RSD, poslato automatski",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 5_000_000,
      currency: "RSD",
      clientName: "Acme",
      status: "poslato_automatski",
      sentAt: new Date().toISOString(),
    });
    e2eDb("create-bank-email", {
      subject: "Priliv 300,00 EUR, poslato banci ručno",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 30_000,
      currency: "EUR",
      clientName: "Acme",
      status: "poslato_banci",
      sentAt: new Date().toISOString(),
    });
    e2eDb("create-bank-email", {
      subject: "Nepoznat pošiljalac - potrebna provera",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: null,
      currency: null,
      status: "treba_pomoc",
    });
  });
  test.afterAll(() => ociscenaBaza());

  test("Sve (4), Čeka tebe (1), Obrađeno (2), Problemi (1) - brojevi i sadržaj po tabu", async ({ page }) => {
    await page.goto("/mejlovi-banke");
    const desktop = page.getByTestId("mejlovi-desktop");

    await expect(desktop.getByRole("link", { name: /^Sve\s*4$/ })).toBeVisible();
    await expect(desktop.getByRole("link", { name: /^Čeka tebe\s*1$/ })).toBeVisible();
    await expect(desktop.getByRole("link", { name: /^Obrađeno\s*2$/ })).toBeVisible();
    await expect(desktop.getByRole("link", { name: /^Problemi\s*1$/ })).toBeVisible();

    await expect(desktop.getByText("Priliv 1.200,00 EUR, potrebna dokumentacija")).toBeVisible();
    await expect(desktop.getByText("Priliv 50.000,00 RSD, poslato automatski")).toBeVisible();
    await expect(desktop.getByText("Priliv 300,00 EUR, poslato banci ručno")).toBeVisible();
    await expect(desktop.getByText("Nepoznat pošiljalac - potrebna provera")).toBeVisible();

    await desktop.getByRole("link", { name: /^Čeka tebe/ }).click();
    await expect(page).toHaveURL(/filter=ceka/);
    await expect(desktop.getByText("Priliv 1.200,00 EUR, potrebna dokumentacija")).toBeVisible();
    await expect(desktop.getByText("Priliv 50.000,00 RSD, poslato automatski")).toHaveCount(0);

    await desktop.getByRole("link", { name: /^Obrađeno/ }).click();
    await expect(page).toHaveURL(/filter=obradjeno/);
    await expect(desktop.getByText("Priliv 50.000,00 RSD, poslato automatski")).toBeVisible();
    await expect(desktop.getByText("Priliv 300,00 EUR, poslato banci ručno")).toBeVisible();
    await expect(desktop.getByText("Priliv 1.200,00 EUR, potrebna dokumentacija")).toHaveCount(0);

    await desktop.getByRole("link", { name: /^Problemi/ }).click();
    await expect(page).toHaveURL(/filter=problem/);
    await expect(desktop.getByText("Nepoznat pošiljalac - potrebna provera")).toBeVisible();
    await expect(desktop.getByText("Priliv 50.000,00 RSD, poslato automatski")).toHaveCount(0);

    await desktop.getByRole("link", { name: /^Sve/ }).click();
    await expect(page).toHaveURL("/mejlovi-banke");
  });

  test("značka u meniju pokazuje broj 'Čeka tebe' (1) - vidljiva na sidebar-u", async ({ page }) => {
    await page.goto("/mejlovi-banke");
    const sidebarStavka = page.locator("nav[aria-label='Glavni meni']").getByRole("link", { name: /Mejlovi banke/ });
    await expect(sidebarStavka).toContainText("1");
  });
});
