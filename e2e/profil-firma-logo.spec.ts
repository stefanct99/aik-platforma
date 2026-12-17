// "Popravka: ne radi otpremanje slike" - Logo dropzona (Podešavanja → Profil i firma / onboarding Step2,
// ISTA markup/logika, dve kopije) je ranije bila čisto dekorativna (bez <input type="file">, bez onClick/
// onDrop - vidi izveštaj). Ovi testovi biraju STVARAN fajl preko birača (setInputFiles), isti princip kao
// e2e/porez-dodaj-resenje.spec.ts, i proveravaju da je slika STVARNO sačuvana (aik_test, ne UI sam). Fajlovi
// su generisani u privremenom folderu (ne u repozitorijumu), bez pravih ličnih podataka.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

let pngPath: string;
let svgPath: string;
let tekstPath: string;

test.beforeAll(() => {
  const dir = mkdtempSync(path.join(tmpdir(), "aik-e2e-logo-"));

  const canvas = createCanvas(40, 40);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#336699";
  ctx.fillRect(4, 4, 32, 32);
  pngPath = path.join(dir, "logo-probni.png");
  writeFileSync(pngPath, canvas.toBuffer("image/png"));

  svgPath = path.join(dir, "logo-probni.svg");
  writeFileSync(
    svgPath,
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#336699"/></svg>',
  );

  tekstPath = path.join(dir, "nije-slika.txt");
  writeFileSync(tekstPath, "ovo nije slika");
});

function ociscenLogo() {
  e2eDb("obrisi-logo-firme");
}

test.afterAll(() => {
  ociscenLogo();
});

test.describe("Profil i firma", () => {
  test("klik na 'izaberi fajl' + biranje PNG-a čuva logo i prikazuje pregled", async ({ page }) => {
    ociscenLogo();
    await page.goto("/podesavanja/profil-i-firma");

    await expect(page.getByText("Prevuci logo ovde ili")).toBeVisible();
    await expect(page.getByAltText("Logo firme")).toHaveCount(0);

    await page.locator('input[type="file"]').setInputFiles(pngPath);

    await expect(page.getByAltText("Logo firme")).toBeVisible();
    await expect(page.getByRole("button", { name: "Ukloni" })).toBeVisible();

    const posle = e2eDb("get-logo-firme") as { postoji: boolean; mimeType: string | null };
    expect(posle.postoji).toBe(true);
    expect(posle.mimeType).toBe("image/png");
  });

  test("prihvata i SVG (ne samo PNG)", async ({ page }) => {
    ociscenLogo();
    await page.goto("/podesavanja/profil-i-firma");

    await page.locator('input[type="file"]').setInputFiles(svgPath);
    await expect(page.getByAltText("Logo firme")).toBeVisible();

    const posle = e2eDb("get-logo-firme") as { postoji: boolean; mimeType: string | null };
    expect(posle.postoji).toBe(true);
    expect(posle.mimeType).toBe("image/svg+xml");
  });

  test("odbija fajl koji nije slika, poruka greške u postojećem stilu (role=alert)", async ({ page }) => {
    ociscenLogo();
    await page.goto("/podesavanja/profil-i-firma");

    await page.locator('input[type="file"]').setInputFiles(tekstPath);
    await expect(page.getByText("Fajl mora biti PNG ili SVG.")).toBeVisible();
    await expect(page.getByAltText("Logo firme")).toHaveCount(0);

    const posle = e2eDb("get-logo-firme") as { postoji: boolean };
    expect(posle.postoji).toBe(false);
  });

  test("'Ukloni' briše logo, dropzona se vraća", async ({ page }) => {
    ociscenLogo();
    await page.goto("/podesavanja/profil-i-firma");

    await page.locator('input[type="file"]').setInputFiles(pngPath);
    await expect(page.getByAltText("Logo firme")).toBeVisible();

    await page.getByRole("button", { name: "Ukloni" }).click();
    await expect(page.getByText("Prevuci logo ovde ili")).toBeVisible();

    const posle = e2eDb("get-logo-firme") as { postoji: boolean };
    expect(posle.postoji).toBe(false);
  });
});

test.describe("Onboarding Step2 (ista dropzona, druga kopija)", () => {
  test.afterEach(() => {
    e2eDb("zavrsi-onboarding");
  });

  test("klik na 'izaberi fajl' + biranje PNG-a čuva logo i prikazuje pregled", async ({ page }) => {
    ociscenLogo();
    e2eDb("postavi-onboarding-korak2");
    await page.goto("/onboarding");

    await expect(page.getByText("Prevuci logo ovde ili")).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(pngPath);

    await expect(page.getByAltText("Logo firme")).toBeVisible();

    const posle = e2eDb("get-logo-firme") as { postoji: boolean; mimeType: string | null };
    expect(posle.postoji).toBe(true);
    expect(posle.mimeType).toBe("image/png");
  });
});
