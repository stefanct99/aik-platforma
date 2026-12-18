// Mejlovi banke, Korak 9i-2 (Mb27-30, samostalna prodaja deviza) - ekran NIJE vezan za konkretan priliv
// (zadatak tačka 2): korisnik otvara /mejlovi-banke/prodaj-devize preko dugmeta "Prodaj devize" na listi,
// bira BILO KOJI devizni račun i upisuje bilo koji iznos. Novi Prisma model FxProdaja (izvor "samostalno").
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
  e2eDb("delete-all-bank-accounts");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test("dugme 'Prodaj devize' na listi (vidljivo kad lista NIJE potpuno prazna) vodi na /mejlovi-banke/prodaj-devize", async ({
  page,
}) => {
  ociscenaBaza();
  // "Podešavanja slanja" se i dalje ne prikazuje na PRVOM-ikad-ekranu (lista.mejlovi.length===0,
  // MejloviBankeDesktop.tsx praznoUkupno) - ali "Prodaj devize" (Korak 9j, Mb31) od sad RADI i na tom
  // ekranu, videti test ispod ("...i RADI i na POTPUNO praznom ekranu"). Ovaj test ostaje za redovan
  // (ne-prazan) prikaz.
  e2eDb("create-bank-email", {
    subject: "Priliv RSD",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 1_000,
    currency: "RSD",
    status: "poslato_automatski",
  });

  await page.goto("/mejlovi-banke");
  await page.getByRole("link", { name: "Prodaj devize" }).first().click();
  await page.waitForURL("**/mejlovi-banke/prodaj-devize");
  await expect(page.getByTestId("prodaja-devize-prazno-desktop")).toBeVisible();
});

test("dugme 'Prodaj devize' je vidljivo i RADI i na POTPUNO praznom ekranu (Korak 9j, Mb31)", async ({ page }) => {
  ociscenaBaza();
  await page.goto("/mejlovi-banke");
  await expect(page.getByText("Još nije stigao nijedan mejl banke").first()).toBeVisible();
  // "Podešavanja slanja" i dalje skriveno (nepromenjeno ponašanje) - samo "Prodaj devize" je izuzetak.
  await expect(page.getByRole("link", { name: "Podešavanja slanja" })).toHaveCount(0);

  await page.getByRole("link", { name: "Prodaj devize" }).first().click();
  await page.waitForURL("**/mejlovi-banke/prodaj-devize");
  await expect(page.getByTestId("prodaja-devize-prazno-desktop")).toBeVisible();
});

test("firma BEZ ijednog deviznog računa - prazan ekran sa vezom na podešavanja računa", async ({ page }) => {
  ociscenaBaza();
  await page.goto("/mejlovi-banke/prodaj-devize");
  const prazno = page.getByTestId("prodaja-devize-prazno-desktop");
  await expect(prazno.getByText("Nemaš još nijedan devizni račun")).toBeVisible();
  await expect(prazno.getByRole("link", { name: "Podešavanja računa" })).toHaveAttribute("href", "/podesavanja/racuni");
});

test("firma SA deviznim računom ali BEZ podrazumevanog dinarskog - prazan ekran sa drugim razlogom", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("create-bank-account", { type: "devizni", currency: "EUR", bank: "Erste Bank", iban: "RS35265100000000123456" });

  await page.goto("/mejlovi-banke/prodaj-devize");
  const prazno = page.getByTestId("prodaja-devize-prazno-desktop");
  await expect(prazno.getByText("Nemaš podrazumevani dinarski račun")).toBeVisible();
});

test("pun tok (EUR), adresa NEPOZNATA -> ručno upisana -> ZAPAMĆENA za sledeći put, FxProdaja upisana (izvor 'samostalno')", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  const { id: racunId } = e2eDb("create-bank-account", {
    type: "devizni",
    currency: "EUR",
    bank: "Erste Bank",
    iban: "RS35265100000000123456",
  }) as { id: string };
  e2eDb("create-bank-account", { type: "RSD", currency: "RSD", bank: "Erste Bank", number: "160000001234567892", isDefault: true });

  await page.goto("/mejlovi-banke/prodaj-devize");
  const desktop = page.getByTestId("prodaja-devize-desktop");
  await expect(desktop.getByText(/EUR — Devizni račun/)).toBeVisible();

  const iznosInput = desktop.locator("input:not([type='checkbox'])").nth(0);
  await iznosInput.fill("500,00");

  const adresaInput = desktop.locator("input:not([type='checkbox'])").nth(1);
  await expect(desktop.getByText("Još nemam adresu za zahteve o prodaji deviza. Upiši je jednom, pamtim je.")).toBeVisible();
  await expect(desktop.getByRole("button", { name: "Pošalji banci" })).toBeDisabled();
  await adresaInput.fill("devizno@erstebank.rs");

  await desktop.getByRole("button", { name: "Pošalji banci" }).click();
  const potvrda = page.getByTestId("prodaja-potvrda-desktop");
  await expect(potvrda).toBeVisible();
  await expect(potvrda.getByText("Zahtev za prodaju deviza je poslat banci")).toBeVisible();
  await expect(potvrda.getByText("500,00 EUR", { exact: false })).toBeVisible();
  await expect(potvrda.getByText("Poslato na devizno@erstebank.rs")).toBeVisible();

  const { broj } = e2eDb("count-fx-prodaja", { izvor: "samostalno" }) as { broj: number };
  expect(broj).toBe(1);

  const racunPosle = e2eDb("get-bank-account", { id: racunId }) as { zapamcenaAdresaZaProdajuDeviza: string | null };
  expect(racunPosle.zapamcenaAdresaZaProdajuDeviza).toBe("devizno@erstebank.rs");

  // Drugi put - ista adresa je sad PREDLOŽENA (zapamćena sa samog računa, prodaja-deviza-db.ts
  // "predlozenaAdresa" ne razlikuje izvor u UI tekstu - "Adresa iz mejla banke." je opšta poruka "imamo
  // predlog, nisi ti upisao" za OBA izvora), bez upozorenja "još nemam adresu".
  await page.goto("/mejlovi-banke/prodaj-devize");
  const desktop2 = page.getByTestId("prodaja-devize-desktop");
  await expect(desktop2.getByText("Adresa iz mejla banke.")).toBeVisible();
  const adresaInput2 = desktop2.locator("input:not([type='checkbox'])").nth(1);
  await expect(adresaInput2).toHaveValue("devizno@erstebank.rs");
  await expect(desktop2.getByText("Još nemam adresu", { exact: false })).toHaveCount(0);
});

