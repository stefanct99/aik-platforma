// Zvono, meni korisnika i pretraga (gornja traka i levi meni) - zadatak. Zvonce.tsx (zvono) je
// POSTOJEĆA komponenta, već detaljno pokrivena u e2e/zvonce.spec.ts (otvaranje/zatvaranje/"Označi sve
// kao pročitano"/prazno stanje) - ovde se zvono samo otvara/zatvara (bez ponavljanja te dubinske
// provere) da bi sva tri prekrivanja imala snimak na istom mestu (zadatak, tačka 5).
//
// Desktop i telefon su DVA potpuna bloka u DOM-u za SVA tri prekrivanja (isti princip kao Zvonce.tsx) -
// CSS (media upit na 1280px) sakriva pogrešan blok, zato getByRole bez .first() radi na oba uzorka
// (skriveni blok je isključen iz pristupačnog stabla).
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { E2E_CREDS_FILE } from "./test-env";

test.describe.configure({ mode: "serial" });

const SIRINE = [
  { naziv: "desktop", width: 1440, height: 1040 },
  { naziv: "telefon", width: 365, height: 2200 },
] as const;
const TEME = ["light", "dark"] as const;
const FASCIKLA_SNIMAKA = join(process.cwd(), ".scratch-prekrivanja");
mkdirSync(FASCIKLA_SNIMAKA, { recursive: true });

type Sirina = (typeof SIRINE)[number];

async function zaSvakuKombinaciju(
  page: Page,
  naziv: string,
  otvori: (page: Page, sirina: Sirina) => Promise<void>,
  zatvoriTasterom: () => Promise<void> = async () => page.keyboard.press("Escape"),
) {
  const pocetnaVelicina = page.viewportSize();
  for (const tema of TEME) {
    for (const sirina of SIRINE) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize(sirina);
      await otvori(page, sirina);
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(FASCIKLA_SNIMAKA, `${naziv}-${tema}-${sirina.naziv}.png`) });
      await zatvoriTasterom();
      await page.waitForTimeout(50);
    }
  }
  if (pocetnaVelicina) await page.setViewportSize(pocetnaVelicina);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/pocetna");
});

test.describe("Zvono (postojeća komponenta, samo otvaranje/zatvaranje i snimak)", () => {
  test.beforeAll(() => {
    e2eDb("delete-notifications");
  });
  test.afterAll(() => {
    e2eDb("delete-notifications");
  });

  test("otvara se klikom, zatvara se na Escape, klik van panela i X (telefon)", async ({ page }) => {
    const zvonceDugme = page.getByRole("button", { name: "Obaveštenja" });

    await zvonceDugme.click();
    const dialog = page.getByRole("dialog", { name: "Obaveštenja" });
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(zvonceDugme).toBeFocused();

    await zvonceDugme.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(1430, 1020);
    await expect(dialog).toBeHidden();

    await page.setViewportSize({ width: 375, height: 900 });
    await zvonceDugme.click();
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "Zatvori" }).click();
    await expect(dialog).toBeHidden();
  });

  test("snimci (zvono)", async ({ page }) => {
    await zaSvakuKombinaciju(page, "zvono", async (page) => {
      await page.getByRole("button", { name: "Obaveštenja" }).click();
      await expect(page.getByRole("dialog", { name: "Obaveštenja" })).toBeVisible();
    });
  });
});

test.describe("Meni korisnika", () => {
  async function otvoriMeni(page: Page) {
    const okidac = page.getByRole("button", { name: "Meni korisnika" });
    await okidac.click();
    await expect(page.getByRole("dialog", { name: "Meni korisnika" })).toBeVisible();
    return okidac;
  }

  test("otvara se klikom (desktop: blok korisnika, telefon: avatar), zatvara Escape/klik van/X", async ({
    page,
  }) => {
    const okidac = await otvoriMeni(page);
    const dialog = page.getByRole("dialog", { name: "Meni korisnika" });

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(okidac).toBeFocused();

    await okidac.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(1430, 1020);
    await expect(dialog).toBeHidden();

    await page.setViewportSize({ width: 375, height: 900 });
    await okidac.click();
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "Zatvori" }).click();
    await expect(dialog).toBeHidden();
  });

  test("stavke vode na prave stranice (Moj nalog, Podaci o firmi, Pretplata i plan, Pomoć i vodič)", async ({
    page,
  }) => {
    const provere: [string, string | RegExp][] = [
      ["Moj nalog", /\/podesavanja\/bezbednost-i-nalog/],
      ["Podaci o firmi", /\/podesavanja\/profil-i-firma/],
      ["Pretplata i plan", /\/podesavanja\/pretplata/],
      ["Pomoć i vodič", /\/pomoc/],
    ];
    for (const [naziv, ruta] of provere) {
      await page.goto("/pocetna");
      await page.getByRole("button", { name: "Meni korisnika" }).click();
      await page.getByRole("link", { name: naziv }).click();
      await expect(page).toHaveURL(ruta);
    }
  });

  test("ne prikazuje pravo ime iz baze - test korisnik je fiksni probni nalog (E2E Probna Firma)", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Meni korisnika" }).click();
    await expect(page.getByRole("dialog", { name: "Meni korisnika" }).getByText("Probni Petrović")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Meni korisnika" }).getByText("E2E Probna Firma")).toBeVisible();
  });

  test("snimci (meni korisnika)", async ({ page }) => {
    await zaSvakuKombinaciju(page, "meni", async (page) => {
      await page.getByRole("button", { name: "Meni korisnika" }).click();
      await expect(page.getByRole("dialog", { name: "Meni korisnika" })).toBeVisible();
    });
  });
});

