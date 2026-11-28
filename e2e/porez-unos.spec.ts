// Ručni unos rešenja Poreske uprave (Korak 10b-1, frejm Rez6b, /porez/unos). Testovi NAMERNO idu u
// serijskom redosledu (deljen probni nalog, "E2E Probna Firma") - prvi testovi ne čuvaju ništa (samo
// provere na klijentu), tek kasniji test stvarno čuva, da redosled unutar fajla bude predvidljiv.
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  e2eDb("delete-tax-decisions");
});
test.afterAll(() => {
  e2eDb("delete-tax-decisions");
});

function polje(page: Page, naziv: string) {
  return page.getByRole("textbox", { name: naziv });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/porez/unos");
});

test("ekran se otvara prazan: mrvice, naslov, sva četiri polja prazna, ukupno 0,00 din", async ({
  page,
}) => {
  // "Porez i rokovi" postoji i u levom meniju - mrvice su DRUGI (poslednji) link sa tim imenom.
  await expect(page.getByRole("link", { name: "Porez i rokovi" }).last()).toBeVisible();
  await expect(page.getByText("Unesi ručno")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Unesi iznose ručno" })).toBeVisible();

  await expect(polje(page, "Porez na prihod od samostalne delatnosti")).toHaveValue("");
  await expect(polje(page, "PIO za radni staž")).toHaveValue("");
  await expect(polje(page, "Zdravstveno osiguranje")).toHaveValue("");
  await expect(polje(page, "Osiguranje za slučaj nezaposlenosti")).toHaveValue("");

  await expect(page.getByText("0,00 din")).toBeVisible();
  await expect(page.getByText("Nepotvrđeno")).toBeVisible();
});

test("uživo se računa ukupno mesečno dok se kuca, bez čuvanja", async ({ page }) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await expect(page.getByText("17.261,28 din")).toBeVisible();

  // Nijedno čuvanje se nije desilo (nema navigacije, dugme nije kliknuto).
  await expect(page).toHaveURL(/\/porez\/unos$/);
});

test("greške po poljima na nepotpunom unosu, nestaju čim se vrednost promeni", async ({
  page,
}) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  // Zdravstveno i Nezaposlenost ostaju prazni.
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(page.getByText("Iznos mora biti broj veći od 0.")).toHaveCount(2);

  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  // Posle izmene OVOG polja, broj poruka greške pada na 1 (ostaje samo za Nezaposlenost).
  await expect(page.getByText("Iznos mora biti broj veći od 0.")).toHaveCount(1);
});

test("'Nazad' vodi na /porez bez čuvanja", async ({ page }) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("123,45");
  await page.getByRole("button", { name: "Nazad", exact: true }).click();
  await expect(page).toHaveURL(/\/porez$/);

  const resenje = e2eDb("get-tax-decision", { godina: new Date().getFullYear() });
  expect(resenje).toBeNull();
});

test("uspešno čuvanje: redirect na /porez, tačno u bazi, ponovno otvaranje je popunjeno", async ({
  page,
}) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();

  await expect(page).toHaveURL(/\/porez$/);

  const godina = new Date().getFullYear();
  const resenje = e2eDb("get-tax-decision", { godina });
  expect(resenje.source).toBe("rucno");
  expect(resenje.pib).toBeNull();
  expect(resenje.fileName).toBeNull();
  const poVrsti = Object.fromEntries(
    (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [
      o.kind,
      o.monthlyAmount,
    ]),
  );
  expect(poVrsti).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });

  // Popunjeno polje prikazuje srpski zapis (mobilna popravka: tačka kao hiljadarski razdvajač, zarez
  // kao decimalni separator) - isti formatter kao svuda u aplikaciji (formatNovacPuno).
  await page.goto("/porez/unos");
  await expect(polje(page, "Porez na prihod od samostalne delatnosti")).toHaveValue("4.950,00");
  await expect(polje(page, "PIO za radni staž")).toHaveValue("12.311,28");
  await expect(polje(page, "Zdravstveno osiguranje")).toHaveValue("5.283,59");
  await expect(polje(page, "Osiguranje za slučaj nezaposlenosti")).toHaveValue("384,73");
  await expect(page.getByText("22.929,60 din")).toBeVisible();

  // Čisti za sledeći test u ovom fajlu (izolacija ispod ne zavisi od ovoga, ali higijena).
  e2eDb("delete-tax-decisions");
});

test("izolacija: rešenje druge firme se ne vidi na ekranu probne firme", async ({ page }) => {
  const tudjaFirma: { userId: string; businessId: string } = e2eDb("create-other-business");
  try {
    e2eDb("create-tax-decision-za-firmu", {
      businessId: tudjaFirma.businessId,
      godina: new Date().getFullYear(),
    });

    await page.goto("/porez/unos");
    await expect(polje(page, "Porez na prihod od samostalne delatnosti")).not.toHaveValue("1,11");
    await expect(polje(page, "Porez na prihod od samostalne delatnosti")).toHaveValue("");
    await expect(polje(page, "PIO za radni staž")).toHaveValue("");
  } finally {
    e2eDb("delete-other-business", { userId: tudjaFirma.userId });
  }
});
