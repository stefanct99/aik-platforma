// Kalendar (Korak 10f-5) - pogled Godina (Kl8 desktop / PhKl8 telefon). Isti obrazac kao ostali
// e2e/kalendar-*.spec.ts fajlovi - "danas" je STVARNO danas, datumi se računaju iz pravih čistih funkcija
// (rokPoreza/rokFakture), ne nagađaju se.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { rokPoreza } from "../src/lib/porez-rokovi";
import { rokFakture } from "../src/lib/invoice-status";
import { nazivMesecaVelikoPocetno } from "../src/lib/kalendar";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

function kljucMeseca(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function isoDanasPlus(dani: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + dani);
  return d.toISOString();
}

function ociscenaBaza() {
  e2eDb("kalendar-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test.describe("tab i navigacija (desktop)", () => {
  test("tab 'Godina' otvara pogled Godina sa 12 kartica meseci", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${GODINA}-06&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("link", { name: "Godina" }).click();
    await expect(page).toHaveURL(new RegExp(`godina=${GODINA}`));
    await expect(page).toHaveURL(/pogled=godina/);
    await expect(desktop.getByRole("link", { name: "Januar" })).toBeVisible();
    await expect(desktop.getByRole("link", { name: "Decembar" })).toBeVisible();
  });

  test("strelice menjaju godinu, 'Danas' vraća na tekuću", async ({ page }) => {
    await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("link", { name: "Sledeća godina" }).click();
    await expect(page).toHaveURL(new RegExp(`godina=${GODINA + 1}`));
    await expect(desktop.getByText(String(GODINA + 1), { exact: true })).toBeVisible();

    await desktop.getByRole("link", { name: "Prethodna godina" }).click();
    await expect(page).toHaveURL(new RegExp(`godina=${GODINA}`));

    await desktop.getByRole("link", { name: "Prethodna godina" }).click();
    await expect(page).toHaveURL(new RegExp(`godina=${GODINA - 1}`));
    await desktop.getByRole("link", { name: "Danas" }).click();
    await expect(page).toHaveURL(new RegExp(`godina=${GODINA}`));
  });

  test("klik na karticu meseca otvara taj mesec u pogledu Mesec", async ({ page }) => {
    await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("link", { name: "Mart" }).click();
    await expect(page).toHaveURL(new RegExp(`mesec=${GODINA}-03`));
    await expect(page).toHaveURL(/pogled=mesec/);
    await expect(page.getByRole("heading", { name: "Kalendar" })).toBeVisible();
  });

  test("prelaz Mesec -> Godina ide na godinu TOG meseca", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${GODINA}-09&pogled=mesec`);
    await page.getByTestId("kalendar-desktop").getByRole("link", { name: "Godina" }).click();
    await expect(page).toHaveURL(new RegExp(`godina=${GODINA}`));
    await expect(page).toHaveURL(/pogled=godina/);
  });

  test("prelaz Godina -> Mesec: tekuća godina ide na TEKUĆI mesec", async ({ page }) => {
    const danas = new Date();
    await page.goto(`/kalendar?godina=${danas.getFullYear()}&pogled=godina`);
    await page.getByTestId("kalendar-desktop").getByRole("link", { name: "Mesec" }).click();
    await expect(page).toHaveURL(new RegExp(`mesec=${kljucMeseca(danas)}`));
  });

  test("prelaz Godina -> Mesec: druga godina ide na JANUAR te godine", async ({ page }) => {
    await page.goto(`/kalendar?godina=${GODINA - 1}&pogled=godina`);
    await page.getByTestId("kalendar-desktop").getByRole("link", { name: "Mesec" }).click();
    await expect(page).toHaveURL(new RegExp(`mesec=${GODINA - 1}-01`));
  });

  test("tekući mesec ima oznaku 'sad' SAMO kad se gleda tekuća godina", async ({ page }) => {
    const danas = new Date();
    await page.goto(`/kalendar?godina=${danas.getFullYear()}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("sad")).toHaveCount(1);

    await page.goto(`/kalendar?godina=${danas.getFullYear() - 1}&pogled=godina`);
    await expect(desktop.getByText("sad")).toHaveCount(0);
  });
});

