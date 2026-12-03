// "Sve je podešeno" (Korak 10e-11, PorOk) - prikazuje se SAMO posle PRVOG čuvanja rešenja firme. Zaštita
// rute (ucitajStanjePodeseno, porez-pregled-db.ts) je dodatno pokrivena jedinično
// (src/lib/porez-pregled-db.test.ts) - ovde se proverava uživo kroz oba toka čuvanja (ekran provere i
// ručni unos), zaštita za direktnu navigaciju i dugmad.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();
let pdfPath: string;

test.beforeAll(() => {
  const dir = mkdtempSync(path.join(tmpdir(), "aik-e2e-podeseno-"));
  pdfPath = path.join(dir, "Resenje.pdf");
  writeFileSync(pdfPath, Buffer.from("%PDF-1.4\n%probno rešenje\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"));
});

test.beforeEach(() => {
  e2eDb("delete-tax-document-uploads");
  e2eDb("delete-tax-decisions");
});
test.afterAll(() => {
  e2eDb("delete-tax-document-uploads");
  e2eDb("delete-tax-decisions");
});

const POTPUN_PREGLED = {
  godina: GODINA,
  pib: "123456789", // PIB "E2E Probna Firma" (scripts/e2e-seed.ts)
  vrstaDokumenta: "oba",
  stavke: {
    porez: {
      mesecniIznosPara: 495_000,
      racunPrimaoca: "84071112284332",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
    pio: {
      mesecniIznosPara: 1_231_128,
      racunPrimaoca: "84072121184326",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
    zdravstveno: {
      mesecniIznosPara: 528_359,
      racunPrimaoca: "84072121184326",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
    nezaposlenost: {
      mesecniIznosPara: 38_473,
      racunPrimaoca: "84072121184326",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
  },
};

async function popuniRucniUnos(page: import("@playwright/test").Page) {
  await page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" }).fill("4950,00");
  await page.getByRole("textbox", { name: "PIO za radni staž" }).fill("12311,28");
  await page.getByRole("textbox", { name: "Zdravstveno osiguranje" }).fill("5283,59");
  await page.getByRole("textbox", { name: "Osiguranje za slučaj nezaposlenosti" }).fill("384,73");
}

test("prvo čuvanje preko ekrana provere (/porez/dodaj-resenje) vodi na /porez/podeseno sa tačnim iznosom i prvim rokom", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
  e2eDb("set-latest-upload-parsed-result", { parsedResult: POTPUN_PREGLED });
  await page.reload();
  await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toBeVisible();

  await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();
  await expect(page).toHaveURL(/\/porez\/podeseno$/);

  await expect(page.getByRole("heading", { name: "Sve je podešeno" })).toBeVisible();
  await expect(
    page.getByText("Rešenje je sačuvano. Od sada pratim porez i doprinose umesto tebe."),
  ).toBeVisible();
  await expect(page.getByText("Ukupno 22.929,60 din mesečno.")).toBeVisible();
  // Prvi rok - tačan datum zavisi od "danas" kad test radi, zato se proverava OBLIK (dan + mesec u
  // genitivu), ne tačna vrednost (ista logika kao formatDatumDugiGenitiv, lib/datum.ts).
  await expect(page.getByText(/^Prva uplata je \d{1,2}\. \p{Ll}+\.$/u)).toBeVisible();
  await expect(page.getByText("Svaka ima račun primaoca, poziv na broj i QR kod.")).toBeVisible();
  await expect(page.getByText("Podsetnik stiže na mejl i u aplikaciju.")).toBeVisible();
});

test("prvo čuvanje preko ručnog unosa (/porez/unos) vodi na /porez/podeseno", async ({ page }) => {
  await page.goto("/porez/unos");
  await popuniRucniUnos(page);
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();

  await expect(page).toHaveURL(/\/porez\/podeseno$/);
  await expect(page.getByRole("heading", { name: "Sve je podešeno" })).toBeVisible();
  await expect(page.getByText("Ukupno 22.929,60 din mesečno.")).toBeVisible();
});

test("drugo rešenje (nova godina) NE vodi na /porez/podeseno", async ({ page }) => {
  // Prvo rešenje (druga godina) - direktno preko baze, da test ostane fokusiran na DRUGO čuvanje.
  e2eDb("create-tax-decision", { godina: GODINA - 1 });

  await page.goto("/porez/unos"); // forma podrazumevano čuva za TEKUĆU godinu
  await popuniRucniUnos(page);
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();

  // Korak 10e-12 (PorNov): tekuća godina je NOVIJA od najnovije sačuvane (GODINA - 1) - prvo ide ekran
  // poređenja, ne direktno čuvanje (detaljno testirano u e2e/porez-novo-resenje.spec.ts; ovde se samo
  // potvrđuje da "Primeni nove iznose" vodi na /porez, NE na /porez/podeseno - PorOk je SAMO za prvo
  // ikad sačuvano rešenje firme, a ovde već postoji jedno za GODINA - 1).
  await expect(page).toHaveURL(/\/porez\/novo-resenje$/);
  await page.getByRole("button", { name: "Primeni nove iznose" }).click();

  await expect(page).toHaveURL(/\/porez$/);
});

test("zaštita rute: firma bez ijednog rešenja se preusmerava na /porez", async ({ page }) => {
  await page.goto("/porez/podeseno");
  await expect(page).toHaveURL(/\/porez$/);
});

test("dugme 'Idi na početnu' vodi na /pocetna", async ({ page }) => {
  e2eDb("create-tax-decision", { godina: GODINA });
  await page.goto("/porez/podeseno");
  await page.getByRole("link", { name: "Idi na početnu" }).click();
  await expect(page).toHaveURL(/\/pocetna$/);
});

test("dugme 'Plati prvu uplatu' otvara tok plaćanja", async ({ page }) => {
  e2eDb("create-tax-decision", { godina: GODINA });
  await page.goto("/porez/podeseno");
  await page.getByRole("link", { name: "Plati prvu uplatu" }).click();
  await expect(page).toHaveURL(/\/porez\/placanje\//);
  await expect(page.getByRole("heading", { name: /^Plaćanje za /u })).toBeVisible();
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1280, height: 900 },
    { naziv: "telefon", width: 375, height: 900 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: dugmad vidljiva, bez horizontalnog skrola`, async ({ page }) => {
      e2eDb("create-tax-decision", { godina: GODINA });

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      await page.goto("/porez/podeseno");

      await expect(page.getByRole("link", { name: "Plati prvu uplatu" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Idi na početnu" })).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });
  }
}
