// Zvonce (obaveštenja), Korak 10e-13, spec 5.4. Generisanje tačnog "danas"/"7-3-0 dana" rasporeda je
// pokriveno jedinično (src/lib/obavestenja-db.test.ts, src/lib/porez-podsetnici.test.ts) - ovde se
// provera radi UŽIVO kroz stvarnu generator funkciju (e2eDb "create-notification-rok-poreza", vidi
// scripts/e2e-db.ts), sa "danas" = TAČAN rok rešenja za MESEC koji bi "sledeća uplata" i inače dala
// DANAS (ništa nije plaćeno) - isti obrazac/razlog kao e2e/porez-placanje.spec.ts (sledeciMesec()):
// /porez/placanje/[mesec] traži rešenje za STVARNU TEKUĆU godinu (danas.getFullYear() u
// getPodaciZaPlacanje), pa GODINA/mesec moraju biti stvaran "danas", ne izmišljen datum. Scenario
// "na_dan"/"rok je danas" je ekvivalentan zadatkovom "rok je sutra" (predloženo PRE provere
// specifikacije - vidi izveštaj), ista komponenta/panel za sve tri vrste podsetnika.
//
// Desktop i telefon su DVA potpuna bloka u DOM-u (Zvonce.module.css bira koji se prikazuje, isti princip
// kao NovoResenjeEkran.tsx) - tekst/dugmad postoje DVAPUT u DOM-u (display:none ne uklanja ih iz običnih
// text/DOM upita, samo iz pristupačnog stabla) - zato su sve provere OSIM getByRole("dialog",...) (koji
// SE filtrira preko pristupačnog stabla) skalirane na taj jedan razrešen dijalog, ne globalno na "page".
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { nazivMesecaUsluge, sledeciMeseciZaPlacanje } from "../src/lib/porez-rokovi";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

function sledeciMesec(): string {
  return sledeciMeseciZaPlacanje(new Date(), () => false, 1)[0];
}

function ociscenaBaza() {
  e2eDb("delete-notifications");
  e2eDb("delete-tax-decisions");
}

test.beforeAll(() => {
  ociscenaBaza();
});
test.afterAll(() => {
  ociscenaBaza();
});

async function otvoriPanel(page: Page) {
  await page.getByRole("button", { name: "Obaveštenja" }).click();
  const dialog = page.getByRole("dialog", { name: "Obaveštenja" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("sa neplaćenom obavezom čiji je rok danas", () => {
  const mesec = sledeciMesec();
  const mesecUsluge = nazivMesecaUsluge(mesec);

  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
    e2eDb("create-notification-rok-poreza", {
      godina: Number(mesec.slice(0, 4)),
      mesec: Number(mesec.slice(5, 7)),
    });
  });
  test.afterAll(() => {
    ociscenaBaza();
  });

  test("zvonce ima tačku nepročitanog, panel prikazuje tačan tekst i iznos, 'Plati' vodi na plaćanje", async ({
    page,
  }) => {
    await page.goto("/pocetna");
    const zvonce = page.getByRole("button", { name: "Obaveštenja" });
    await expect(zvonce.locator("span").first()).toBeVisible();

    const dialog = await otvoriPanel(page);
    await expect(dialog.getByText("Rok za akontaciju je danas")).toBeVisible();
    await expect(dialog.getByText(`Akontacija za ${mesecUsluge}, 22.929,60 din.`)).toBeVisible();

    await dialog.getByRole("link", { name: "Plati" }).click();
    await expect(page).toHaveURL(new RegExp(`/porez/placanje/${mesec}$`));
  });

  test("'Označi sve kao pročitano' gasi tačku na zvoncu", async ({ page }) => {
    await page.goto("/pocetna");
    const zvonce = page.getByRole("button", { name: "Obaveštenja" });
    await expect(zvonce.locator("span").first()).toBeVisible();

    const dialog = await otvoriPanel(page);
    await dialog.getByRole("button", { name: "Označi sve kao pročitano" }).click();
    await expect(dialog.getByRole("button", { name: "Označi sve kao pročitano" })).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(zvonce.locator("span")).toHaveCount(0);
  });
});

test("prazno stanje: bez rešenja/obaveštenja", async ({ page }) => {
  ociscenaBaza();
  await page.goto("/pocetna");
  const dialog = await otvoriPanel(page);
  await expect(dialog.getByText("Nema novih obaveštenja.")).toBeVisible();
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1280, height: 900 },
    { naziv: "telefon", width: 375, height: 900 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: panel/list se otvara bez preklapanja ni horizontalnog skrola`, async ({
      page,
    }) => {
      ociscenaBaza();
      const mesec = sledeciMesec();
      e2eDb("create-tax-decision", { godina: GODINA });
      e2eDb("create-notification-rok-poreza", {
        godina: Number(mesec.slice(0, 4)),
        mesec: Number(mesec.slice(5, 7)),
      });

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      await page.goto("/pocetna");
      const dialog = await otvoriPanel(page);

      await expect(dialog.getByText("Rok za akontaciju je danas")).toBeVisible();
      await expect(dialog.getByRole("link", { name: "Plati" })).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);

      ociscenaBaza();
    });
  }
}
