// Mejlovi banke - vizuelne regresije (Korak "Mejlovi banke 1"): tamna tema (reaktivni status-pilula
// tokeni NASUPROT namerno NE-reaktivnoj aktivnoj filter-pilula boji, videti izveštaj) i telefon
// 365px/320px bez horizontalnog skrola, isti princip kao e2e/tamna-tema-boje.spec.ts i
// e2e/kalendar.spec.ts (poslednja petlja po širini/temi).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test.describe("tamna tema - boje", () => {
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
  });
  test.afterAll(() => ociscenaBaza());

  for (const tema of ["light", "dark"] as const) {
    test(`${tema}: aktivna filter-pilula OSTAJE #161A17/belo (ne-reaktivna, zadatak tačka iz izveštaja)`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.goto("/mejlovi-banke");
      const aktivna = page.getByTestId("mejlovi-desktop").getByRole("link", { name: /^Sve/ });
      await expect(aktivna).toHaveCSS("background-color", "rgb(22, 26, 23)");
      await expect(aktivna).toHaveCSS("color", "rgb(255, 255, 255)");
    });
  }

  test("status-pilula 'Čeka tvoje odobrenje' JESTE reaktivna (druga boja u tamnoj temi)", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/mejlovi-banke");
    const pilulaLight = page.getByTestId("mejlovi-desktop").getByText("Čeka tvoje odobrenje");
    await expect(pilulaLight).toHaveCSS("background-color", "rgb(255, 241, 208)");
    await expect(pilulaLight).toHaveCSS("color", "rgb(107, 70, 0)");

    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    const pilulaDark = page.getByTestId("mejlovi-desktop").getByText("Čeka tvoje odobrenje");
    await expect(pilulaDark).toHaveCSS("background-color", "rgba(255, 190, 70, 0.16)");
    await expect(pilulaDark).toHaveCSS("color", "rgb(242, 196, 107)");
  });
});

test.describe("telefon 365px/320px - bez horizontalnog skrola", () => {
  let mejlCekaId = "";

  test.beforeAll(() => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 1.200,00 EUR, potrebna dokumentacija",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      clientName: "Acme",
      status: "ceka_odobrenje",
      staSamUradio: ["Pročitao sam mejl.", "Povezao sam uplatu sa fakturom."],
    }) as { id: string };
    mejlCekaId = id;
  });
  test.afterAll(() => ociscenaBaza());

  // Na 320px (ali NE na 365px) postojeći, van okvira ovog koraka problem (TopBar mobilni avatar +
  // BottomNav traka - ukupan prirodan razmak 5 stavki je ~323-324px - prelaze preko ivice ekrana za
  // par piksela NEZAVISNO od ove stranice), isti nalaz i isto rešenje (provera skalirana na SAM sadržaj,
  // ne ceo document) kao već postojeći e2e/kalendar-dogadjaji.spec.ts (videti komentar tamo, izveštaj).
  async function bezSkrolaIliPoznatiIzuzetak(page: import("@playwright/test").Page, sirina: number, testId: string) {
    if (sirina === 320) {
      const desno = await page.getByTestId(testId).evaluate((el) => el.getBoundingClientRect().right);
      const klijent = await page.evaluate(() => document.documentElement.clientWidth);
      expect(desno).toBeLessThanOrEqual(klijent + 1);
      return;
    }
    const { skrol, klijent } = await page.evaluate(() => ({
      skrol: document.documentElement.scrollWidth,
      klijent: document.documentElement.clientWidth,
    }));
    expect(skrol).toBeLessThanOrEqual(klijent + 1);
  }

  for (const tema of ["light", "dark"] as const) {
    for (const sirina of [365, 320] as const) {
      test(`${tema}/${sirina}px: lista (prazna i puna) i detalj bez skrola`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: tema });
        await page.setViewportSize({ width: sirina, height: 900 });

        // Puna lista
        await page.goto("/mejlovi-banke");
        await expect(page.getByRole("heading", { name: "Mejlovi banke" })).toBeVisible();
        await bezSkrolaIliPoznatiIzuzetak(page, sirina, "mejlovi-telefon");

        // Detalj (ceka_odobrenje)
        await page.goto(`/mejlovi-banke/${mejlCekaId}`);
        await expect(page.getByTestId("mejl-detalj-telefon").getByRole("heading")).toBeVisible();
        await bezSkrolaIliPoznatiIzuzetak(page, sirina, "mejl-detalj-telefon");

        // Prazna lista
        ociscenaBaza();
        await page.goto("/mejlovi-banke");
        await expect(page.getByTestId("mejlovi-telefon").getByText("Još nije stigao nijedan mejl banke")).toBeVisible();
        await bezSkrolaIliPoznatiIzuzetak(page, sirina, "mejlovi-telefon");

        // Vraćanje podataka za sledeću iteraciju petlje.
        const { id } = e2eDb("create-bank-email", {
          subject: "Priliv 1.200,00 EUR, potrebna dokumentacija",
          receivedAt: new Date().toISOString(),
          kind: "priliv",
          amount: 120_000,
          currency: "EUR",
          clientName: "Acme",
          status: "ceka_odobrenje",
          staSamUradio: ["Pročitao sam mejl.", "Povezao sam uplatu sa fakturom."],
        }) as { id: string };
        mejlCekaId = id;
      });
    }
  }
});
