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

// Korak 10c-1: "Račun primaoca"/"Poziv na broj" se ponavljaju 4 puta (ista labela po stavci) - indeks
// prati redosled STAVKE_RESENJA (0=porez, 1=pio, 2=zdravstveno, 3=nezaposlenost).
function poljeRacuna(page: Page, indeks: number) {
  return page.getByRole("textbox", { name: "Račun primaoca" }).nth(indeks);
}
function poljePoziva(page: Page, indeks: number) {
  return page.getByRole("textbox", { name: "Poziv na broj" }).nth(indeks);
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

// Link je ranije bio neaktivan (href="#", preventDefault) - sada otvara ISTI modal kao na
// /porez/dodaj-resenje (KakoDoResenjaModal.tsx, deljena komponenta), proverava se samo da se otvara i
// zatvara - sadržaj/pristupačnost tog modala je već pokrivena u e2e/porez-dodaj-resenje.spec.ts.
test("link 'Kako do rešenja' otvara prozor sa uputstvom i zatvara se", async ({ page }) => {
  await page.getByRole("button", { name: "Kako do rešenja" }).click();

  const dijalog = page.getByRole("dialog", { name: "Kako do rešenja" });
  await expect(dijalog).toBeVisible();
  await expect(page.getByText("Otvori aplikaciju mPorezi, prijavi se i pritisni ePorezi.")).toBeVisible();

  await page.getByRole("button", { name: "Zatvori" }).click();
  await expect(dijalog).not.toBeVisible();
});

test("uspešno čuvanje: redirect na /porez/podeseno (prvo rešenje), tačno u bazi, ponovno otvaranje je popunjeno", async ({
  page,
}) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();

  // Korak 10e-11: ovo je PRVO ikad sačuvano rešenje za "E2E Probna Firma" u ovom testu (beforeAll briše
  // sve) - vodi na "Sve je podešeno", ne direktno na /porez (detaljno testirano u
  // e2e/porez-podeseno.spec.ts; ovde se samo vraćamo na /porez/unos da proverimo da je POPUNJENO).
  await expect(page).toHaveURL(/\/porez\/podeseno$/);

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

// ===== Korak 10c-1: Račun primaoca / Poziv na broj =====

test("čuvanje SA računom primaoca i pozivom na broj - u bazi normalizovano, ponovno otvaranje popunjeno i formatirano", async ({
  page,
}) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");

  // Porez: i račun i poziv na broj, račun unet SA crticama (NBS primer). Poziv "97 19-2026-0481" -
  // kontrolni broj 19 je ISPRAVAN za model 97 (Korak 10c-4) - "97 11-..." (stari fiktivni primer iz
  // ranijih koraka) to više nije, otkako postoji kontrola.
  await poljeRacuna(page, 0).fill("310-1234567891211-86");
  await poljePoziva(page, 0).fill("97 19-2026-0481");
  // PIO: samo račun (bez crtica, NBS primer kraćeg broja računa), poziv na broj ostaje prazan (opciono).
  await poljeRacuna(page, 1).fill("1655574");
  // Zdravstveno i Nezaposlenost: oba polja prazna (opciona, zadatak - "iznosi se i dalje mogu sačuvati
  // bez njih").

  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  // Korak 10e-11: prethodni test (gore) briše svoje rešenje na kraju - i ovo je opet PRVO rešenje firme.
  await expect(page).toHaveURL(/\/porez\/podeseno$/);

  const godina = new Date().getFullYear();
  const resenje = e2eDb("get-tax-decision", { godina });
  const poVrsti = Object.fromEntries(
    (
      resenje.obligations as {
        kind: string;
        recipientAccount: string | null;
        referenceNumber: string | null;
      }[]
    ).map((o) => [o.kind, o]),
  );
  // Normalizovano (samo cifre), BEZ dopunjavanja na 18 cifara (to je samo za QR, kasniji korak).
  expect(poVrsti.porez.recipientAccount).toBe("310123456789121186");
  expect(poVrsti.porez.referenceNumber).toBe("97 19-2026-0481");
  expect(poVrsti.pio.recipientAccount).toBe("1655574");
  expect(poVrsti.pio.referenceNumber).toBeNull();
  expect(poVrsti.zdravstveno.recipientAccount).toBeNull();
  expect(poVrsti.zdravstveno.referenceNumber).toBeNull();
  expect(poVrsti.nezaposlenost.recipientAccount).toBeNull();
  expect(poVrsti.nezaposlenost.referenceNumber).toBeNull();

  // Ponovno otvaranje: račun prikazan sa crticama (3-13-2 gde je moguće), poziv na broj tačno kako je
  // sačuvan, prazna polja ostaju prazna.
  await page.goto("/porez/unos");
  await expect(poljeRacuna(page, 0)).toHaveValue("310-1234567891211-86");
  await expect(poljePoziva(page, 0)).toHaveValue("97 19-2026-0481");
  await expect(poljeRacuna(page, 1)).toHaveValue("165-55-74");
  await expect(poljePoziva(page, 1)).toHaveValue("");
  await expect(poljeRacuna(page, 2)).toHaveValue("");
  await expect(poljeRacuna(page, 3)).toHaveValue("");

  e2eDb("delete-tax-decisions");
});

test("greška: kontrolni broj računa nije ispravan, nestaje čim se polje promeni", async ({ page }) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  // Poslednja cifra promenjena (86 -> 87) - kontrolni broj više ne odgovara.
  await poljeRacuna(page, 0).fill("310-1234567891211-87");

  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(
    page.getByText("Kontrolni broj računa nije ispravan. Proveri broj računa."),
  ).toBeVisible();

  await poljeRacuna(page, 0).fill("310-1234567891211-86");
  await expect(
    page.getByText("Kontrolni broj računa nije ispravan. Proveri broj računa."),
  ).toHaveCount(0);
});

