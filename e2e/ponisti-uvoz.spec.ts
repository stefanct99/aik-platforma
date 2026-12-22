// Poništavanje uvoza podataka (Podešavanja -> Povezivanje). Seeduje VEĆ ZAVRŠEN uvoz direktno preko baze
// (e2eDb "create-completed-import" - puni tok ubacivanje->pregled->potvrda je već pokriven u
// e2e/prvi-ulaz-uvoz.spec.ts, ovde bi samo usporio test bez ikakve dodatne provere te logike), zatim
// vozi STVARAN tok kroz UI: kartica -> (opciono označi fakturu plaćenom, "dirana") -> prozor potvrde ->
// potvrda -> prozor rezultata -> provera da je kartica i obrisano/ostalo zaista netaknuto/obrisano.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

const SIRINE = [
  { naziv: "desktop", width: 1440, height: 1040 },
  { naziv: "telefon", width: 365, height: 2200 },
] as const;
const TEME = ["light", "dark"] as const;
const FASCIKLA_SNIMAKA = join(process.cwd(), ".scratch-ponisti-uvoz");
mkdirSync(FASCIKLA_SNIMAKA, { recursive: true });

async function snimiSvakuKombinaciju(page: Page, naziv: string) {
  const pocetnaVelicina = page.viewportSize();
  for (const tema of TEME) {
    for (const sirina of SIRINE) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize(sirina);
      await page.waitForTimeout(100);
      await page.screenshot({ path: join(FASCIKLA_SNIMAKA, `${naziv}-${tema}-${sirina.naziv}.png`) });
    }
  }
  if (pocetnaVelicina) await page.setViewportSize(pocetnaVelicina);
}

function kartica(page: Page) {
  return page.locator('[class*="kartica"]').filter({ hasText: "Uvoz podataka" });
}

test.afterEach(async () => {
  e2eDb("cisti-uvoz-podataka");
});

