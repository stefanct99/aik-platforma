// Pregled dokumenata mejlova banke (Korak "Mejlovi banke 3") - /mejlovi-banke/[id]/dokument/[vrsta].
// Ruta NIJE povezana nijednim dugmetom/linkom u aplikaciji (zadatak) - testovi joj pristupaju ISKLJUČIVO
// direktnim URL-om (page.goto / page.request.get), isto kao što bi stvaran korisnik morao.
// PDF tekst se čita nazad bibliotekom pdfjs-dist, isti princip/biblioteka kao e2e/izvoz-prihoda.spec.ts
// (komentar tamo objašnjava zašto - puppeteer-core samo PRAVI PDF, ne čita ga nazad).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

async function ucitajPdf(data: Buffer) {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
}

async function tekstPrveStrane(data: Buffer): Promise<string> {
  const dokument = await ucitajPdf(data);
  const strana = await dokument.getPage(1);
  const sadrzaj = await strana.getTextContent();
  return sadrzaj.items.map((stavka) => ("str" in stavka ? stavka.str : "")).join(" ");
}

let fakturaId: string;
let fakturaBroj: string;
let mejlId: string; // priliv, povezan sa fakturaId, BEZ fx polja (fxProdatoAmount null)
let mejlProdajaId: string; // priliv, sopstveno fxProdatoAmount (bez povezane fakture)
let tudjaFirma: { userId: string; businessId: string };
let tudjMejlId: string;

test.beforeAll(() => {
  e2eDb("mejlovi-cisti");
  const faktura = e2eDb("create-draft-invoice") as { id: string; broj: string };
  fakturaId = faktura.id;
  fakturaBroj = faktura.broj;

  mejlId = (
    e2eDb("create-bank-email", {
      subject: "Priliv 1.200,00 EUR, potrebna dokumentacija",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      clientName: "Acme",
      invoiceNumber: fakturaBroj,
      status: "ceka_odobrenje",
    }) as { id: string }
  ).id;

  mejlProdajaId = (
    e2eDb("create-bank-email", {
      subject: "Priliv deviza sa prodajom",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      clientName: "Acme",
      status: "ceka_odobrenje",
      fxProdatoAmount: 60_000,
    }) as { id: string }
  ).id;

  tudjaFirma = e2eDb("create-other-business") as { userId: string; businessId: string };
  tudjMejlId = (
    e2eDb("create-bank-email", {
      businessId: tudjaFirma.businessId,
      subject: "Tuđ priliv",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 1_000,
      currency: "EUR",
      status: "ceka_odobrenje",
    }) as { id: string }
  ).id;
});

test.afterAll(() => {
  e2eDb("mejlovi-cisti");
  e2eDb("delete-invoice", { id: fakturaId });
  e2eDb("delete-other-business", { userId: tudjaFirma.userId });
});