test("greška: kontrolni broj poziva na broj (model 97) nije ispravan, nestaje čim se polje promeni (Korak 10c-4)", async ({
  page,
}) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  // "97 20-2026-0481" - isti oblik kao ispravan primer ("97 19-2026-0481"), samo pogrešan kontrolni broj
  // (20 umesto 19).
  await poljePoziva(page, 0).fill("97 20-2026-0481");

  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(
    page.getByText("Kontrolni broj poziva na broj nije ispravan. Proveri broj."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/porez\/unos$/); // nije sačuvano, ostaje na formi

  await poljePoziva(page, 0).fill("97 19-2026-0481");
  await expect(
    page.getByText("Kontrolni broj poziva na broj nije ispravan. Proveri broj."),
  ).toHaveCount(0);
});

test("greška: poziv na broj sa slovima, nestaje čim se polje promeni", async ({ page }) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  await poljePoziva(page, 0).fill("97 AB-2026");

  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(
    page.getByText("Poziv na broj može sadržati samo cifre, crtice i razmake."),
  ).toBeVisible();

  await poljePoziva(page, 0).fill("97 11-2026-0481");
  await expect(
    page.getByText("Poziv na broj može sadržati samo cifre, crtice i razmake."),
  ).toHaveCount(0);
});

test("greška: poziv na broj predugačak", async ({ page }) => {
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  await poljePoziva(page, 0).fill("1".repeat(31));

  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(page.getByText("Poziv na broj može imati najviše 30 karaktera.")).toBeVisible();
});

for (const tema of ["light", "dark"] as const) {
  test(`${tema}/375px: Račun primaoca/Poziv na broj bez horizontalnog skrola stranice`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 375, height: 1200 });
    await page.goto("/porez/unos");
    await poljeRacuna(page, 0).fill("310-1234567891211-86");
    await poljePoziva(page, 0).fill("97 11-2026-0481");
    const { skrol, klijent } = await page.evaluate(() => ({
      skrol: document.documentElement.scrollWidth,
      klijent: document.documentElement.clientWidth,
    }));
    expect(skrol).toBeLessThanOrEqual(klijent + 1);
  });
}
