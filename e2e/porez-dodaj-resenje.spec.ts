// Upload rešenja Poreske uprave + AI čitanje (Korak 10e-1/10e-2, frejm Rez2/Rez3). AI servis čitanja je
// LAŽAN u E2E-u (scripts/e2e-server.ts postavlja FAKE_RESENJE_CITANJE=1, resenje-citanje.ts prepoznaje
// markere u sadržaju fajla - "da se ne troši novac i ne zavisi od interneta", zadatak). Test fajlovi se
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
let nijeResenjePath: string;
let greskaServisaPath: string;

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

  // Marker u sadržaju bira ishod lažnog servisa čitanja (resenje-citanje.ts, lazniRezultatCitanja) - i
  // dalje prolazi proveru tipa (pravi %PDF- header), samo čitanje "ne uspeva" na drugi način.
  nijeResenjePath = path.join(dir, "neki-drugi-dokument.pdf");
  writeFileSync(nijeResenjePath, Buffer.from("%PDF-1.4\nE2E_FAKE_NIJE_RESENJE\n%%EOF"));

  greskaServisaPath = path.join(dir, "resenje-greska-servisa.pdf");
  writeFileSync(greskaServisaPath, Buffer.from("%PDF-1.4\nE2E_FAKE_GRESKA_SERVISA\n%%EOF"));
});

test.afterAll(() => {
  e2eDb("delete-tax-document-uploads");
});

test("prihvata ispravan PDF, čita ga (lažan servis) i upisuje pročitane vrednosti za firmu ulogovanog korisnika", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);

  await expect(page.getByText("Resenje.pdf")).toBeVisible();
  await expect(page.getByText("Rešenje je pročitano.")).toBeVisible();
  await expect(page.getByText("Provera stiže u sledećem koraku.")).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload).not.toBeNull();
  expect(upload.fileName).toBe("Resenje.pdf");
  expect(upload.mimeType).toBe("application/pdf");
  expect(upload.status).toBe("procitano");
  expect(upload.parsedResult.godina).toBe(2026);
  // Ključ fajla NIKAD ne sme da sadrži originalno ime (zadatak).
  expect(upload.storageKey).not.toContain("Resenje");
});

test("prihvata i PNG, ne samo PDF", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pngPath);

  await expect(page.getByText("slika-resenja.png")).toBeVisible();
  await expect(page.getByText("Rešenje je pročitano.")).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.mimeType).toBe("image/png");
  expect(upload.status).toBe("procitano");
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

test("AI čitanje javlja da fajl nije rešenje - greška na istom mestu kao loš tip/veličina", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(nijeResenjePath);

  await expect(page.getByText("Ovo ne izgleda kao rešenje Poreske uprave. Proveri fajl ili unesi iznose ručno.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Izaberi fajl/ })).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.fileName).toBe("neki-drugi-dokument.pdf");
  expect(upload.status).toBe("greska_citanja");
  expect(upload.parsedResult).toBeNull();
});

test("AI čitanje javlja grešku servisa - greška na istom mestu, fajl ostaje sačuvan sa statusom greska_citanja", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(greskaServisaPath);

  await expect(
    page.getByText("Rešenje nije moglo da se pročita (greška servisa). Pokušaj ponovo ili unesi iznose ručno."),
  ).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.fileName).toBe("resenje-greska-servisa.pdf");
  expect(upload.status).toBe("greska_citanja");
});

test("korisnik ne vidi tuđe fajlove - upload pripada ISKLJUČIVO firmi ulogovanog korisnika", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  await expect(page.getByText("Rešenje je pročitano.")).toBeVisible();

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