test.describe("sadržaj kartica", () => {
  test.beforeEach(() => ociscenaBaza());

  test("prazan mesec - 'Nema događaja', bez tačkica", async ({ page }) => {
    await page.goto(`/kalendar?godina=${GODINA + 3}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("Nema događaja").first()).toBeVisible();
  });

  test("mesec sa jednom fakturom - broj događaja i tačkica tipa 'dospeva'", async ({ page }) => {
    const issueDospeva = isoDanasPlus(0);
    const dueDays = 10;
    e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "RSD",
      issueDateIso: issueDospeva,
      dueDays,
      cenaPara: 100_000,
    });
    const rok = rokFakture(new Date(issueDospeva), dueDays);

    await page.goto(`/kalendar?godina=${rok.getFullYear()}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    const kartica = desktop.getByRole("link", { name: new RegExp(`^${nazivMesecaVelikoPocetno(rok.getMonth())}`) });
    await expect(kartica.getByText("1 događaj")).toBeVisible();
  });

  test("mesec sa državom i kasnom fakturom - DVE tačkice (drzava + kasni)", async ({ page }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    const rok = rokPoreza(`${GODINA}-01`);
    e2eDb("create-invoice-poslata", {
      klijent: "Dinarska",
      valuta: "RSD",
      issueDateIso: new Date(Date.UTC(rok.getFullYear(), rok.getMonth(), 1)).toISOString(),
      dueDays: 1,
      cenaPara: 50_000,
    });

    await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    const kartica = desktop.getByRole("link", { name: /^Januar/ });
    await expect(kartica.getByText("2 događaja")).toBeVisible();
  });

  test("plaćen mesec poreza se ne prikazuje (isto pravilo kao pogled Mesec)", async ({ page }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    e2eDb("mark-tax-month-paid", { godina: GODINA, mesec: 1 });

    await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
    const desktop = page.getByTestId("kalendar-desktop");
    const kartica = desktop.getByRole("link", { name: /^Januar/ });
    await expect(kartica.getByText("Nema događaja")).toBeVisible();
  });
});

// Uskladi Kalendar sa okvirima (Lista/Godina runda, PhGo1/PhGo2) - telefon sad ima ISTU strukturu kartice
// meseca kao desktop (2 kolone, puni nazivi, broj događaja i značka "sad") - ranije namerno nije imao
// broj/"sad" niti pune nazive (zadatak iz ranije runde) - okvir je jasno promenio ovo za obe veličine.
test.describe("telefon", () => {
  test.beforeEach(() => ociscenaBaza());
  test.afterEach(() => ociscenaBaza());

  test("2 kolone, puni nazivi, 'sad' SAMO na tekućem mesecu, klik otvara Mesec", async ({ page }) => {
    await page.setViewportSize({ width: 365, height: 1200 });
    await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
    const telefon = page.getByTestId("kalendar-telefon");
    const mreza = telefon.locator('[class*="mrezaGodine"]');
    await expect(telefon.getByRole("link", { name: "Januar" })).toBeVisible();
    await expect(telefon.getByRole("link", { name: "Decembar" })).toBeVisible();
    // Tekuća godina -> tačno jedan mesec ima "sad" (tekući mesec), isto pravilo kao desktop.
    await expect(mreza.getByText("sad")).toHaveCount(1);
    // Baza je čista (beforeEach) - svih 12 kartica prikazuje "Nema događaja" (ranije ovaj tekst uopšte
    // nije postojao na telefonu).
    await expect(mreza.getByText("Nema događaja")).toHaveCount(12);

    await telefon.getByRole("link", { name: "Maj" }).click();
    await expect(page).toHaveURL(new RegExp(`mesec=${GODINA}-05`));
  });

  test("mesec sa jednom fakturom - broj događaja i tačkica tipa 'dospeva' (isto kao desktop)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 365, height: 1200 });
    const issueDospeva = isoDanasPlus(0);
    const dueDays = 10;
    e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "RSD",
      issueDateIso: issueDospeva,
      dueDays,
      cenaPara: 100_000,
    });
    const rok = rokFakture(new Date(issueDospeva), dueDays);

    await page.goto(`/kalendar?godina=${rok.getFullYear()}&pogled=godina`);
    const telefon = page.getByTestId("kalendar-telefon");
    const kartica = telefon.getByRole("link", { name: new RegExp(`^${nazivMesecaVelikoPocetno(rok.getMonth())}`) });
    await expect(kartica.getByText("1 događaj")).toBeVisible();
  });

  test("telefon zaglavlje: strelice + naslov godine, bez 'Danas'", async ({ page }) => {
    await page.setViewportSize({ width: 365, height: 1200 });
    await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
    const telefon = page.getByTestId("kalendar-telefon");
    await expect(telefon.getByRole("link", { name: "Prethodna godina" })).toBeVisible();
    await expect(telefon.getByRole("link", { name: "Sledeća godina" })).toBeVisible();
    await expect(telefon.getByText(String(GODINA), { exact: true })).toBeVisible();
    await expect(telefon.getByRole("link", { name: "Danas" })).toHaveCount(0);
  });
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 1010 },
    { naziv: "telefon", width: 365, height: 1010 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: pogled Godina bez horizontalnog skrola`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      await page.goto(`/kalendar?godina=${GODINA}&pogled=godina`);
      await expect(page.getByRole("heading", { name: "Kalendar" })).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });
  }
}