test.describe("Pretraga", () => {
  let klijentId: string;
  let fakturaId: string;
  let fakturaBroj: string;
  let prihodId: string;

  test.beforeAll(() => {
    ({ id: klijentId } = e2eDb("create-client", { name: "Pretraga Acme Inc." }));
    ({ id: fakturaId, broj: fakturaBroj } = e2eDb("create-invoice-poslata", {
      klijent: "Pretraga Acme Inc.",
      valuta: "EUR",
      issueDateIso: "2026-11-15",
      dueDays: 15,
      cenaPara: 120_000,
    }));
    ({ id: prihodId } = e2eDb("create-manual-income", {
      klijent: "Pretraga Acme Inc.",
      datum: "2026-11-20",
      valuta: "EUR",
      iznos: 89_000,
      kind: "devizni",
    }));
  });
  test.afterAll(() => {
    e2eDb("delete-income", { id: prihodId });
    e2eDb("delete-invoice", { id: fakturaId });
    e2eDb("delete-client", { id: klijentId });
  });

  async function otvoriPretraguDesktop(page: Page) {
    const okidac = page.getByRole("button", { name: "Pretraži fakture, klijente, uplate" });
    await okidac.click();
    return page.getByRole("combobox", { name: "Pretraži fakture, klijente, uplate" });
  }

  test("otvara se klikom, zatvara se na Escape i klik van polja (desktop)", async ({ page }) => {
    const polje = await otvoriPretraguDesktop(page);
    await expect(polje).toBeVisible();
    await polje.fill("Acme");
    await expect(page.getByRole("option").first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(polje).toBeHidden();

    await (await otvoriPretraguDesktop(page)).fill("Acme");
    await page.mouse.click(1430, 1020);
    await expect(polje).toBeHidden();
  });

  test("otvara se i zatvara (X/Otkaži) na telefonu preko cele strane", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.getByRole("button", { name: "Pretraga" }).click();
    await expect(page.getByRole("dialog", { name: "Pretraga" })).toBeVisible();
    await page.getByRole("button", { name: "Otkaži" }).click();
    await expect(page.getByRole("dialog", { name: "Pretraga" })).toBeHidden();
  });

  test("rezultati: klijent po nazivu, faktura po iznosu u oba zapisa, uplata po klijentu", async ({ page }) => {
    const polje = await otvoriPretraguDesktop(page);

    await polje.fill("Pretraga Acme");
    const listaRezultata = page.getByRole("listbox", { name: "Rezultati pretrage" });
    await expect(listaRezultata.getByText("Klijenti")).toBeVisible();
    await expect(listaRezultata.getByText("Fakture")).toBeVisible();
    await expect(listaRezultata.getByText("Uplate")).toBeVisible();
    await expect(page.getByRole("option", { name: "Pretraga Acme Inc.", exact: true })).toBeVisible();

    await polje.fill("1200");
    await expect(page.getByRole("option", { name: new RegExp(`Faktura ${fakturaBroj}`) })).toBeVisible();

    await polje.fill("1.200,00");
    await expect(page.getByRole("option", { name: new RegExp(`Faktura ${fakturaBroj}`) })).toBeVisible();

    await polje.fill("890,00");
    await expect(page.getByRole("option", { name: /Uplata od Pretraga Acme Inc\./ })).toBeVisible();
  });

  test("tastatura: strelice biraju, Enter otvara pravu stavku (fakturu)", async ({ page }) => {
    const polje = await otvoriPretraguDesktop(page);
    await polje.fill(fakturaBroj);
    await expect(page.getByRole("option", { name: new RegExp(`Faktura ${fakturaBroj}`) })).toBeVisible();

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/fakture/${fakturaId}`));
  });

  test("klik na rezultat vodi na pravu stavku (fakturu)", async ({ page }) => {
    const polje = await otvoriPretraguDesktop(page);
    await polje.fill(fakturaBroj);
    await page.getByRole("option", { name: new RegExp(`Faktura ${fakturaBroj}`) }).click();
    await expect(page).toHaveURL(new RegExp(`/fakture/${fakturaId}`));
  });

  test("prazno stanje (nema rezultata) - isti red 'Pitaj AI knjigovođu', vodi na /ai", async ({ page }) => {
    const polje = await otvoriPretraguDesktop(page);
    await polje.fill("Nepostojeci Upit Xyz");
    await expect(page.getByText("Nema rezultata za „Nepostojeci Upit Xyz“")).toBeVisible();

    await page.getByRole("option", { name: /Pitaj AI knjigovođu/ }).click();
    await expect(page).toHaveURL(/\/ai$/);
  });

  test("snimci (pretraga - rezultati i prazno stanje)", async ({ page }) => {
    async function otvoriIPopuni(page: Page, sirina: Sirina, upit: string) {
      if (sirina.naziv === "desktop") {
        const polje = await otvoriPretraguDesktop(page);
        await polje.fill(upit);
      } else {
        await page.getByRole("button", { name: "Pretraga" }).click();
        await page.getByRole("combobox", { name: "Pretraži fakture, klijente, uplate" }).fill(upit);
      }
    }

    await zaSvakuKombinaciju(page, "pretraga-rezultati", async (page, sirina) => {
      await otvoriIPopuni(page, sirina, "Pretraga Acme");
      await expect(page.getByRole("listbox", { name: "Rezultati pretrage" }).getByText("Klijenti")).toBeVisible();
    });

    await zaSvakuKombinaciju(page, "pretraga-prazno", async (page, sirina) => {
      await otvoriIPopuni(page, sirina, "Nepostojeci Upit Xyz");
      await expect(page.getByText(/Nema rezultata za/)).toBeVisible();
    });
  });
});

// Ispravka (zadatak, dodatna poruka): nova ikonica pretrage na telefonu se doticala sa natpisom
// "tvoj AI knjigovođa" - Wordmark.module.css sada spušta natpis na 1rem na telefonu (frejm PhPo1).
// Provera: najmanje 12px razmaka logo/prva ikonica, bez horizontalnog skrola i bez preloma u dva reda,
// na 320/365/375px, obe teme, na 4 reprezentativne stranice.
test.describe("Gornja traka na telefonu - razmak logo/pretraga, bez skrola", () => {
  const SIRINE_TRAKE = [320, 365, 375] as const;
  const STRANICE = ["/pocetna", "/kalendar", "/mejlovi-banke", "/fakture"] as const;

  for (const tema of TEME) {
    for (const sirina of SIRINE_TRAKE) {
      test(`${tema}/${sirina}px: razmak logo/ikonica, jedan red, bez skrola (4 stranice)`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: tema });
        await page.setViewportSize({ width: sirina, height: 900 });

        for (const putanja of STRANICE) {
          await page.goto(putanja);

          const logo = page.getByTestId("topbar-logo");
          const prvaIkonica = page.getByRole("button", { name: "Pretraga" });
          const [logoBox, ikonicaBox] = await Promise.all([logo.boundingBox(), prvaIkonica.boundingBox()]);
          if (!logoBox || !ikonicaBox) throw new Error(`${putanja}: logo ili prva ikonica nije pronađena.`);

          expect(ikonicaBox.x - (logoBox.x + logoBox.width), `${putanja}: razmak logo/ikonica`).toBeGreaterThanOrEqual(
            12,
          );
          // Jedan red (zadatak tačka 3): logo i ikonice dele isti vertikalni centar, ne lome se u drugi red.
          const logoCentar = logoBox.y + logoBox.height / 2;
          const ikonicaCentar = ikonicaBox.y + ikonicaBox.height / 2;
          expect(Math.abs(logoCentar - ikonicaCentar), `${putanja}: traka u jednom redu`).toBeLessThanOrEqual(2);

          const { skrol, klijent } = await page.evaluate(() => ({
            skrol: document.documentElement.scrollWidth,
            klijent: document.documentElement.clientWidth,
          }));
          expect(skrol, `${putanja}: bez horizontalnog skrola`).toBeLessThanOrEqual(klijent + 1);
        }
      });
    }
  }

  test("snimci (gornja traka na telefonu, 320/365/375px)", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    for (const sirina of SIRINE_TRAKE) {
      await page.setViewportSize({ width: sirina, height: 900 });
      await page.goto("/pocetna");
      await page.screenshot({ path: join(FASCIKLA_SNIMAKA, `traka-telefon-${sirina}.png`) });
    }
  });
});

// Odjava gasi sesiju NA SERVERU (ne samo kolačić) - SAMOSTALAN tok sa praznim storageState (isti princip
// kao e2e/auth.spec.ts), da ne obori deljenu sesiju iz .playwright/storageState.json koju koriste svi
// ostali testovi/spec fajlovi u istom pokretanju.
test.describe("Odjava (iz menija korisnika)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Odjavi se u meniju korisnika radi (bez potvrde)", async ({ page }) => {
    const { email, password } = JSON.parse(readFileSync(E2E_CREDS_FILE, "utf-8"));
    await page.goto("/prijava");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Lozinka").fill(password);
    await page.getByRole("button", { name: "Prijavi se" }).click();
    await page.waitForURL("**/pocetna");

    await page.getByRole("button", { name: "Meni korisnika" }).click();
    await page.getByRole("button", { name: "Odjavi se" }).click();
    await page.waitForURL("**/prijava");

    await page.goto("/pocetna");
    await page.waitForURL("**/prijava");
  });
});
