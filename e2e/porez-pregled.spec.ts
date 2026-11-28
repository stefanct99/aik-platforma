// Glavni ekran "Porez i rokovi" (Korak 10b-2, frejm PorH/PhPorH) - prazno stanje, stanje sa rešenjem
// (sledeća uplata/ukupno/rokovi tačni prema porez-rokovi.ts), "Dodaj novo rešenje" ka /porez/unos
// popunjen, "Plati" onemogućeno, nema kartice "Trajni nalozi" niti dugmeta "Pogledaj" (nema fajla), bez
// horizontalnog skrola na 375px (obe teme). Rok/nazivi meseci su DINAMIČNI (zavise od stvarnog "danas"
// kad se paket pokrene) - zato ovaj fajl uvozi iste čiste funkcije iz porez-rokovi.ts (relativna putanja,
// ne "@/lib" alias - ovaj paket testova inače ne uvozi src/lib direktno, ali ovde nema druge pouzdane
// opcije za računanje OČEKIVANOG roka/naziva meseca bez dupliranja logike praznika/radnih dana).
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import {
  nazivMesecaUsluge,
  rokPoreza,
  sledeciMeseciZaPlacanje,
  tekstKasnjenjaRoka,
} from "../src/lib/porez-rokovi";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();
// Isti iznosi kao e2e/porez-unos.spec.ts "uspešno čuvanje" - ukupno 22.929,60 din, isti broj kao primer
// u samom frejmu PorH/PhPorH (scripts/e2e-db.ts "create-tax-decision").
const UKUPNO_TEKST = "22.929,60 din";

test.beforeAll(() => {
  e2eDb("delete-tax-decisions");
});
test.afterAll(() => {
  e2eDb("delete-tax-decisions");
});

test("prazno stanje: nema rešenja za tekuću godinu", async ({ page }) => {
  await page.goto("/porez");
  await expect(page.getByRole("heading", { name: "Porez i rokovi" })).toBeVisible();
  await expect(page.getByText("Dodaj rešenje Poreske uprave")).toBeVisible();
  await expect(page.getByText("Bez rešenja ne mogu da računam iznose ni rokove.")).toBeVisible();

  const dugme = page.getByRole("link", { name: "Dodaj rešenje" });
  await expect(dugme).toBeVisible();
  await dugme.click();
  await expect(page).toHaveURL(/\/porez\/unos$/);
});

test.describe("sa rešenjem (E2E Probna Firma, tekuća godina)", () => {
  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
  });
  test.afterAll(() => {
    e2eDb("delete-tax-decisions");
  });

  function karticaSledecaUplata(page: Page) {
    return page.locator('[class*="sledecaUplata"]');
  }
  function karticaMesecneObaveze(page: Page) {
    return page.locator('[class*="mesecneObaveze"]');
  }
  function karticaRokovi(page: Page) {
    return page.locator('[class*="rokovi"]');
  }

  test("Sledeća uplata, Mesečne obaveze i Rokovi prikazuju tačne vrednosti iz porez-rokovi.ts", async ({
    page,
  }) => {
    await page.goto("/porez");

    const danas = new Date();
    const [kljuc1, kljuc2, kljuc3] = sledeciMeseciZaPlacanje(danas, () => false, 3);
    const rok1 = rokPoreza(kljuc1);
    const naziv1 = nazivMesecaUsluge(kljuc1);
    const naziv2 = nazivMesecaUsluge(kljuc2);
    const naziv3 = nazivMesecaUsluge(kljuc3);

    // Sledeća uplata
    const sledeca = karticaSledecaUplata(page);
    await expect(sledeca.getByText(`Akontacija za ${naziv1}`)).toBeVisible();
    await expect(sledeca.getByText(UKUPNO_TEKST)).toBeVisible();
    await expect(sledeca.getByText("Treba platiti")).toBeVisible();
    const napomena = tekstKasnjenjaRoka(rok1);
    if (napomena) {
      await expect(page.getByText(napomena)).toBeVisible();
    }

    // Mesečne obaveze
    const obaveze = karticaMesecneObaveze(page);
    await expect(obaveze.getByText(`Iz rešenja za ${GODINA}.`)).toBeVisible();
    await expect(obaveze.getByText("Porez na prihod od samostalne delatnosti")).toBeVisible();
    await expect(obaveze.getByText("4.950,00 din")).toBeVisible();
    await expect(obaveze.getByText("PIO za radni staž")).toBeVisible();
    await expect(obaveze.getByText("12.311,28 din")).toBeVisible();
    await expect(obaveze.getByText("Zdravstveno osiguranje")).toBeVisible();
    await expect(obaveze.getByText("5.283,59 din")).toBeVisible();
    await expect(obaveze.getByText("Osiguranje za slučaj nezaposlenosti")).toBeVisible();
    await expect(obaveze.getByText("384,73 din")).toBeVisible();
    await expect(obaveze.getByText("Ukupno mesečno")).toBeVisible();
    await expect(obaveze.getByText(UKUPNO_TEKST)).toBeVisible();

    // Rokovi - sva tri naredna meseca, istim redosledom kao sledeciMeseciZaPlacanje.
    const rokovi = karticaRokovi(page);
    await expect(rokovi.getByText(`Akontacija za ${naziv1}`)).toBeVisible();
    await expect(rokovi.getByText(`Akontacija za ${naziv2}`)).toBeVisible();
    await expect(rokovi.getByText(`Akontacija za ${naziv3}`)).toBeVisible();
    await expect(rokovi.getByText(UKUPNO_TEKST).first()).toBeVisible();
  });

  test("'Dodaj novo rešenje' vodi na /porez/unos, popunjen postojećim vrednostima", async ({
    page,
  }) => {
    await page.goto("/porez");
    await page.getByRole("link", { name: "Dodaj novo rešenje" }).click();
    await expect(page).toHaveURL(/\/porez\/unos$/);
    await expect(
      page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" }),
    ).toHaveValue("4.950,00");
    await expect(page.getByRole("textbox", { name: "PIO za radni staž" })).toHaveValue("12.311,28");
  });

  test("'Plati' je prikazano ali onemogućeno", async ({ page }) => {
    await page.goto("/porez");
    await expect(page.getByRole("button", { name: "Plati" })).toBeDisabled();
  });

  test("nema kartice 'Trajni nalozi' niti dugmeta 'Pogledaj' (rešenje je uneto ručno, bez fajla)", async ({
    page,
  }) => {
    await page.goto("/porez");
    // "Trajni nalozi" POSTOJI kao običan (neinteraktivan) tekst u zaglavlju "Sledeća uplata" (frejm PorH
    // na desktopu ga tako prikazuje) - ono što zadatak traži da NE postoji je SOPSTVENA kartica/ruta za
    // trajne naloge (ne postoji još) i "Pogledaj" dugme (nema fajla za pregled).
    await expect(page.getByRole("link", { name: "Trajni nalozi" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Trajni nalozi" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pogledaj" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pogledaj" })).toHaveCount(0);
  });

  for (const tema of ["light", "dark"] as const) {
    test(`${tema}/375px: bez horizontalnog skrola stranice`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: 375, height: 900 });
      await page.goto("/porez");
      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });
  }
});