test("pun tok: uvoz -> označi fakturu plaćenom -> poništi -> dirana faktura ostaje, ostalo se briše", async ({
  page,
}) => {
  const seed = e2eDb("create-completed-import") as {
    importBatchId: string;
    fakturaPlacenaId: string;
    fakturaNediranaId: string;
    recurringId: string;
  };

  // Faktura koja NIJE dirana (status "poslata") - korisnik je ručno označava kao plaćenu PRE poništaja,
  // baš scenario iz zadatka ("uvoz -> označi fakturu plaćenom -> poništi"). Ovo mora da je "dirana" posle
  // (markInvoicePaid postavlja dirano:"placena") i da OSTANE posle poništaja.
  await page.goto(`/fakture/${seed.fakturaNediranaId}`);
  await page.getByRole("button", { name: "Označi kao plaćenu" }).click();
  const dijalogPlacanja = page.getByRole("dialog");
  await dijalogPlacanja.getByRole("button", { name: "Označi kao plaćenu" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0); // dijalog se zatvara posle uspešnog zahteva.

  await page.goto("/podesavanja/povezivanje");
  const kart = kartica(page);
  await expect(kart).toBeVisible();
  await expect(kart).toContainText("Uvoz od 22. decembra 2026. iz 2 fajla");
  await expect(kart.locator('[class*="redBroja"]').filter({ hasText: /^Fakture/ })).toContainText("2");
  await expect(kart.locator('[class*="redBroja"]').filter({ hasText: /^Uplate/ })).toContainText("2");
  await expect(kart.locator('[class*="redBroja"]').filter({ hasText: "Ponavljajuće fakture" })).toContainText(
    "1",
  );

  await kart.getByRole("button", { name: "Poništi uvoz" }).click();
  const dijalog = page.getByRole("dialog").filter({ hasText: "Poništiti uvoz?" });
  await expect(dijalog).toBeVisible();
  await expect(dijalog).toContainText("Uvoz od 22. decembra 2026.");
  await expect(dijalog).toContainText("Biće obrisano");
  await expect(dijalog.locator('[class*="redBroja"]').filter({ hasText: /^Fakture/ })).toContainText("1");
  // fakturaNedirana (dirana preko markInvoicePaid) NEMA sopstvenu uplatu (markInvoicePaid ne pravi Income)
  // - zato OBE postojeće uplate (auto-uplata fakturePlacene + "bez fakture") i dalje idu na brisanje,
  // zavisnost faktura<->uplata ovde ne štiti nijednu od njih.
  await expect(
    dijalog.locator('[class*="redBroja"]').filter({ hasText: "Uplate i prihodi iz njih" }),
  ).toContainText("2");
  await expect(
    dijalog.locator('[class*="redBroja"]').filter({ hasText: "Ponavljajuće fakture" }),
  ).toContainText("1");
  await expect(dijalog).toContainText("Ostaje, jer si ih menjao");
  await expect(
    dijalog.locator('[class*="redBroja"]').filter({ hasText: "Faktura označena kao plaćena" }),
  ).toContainText("1");

  await dijalog.getByRole("button", { name: "Poništi uvoz" }).click();
  const rezultat = page.getByRole("dialog").filter({ hasText: "Uvoz je poništen" });
  await expect(rezultat).toBeVisible();
  await expect(rezultat).toContainText("Obrisano: 1 faktura, 2 uplate i 1 ponavljajuća faktura.");
  await expect(rezultat).toContainText("1 faktura je ostala, jer si je menjao posle uvoza.");
  await rezultat.getByRole("button", { name: "U redu" }).click();

  await expect(kartica(page)).toHaveCount(0); // kartica nestaje, batch je "ponisten".

  // Dirana faktura (fakturaNedirana) i dalje postoji (otvara se bez greške); obrisana (fakturaPlacena) ne.
  await page.goto(`/fakture/${seed.fakturaNediranaId}`);
  await expect(page.getByText("404")).toHaveCount(0);
  await page.goto("/fakture");
  // ".and(:visible)" isključuje desktop/telefon duplikat prikaza (isti obrazac kao e2e/prvi-ulaz-uvoz.spec.ts) -
  // bez njega bi ISTI red (dirana faktura) bio izbrojan dvaput na širem ekranu.
  await expect(
    page.getByText("E2E Uvoz Poništi Klijent").and(page.locator(":visible")),
  ).toHaveCount(1); // samo dirana faktura je ostala.

  await page.goto("/knjiga-prihoda");
  await expect(page.getByText("E2E uvezena faktura", { exact: false })).toHaveCount(0); // uplate su obrisane.
});

test("ništa nije dirano - bez grupe 'Ostaje', kartica nestaje, snimci (light/dark x desktop/telefon)", async ({
  page,
}) => {
  e2eDb("create-completed-import");

  await page.goto("/podesavanja/povezivanje");
  const kart = kartica(page);
  await expect(kart).toBeVisible();
  await snimiSvakuKombinaciju(page, "kartica");

  await kart.getByRole("button", { name: "Poništi uvoz" }).click();
  const dijalog = page.getByRole("dialog").filter({ hasText: "Poništiti uvoz?" });
  await expect(dijalog).toContainText("Biće obrisano");
  await expect(dijalog).not.toContainText("Ostaje, jer si ih menjao");
  await snimiSvakuKombinaciju(page, "potvrda");

  await dijalog.getByRole("button", { name: "Poništi uvoz" }).click();
  const rezultat = page.getByRole("dialog").filter({ hasText: "Uvoz je poništen" });
  await expect(rezultat).toContainText("Obrisano: 2 fakture, 2 uplate i 1 ponavljajuća faktura.");
  await expect(rezultat).not.toContainText("je ostala");
  await expect(rezultat).not.toContainText("su ostale");
  await snimiSvakuKombinaciju(page, "rezultat");

  await rezultat.getByRole("button", { name: "U redu" }).click();
  await expect(kartica(page)).toHaveCount(0);
});

test("Escape i klik na pozadinu zatvaraju prozor potvrde bez izmene", async ({ page }) => {
  e2eDb("create-completed-import");
  await page.goto("/podesavanja/povezivanje");
  const kart = kartica(page);

  await kart.getByRole("button", { name: "Poništi uvoz" }).click();
  let dijalog = page.getByRole("dialog").filter({ hasText: "Poništiti uvoz?" });
  await expect(dijalog).toContainText("Biće obrisano");
  await page.keyboard.press("Escape");
  await expect(dijalog).toHaveCount(0);
  await expect(kartica(page)).toBeVisible(); // ništa nije promenjeno.

  await kart.getByRole("button", { name: "Poništi uvoz" }).click();
  dijalog = page.getByRole("dialog").filter({ hasText: "Poništiti uvoz?" });
  await expect(dijalog).toContainText("Biće obrisano");
  await page.mouse.click(10, 10); // pozadina (senka), van kartice dijaloga.
  await expect(dijalog).toHaveCount(0);
  await expect(kartica(page)).toBeVisible();
});