test.describe("Raspored priliva", () => {
  // Korak 8g: naslov "OBAVEŠTENJE O PRILIVU" (preimenovano), šifra osnova dolazi iz podešavanja firme
  // (podrazumevano "302", vidi mejlovi-cisti) umesto da bude UVEK "Nije uneto" - zato sad SAMO JEDAN
  // "Nije uneto" (osnov priliva - i dalje nema izvora u projektu). Partija knjiženja se ne prikazuje
  // (devizni priliv), ova ruta nema pristup ekranskom unosu partije ni za dinarski (vidi route.ts).
  test("HTML prikazuje stvarne podatke; osnov priliva je 'Nije uneto', šifra osnova firme JE poznata", async ({
    page,
  }) => {
    await page.goto(`/mejlovi-banke/${mejlId}/dokument/raspored-priliva`);
    await expect(page.getByText("OBAVEŠTENJE O PRILIVU")).toBeVisible();
    await expect(page.getByText("1.200,00 EUR")).toBeVisible();
    await expect(page.getByText("Acme Inc. (E2E)")).toBeVisible();
    await expect(page.getByText(fakturaBroj)).toBeVisible();
    await expect(page.getByText("PROBNI PETROVIC E2E PROBNA FIRMA")).toBeVisible();
    // { exact: true } - fakturaBroj je "VIZ-<timestamp>" i PO SLUČAJNOSTI ume da sadrži "302" kao
    // podniz (npr. "...93026230" sadrži "302"), što bez exact pravi strict-mode grešku (2 poklapanja).
    await expect(page.getByText("302", { exact: true })).toBeVisible();
    await expect(page.getByText("Partija knjiženja")).toHaveCount(0);
    await expect(page.getByText("Nije uneto")).toHaveCount(1);
  });

  test("PDF sadrži stvaran, izvučen tekst (iznos i naziv firme)", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${mejlId}/dokument/raspored-priliva?format=pdf`);
    expect(odgovor.status()).toBe(200);
    expect(odgovor.headers()["content-type"]).toContain("application/pdf");
    const tekst = await tekstPrveStrane(await odgovor.body());
    expect(tekst).toContain("1.200,00");
    expect(tekst).toContain("E2E PROBNA FIRMA");
  });
});

test.describe("Nalog za prodaju deviza", () => {
  test("HTML - iznos prodaje iz sopstvenog polja mejla (fxProdatoAmount)", async ({ page }) => {
    await page.goto(`/mejlovi-banke/${mejlProdajaId}/dokument/prodaja-deviza`);
    await expect(page.getByText("NALOG ZA PRODAJU DEVIZA")).toBeVisible();
    await expect(page.getByText("Iznos za prodaju (50 %)")).toBeVisible();
    await expect(page.getByText("600,00").first()).toBeVisible();
    await expect(page.getByText("Po kursu banke")).toBeVisible();
    await expect(page.getByText("160-••••-90")).toBeVisible();
  });

  test("HTML - upit-parametar fxProdatoAmount radi SAMO u E2E okruženju (mejl bez sopstvenog fx polja)", async ({
    page,
  }) => {
    await page.goto(`/mejlovi-banke/${mejlId}/dokument/prodaja-deviza?fxProdatoAmount=30000`);
    await expect(page.getByText("Iznos za prodaju (25 %)")).toBeVisible();
    await expect(page.getByText("300,00")).toBeVisible();
    await expect(page.getByText("900,00")).toBeVisible();
  });

  test("HTML - bez fx polja i bez upita, prodaja/ostatak su 'Nije uneto'", async ({ page }) => {
    await page.goto(`/mejlovi-banke/${mejlId}/dokument/prodaja-deviza`);
    await expect(page.getByText("Iznos za prodaju", { exact: true })).toBeVisible();
    await expect(page.getByText("Nije uneto")).toHaveCount(2);
  });

  test("PDF sadrži stvaran, izvučen tekst", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${mejlProdajaId}/dokument/prodaja-deviza?format=pdf`);
    expect(odgovor.status()).toBe(200);
    expect(odgovor.headers()["content-type"]).toContain("application/pdf");
    const tekst = await tekstPrveStrane(await odgovor.body());
    expect(tekst).toContain("600,00");
    expect(tekst).toContain("E2E PROBNA FIRMA");
  });
});

test.describe("Faktura (opcija, SAMO redirect na postojeću rutu)", () => {
  test("redirect na /fakture/[id]/dokument kad postoji povezana faktura", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${mejlId}/dokument/faktura`, { maxRedirects: 0 });
    expect(odgovor.status()).toBeGreaterThanOrEqual(300);
    expect(odgovor.status()).toBeLessThan(400);
    expect(odgovor.headers()["location"]).toContain(`/fakture/${fakturaId}/dokument`);
  });

  test("redirect na api/fakture/[id]/pdf sa ?format=pdf", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${mejlId}/dokument/faktura?format=pdf`, {
      maxRedirects: 0,
    });
    expect(odgovor.status()).toBeGreaterThanOrEqual(300);
    expect(odgovor.status()).toBeLessThan(400);
    expect(odgovor.headers()["location"]).toContain(`/api/fakture/${fakturaId}/pdf`);
  });

  test("404 kad mejl nema povezanu fakturu", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${mejlProdajaId}/dokument/faktura`);
    expect(odgovor.status()).toBe(404);
  });
});

test.describe("Izolacija po firmi i nepostojeći podaci", () => {
  test("tuđ mejl banke (druga firma) vraća 404", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${tudjMejlId}/dokument/raspored-priliva`);
    expect(odgovor.status()).toBe(404);
  });

  test("nepostojeći id vraća 404", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/ne-postoji-123/dokument/raspored-priliva`);
    expect(odgovor.status()).toBe(404);
  });

  test("nepoznata vrsta dokumenta vraća 404", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/${mejlId}/dokument/nepoznato`);
    expect(odgovor.status()).toBe(404);
  });
});

test.describe("Neprijavljen korisnik", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("preusmerava na /prijava", async ({ page }) => {
    await page.goto(`/mejlovi-banke/${mejlId}/dokument/raspored-priliva`);
    await page.waitForURL("**/prijava");
  });
});