test("dva devizna računa (EUR/USD) - promena računa menja predloženu adresu NEZAVISNO (adresa iz POSLEDNJEG mejla TE banke)", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("create-bank-account", { type: "devizni", currency: "EUR", bank: "Erste Bank", iban: "RS35265100000000123456" });
  e2eDb("create-bank-account", { type: "devizni", currency: "USD", bank: "Unicredit Bank", iban: "RS35170000000000654321" });
  e2eDb("create-bank-account", { type: "RSD", currency: "RSD", bank: "Erste Bank", number: "160000001234567892", isDefault: true });
  e2eDb("create-bank-email", {
    subject: "Priliv EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 10_000,
    currency: "EUR",
    senderName: "Erste Bank",
    replyTo: "eur.devize@erstebank.rs",
    status: "poslato_banci",
  });
  e2eDb("create-bank-email", {
    subject: "Priliv USD",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 20_000,
    currency: "USD",
    senderName: "Unicredit Bank",
    replyTo: "usd.devize@unicreditbank.rs",
    status: "poslato_banci",
  });

  await page.goto("/mejlovi-banke/prodaj-devize");
  const desktop = page.getByTestId("prodaja-devize-desktop");
  const adresaInput = desktop.locator("input:not([type='checkbox'])").nth(1);
  await expect(adresaInput).toHaveValue("eur.devize@erstebank.rs"); // EUR račun je podrazumevano izabran (prvi)

  await desktop.getByText(/USD — Devizni račun/).click();
  await expect(adresaInput).toHaveValue("usd.devize@unicreditbank.rs");

  await desktop.getByText(/EUR — Devizni račun/).click();
  await expect(adresaInput).toHaveValue("eur.devize@erstebank.rs"); // nazad, NIJE "procurela" USD adresa
});

test("'Pošalji kopiju i meni' je podrazumevano štriklirano i može se isključiti", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("create-bank-account", { type: "devizni", currency: "EUR", bank: "Erste Bank", iban: "RS35265100000000123456" });
  e2eDb("create-bank-account", { type: "RSD", currency: "RSD", bank: "Erste Bank", number: "160000001234567892", isDefault: true });

  await page.goto("/mejlovi-banke/prodaj-devize");
  const desktop = page.getByTestId("prodaja-devize-desktop");
  const kvacica = desktop.getByRole("checkbox");
  await expect(kvacica).toBeChecked();
  await kvacica.uncheck();
  await expect(kvacica).not.toBeChecked();
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("pun tok (USD) na telefonu", async ({ page }) => {
    ociscenaBaza();
    e2eDb("set-potpis");
    e2eDb("set-telefon");
    e2eDb("create-bank-account", { type: "devizni", currency: "USD", bank: "Unicredit Bank", iban: "RS35170000000000654321" });
    e2eDb("create-bank-account", { type: "RSD", currency: "RSD", bank: "Erste Bank", number: "160000001234567892", isDefault: true });

    await page.goto("/mejlovi-banke/prodaj-devize");
    const telefon = page.getByTestId("prodaja-devize-telefon");
    const iznosInput = telefon.locator("input:not([type='checkbox'])").nth(0);
    await iznosInput.fill("300,00");
    const adresaInput = telefon.locator("input:not([type='checkbox'])").nth(1);
    await adresaInput.fill("devize@unicreditbank.rs");

    await telefon.getByRole("button", { name: "Pošalji banci" }).click();
    const potvrda = page.getByTestId("prodaja-potvrda-telefon");
    await expect(potvrda).toBeVisible();
    await expect(potvrda.getByText("300,00 USD", { exact: false })).toBeVisible();

    // "Prodaj još" (Mb28) vraća na praznu formu.
    await potvrda.getByRole("button", { name: "Prodaj još" }).click();
    await expect(page.getByTestId("prodaja-devize-telefon")).toBeVisible();
  });
});
