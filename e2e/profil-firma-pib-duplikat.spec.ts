// Popravka: čuvanje Profil i firma je rušilo aplikaciju (crveni Next.js ekran, PrismaClientKnownRequestError
// P2002 na "business_pib_key") kad korisnik promeni PIB na vrednost koju već koristi DRUGI nalog (Business.pib
// je @unique). sacuvajProfilFirmeAction sad hvata P2002 i vraća običnu grešku na polju PIB, isti obrazac kao
// saveStep1Action (onboarding). Druga firma se pravi preko e2e-db.ts (PIB "100000008" - nasumičan broj NE
// prolazi ISO 7064 kontrolnu sumu, isValidPib bi ga odbio PRE nego što uopšte stigne do baze).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

const TUDJI_PIB = "100000008";

test.describe("Profil i firma - PIB već zauzet na drugom nalogu", () => {
  let drugaFirma: { userId: string; businessId: string };

  test.beforeAll(() => {
    drugaFirma = e2eDb("create-firma-sa-pib", { pib: TUDJI_PIB });
  });

  test.afterAll(() => {
    e2eDb("delete-other-business", { userId: drugaFirma.userId });
  });

  test("čuvanje tuđeg PIB-a prikazuje grešku na polju PIB, bez rušenja ekrana", async ({ page }) => {
    await page.goto("/podesavanja/profil-i-firma");

    const poljePib = page.getByLabel("PIB");
    await poljePib.fill("");
    await poljePib.fill(TUDJI_PIB);
    await page.getByRole("button", { name: "Sačuvaj izmene" }).click();

    await expect(page.getByText("Ovaj PIB je već povezan sa drugim nalogom.")).toBeVisible();
    // Ekran ostaje normalan (nema rušenja/crvenog Next.js ekrana) - forma i dalje tu, ništa nije sačuvano.
    await expect(page.getByRole("button", { name: "Sačuvaj izmene" })).toBeVisible();
    await expect(page.getByText("Sačuvano.")).toHaveCount(0);
  });
});
