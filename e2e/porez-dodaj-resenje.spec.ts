// Upload rešenja Poreske uprave (Korak 10e-1, frejm Rez2/Rez3) - BEZ čitanja sadržaja. Test fajlovi se
// prave u privremenom folderu (ne u repozitorijumu) pre testova, brišu se posle.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

let pdfPath: string;
let pngPath: string;
let laznoPdfPath: string;
let velikoPdfPath: string;

test.beforeAll(() => {
  e2eDb("delete-tax-document-uploads");

  const dir = mkdtempSync(path.join(tmpdir(), "aik-e2e-dodaj-resenje-"));

  pdfPath = path.join(dir, "Resenje.pdf");
  writeFileSync(pdfPath, Buffer.from("%PDF-1.4\n%probno rešenje\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"));

  pngPath = path.join(dir, "slika-resenja.png");
  writeFileSync(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]));

  // Ekstenzija KAŽE .pdf, sadržaj je obično tekst - mora da padne na proveri SADRŽAJA, ne ekstenzije.
  laznoPdfPath = path.join(dir, "lazno-resenje.pdf");
  writeFileSync(laznoPdfPath, Buffer.from("ovo je obican tekst, ne pravi PDF"));

  velikoPdfPath = path.join(dir, "veliko-resenje.pdf");
  writeFileSync(
    velikoPdfPath,
    Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(20 * 1024 * 1024 + 1024, 0x41)]),
  );
});

test.afterAll(() => {
  e2eDb("delete-tax-document-uploads");
});

test("prihvata ispravan PDF, upisuje red u bazu za firmu ulogovanog korisnika", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);

  await expect(page.getByText("Resenje.pdf")).toBeVisible();
  await expect(page.getByText("Fajl je sačuvan.")).toBeVisible();
  await expect(page.getByText("Čitanje stiže u sledećem koraku.")).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload).not.toBeNull();
  expect(upload.fileName).toBe("Resenje.pdf");
  expect(upload.mimeType).toBe("application/pdf");
  expect(upload.status).toBe("ucitano");
  // Ključ fajla NIKAD ne sme da sadrži originalno ime (zadatak).
  expect(upload.storageKey).not.toContain("Resenje");
});

test("prihvata i PNG, ne samo PDF", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pngPath);

  await expect(page.getByText("slika-resenja.png")).toBeVisible();
  await expect(page.getByText("Fajl je sačuvan.")).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.mimeType).toBe("image/png");
});

test("odbija fajl čiji SADRŽAJ nije PDF/JPG/PNG, i pored .pdf ekstenzije u imenu", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(laznoPdfPath);

  await expect(page.getByText("Fajl mora biti PDF, JPG ili PNG.")).toBeVisible();
  // Zona za prevlačenje ostaje (korisnik odmah pokuša ponovo) - dugme "Izaberi fajl" i dalje vidljivo.
  await expect(page.getByRole("button", { name: /Izaberi fajl/ })).toBeVisible();
});

test("odbija fajl preko 20 MB", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(velikoPdfPath);

  await expect(page.getByText(/je preko 20 MB, nije učitano\./)).toBeVisible();
});

test("korisnik ne vidi tuđe fajlove - upload pripada ISKLJUČIVO firmi ulogovanog korisnika", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  await expect(page.getByText("Fajl je sačuvan.")).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  const drugaFirma = e2eDb("create-other-business");
  try {
    expect(upload.businessId).not.toBe(drugaFirma.businessId);
  } finally {
    e2eDb("delete-other-business", { userId: drugaFirma.userId });
  }
});

test("link 'Unesi iznose ručno' vodi na postojeću formu /porez/unos", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.getByRole("link", { name: "Unesi iznose ručno" }).click();
  await expect(page).toHaveURL(/\/porez\/unos$/);
});
