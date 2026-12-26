// AI knjigovođa, Korak 3 od 3 (ekran) - lažan režim (FAKE_AI_KNJIGOVODJA=1, postavljeno u
// scripts/e2e-server.ts): "limit" u poruci zove PRAVI alat limit_pausalca (prava baza, bez mrežnog poziva
// ka Anthropic-u), "sporo" veštački kasni 1.5s, "formatiranje" vraća fiksan odgovor sa markdownom
// (**podebljano**, lista - vidi ai-knjigovodja.ts) - koriste se SAMO ovde. Serial mode (isti princip kao
// ostali stateful spec fajlovi) - testovi "slanje poruke" do "brisanje" grade jedan na drugom (nov
// razgovor -> istorija -> brisanje), poslednji test (429) MORA biti poslednji u fajlu (zasićuje
// 10-minutni limit za ceo fajl). Čisti SVE razgovore probne firme na kraju (afterAll) i na početku
// (beforeAll, odbrana ako je prethodno pokretanje prekinuto pre afterAll), kao i posle testova klika na
// predlog i markdown formatiranja (sredina fajla, ispravka).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  e2eDb("delete-ai-conversations");
});
test.afterAll(() => {
  e2eDb("delete-ai-conversations");
});

test("prazno stanje - bez razgovora, bez slanja", async ({ page }) => {
  await page.goto("/ai");
  await expect(page.getByRole("heading", { name: "Kako mogu da pomognem?" })).toBeVisible();
  await expect(page.getByText("Pitaj me o fakturama, porezu, deviznim prilivima ili mejlovima banke.")).toBeVisible();
  // Bez ijednog razgovora nema ni kolone "Razgovori" ni dugmeta u zaglavlju (frejm Ai1/Ai2).
  await expect(page.getByTestId("ai-razgovori-desktop")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Novi razgovor" })).toHaveCount(0);
  // Dugme za slanje je UVEK primarne boje (zadatak, ispravka) - samo prazan unos se ne šalje.
  await expect(page.getByTestId("ai-unos")).toBeEnabled();
  await expect(page.getByTestId("ai-posalji")).toBeEnabled();
  await page.getByTestId("ai-posalji").click();
  await expect(page.getByRole("heading", { name: "Kako mogu da pomognem?" })).toBeVisible();
});

test("prazno stanje - klik na predlog šalje to pitanje", async ({ page }) => {
  await page.goto("/ai");
  await page.getByRole("button", { name: "Šta da uradim sa deviznim prilivom?" }).click();
  await expect(page.getByTestId("ai-poruke").getByText("Šta da uradim sa deviznim prilivom?")).toBeVisible();
  await expect(page.getByTestId("ai-poruke").getByText(/lažnog režima/)).toBeVisible();
  // Vraća stanje na prazno (bez razgovora) za sledeći test, koji gradi SVOJ prvi razgovor.
  e2eDb("delete-ai-conversations");
});

test("markdown u odgovoru (**podebljano**, lista) prikazan formatirano, bez sirovih zvezdica", async ({ page }) => {
  await page.goto("/ai");
  await page.getByTestId("ai-unos").fill("pitanje za formatiranje odgovora");
  await page.getByTestId("ai-posalji").click();

  const poruke = page.getByTestId("ai-poruke");
  await expect(poruke.locator("strong", { hasText: "podebljano" })).toBeVisible();
  await expect(poruke.locator("li", { hasText: "Prva stavka" })).toBeVisible();
  await expect(poruke.locator("li", { hasText: "Druga stavka" })).toBeVisible();

  const sadrzaj = await poruke.textContent();
  expect(sadrzaj).not.toContain("**");

  // Vraća stanje na prazno za sledeći test, koji gradi SVOJ prvi razgovor.
  e2eDb("delete-ai-conversations");
});

let prviRazgovorUrl = "";

test("slanje poruke - nov razgovor, postepen odgovor sa oznakom alata", async ({ page }) => {
  await page.goto("/ai");
  await page.getByTestId("ai-unos").fill("Koliko mi je ostalo do limita za paušalce?");
  await page.getByTestId("ai-posalji").click();

  // Polje i dugme su onemogućeni dok traje odgovor (zadatak tačka 3) - lažan režim je brz, ali ova
  // provera ne čeka ništa (odmah posle klika), zato nije flaky.
  await expect(page.getByTestId("ai-unos")).toBeDisabled();

  await expect(page.getByTestId("ai-poruke").getByText("Limit za paušalce")).toBeVisible();
  await expect(page.getByTestId("ai-poruke").getByText(/lažnog režima/)).not.toBeVisible(); // ovo pitanje NIJE opšte pitanje
  await expect(page.getByTestId("ai-poruke").getByText(/Do sada si ostvario/)).toBeVisible();
  await expect(page.getByTestId("ai-unos")).toBeEnabled();

  await expect(page).toHaveURL(/\/ai\?r=.+/);
  prviRazgovorUrl = page.url();

  // Nov razgovor se pojavljuje u bočnoj listi (naslov iz prvih 60 karaktera poruke), istaknut.
  const desktop = page.getByTestId("ai-razgovori-desktop");
  const red = desktop.getByText("Koliko mi je ostalo do limita za paušalce?");
  await expect(red).toBeVisible();
});

test("otvaranje starog razgovora prikazuje istoriju bez ponovnog slanja", async ({ page }) => {
  await page.goto("/ai");
  // Razgovor iz prethodnog testa već postoji - prazno stanje (bez poruka) i dalje ima kolonu "Razgovori".
  await expect(page.getByRole("heading", { name: "Kako mogu da pomognem?" })).toBeVisible();
  await expect(page.getByTestId("ai-razgovori-desktop")).toBeVisible();

  await page.getByTestId("ai-razgovori-desktop").getByText("Koliko mi je ostalo do limita za paušalce?").click();
  await expect(page).toHaveURL(prviRazgovorUrl);

  await expect(page.getByTestId("ai-poruke").getByText("Koliko mi je ostalo do limita za paušalce?")).toBeVisible();
  await expect(page.getByTestId("ai-poruke").getByText("Limit za paušalce")).toBeVisible();
  await expect(page.getByTestId("ai-poruke").getByText(/Do sada si ostvario/)).toBeVisible();
  // Unos ostaje prazan/omogućen - istorija se čita iz baze, ne ponovnim slanjem.
  await expect(page.getByTestId("ai-unos")).toHaveValue("");
  await expect(page.getByTestId("ai-unos")).toBeEnabled();
});

test("brisanje sa potvrdom - trajno, vraća na prazno stanje", async ({ page }) => {
  await page.goto(prviRazgovorUrl);
  const desktop = page.getByTestId("ai-razgovori-desktop");
  const red = desktop.getByText("Koliko mi je ostalo do limita za paušalce?");
  await expect(red).toBeVisible();

  await desktop.getByRole("button", { name: /Obriši razgovor/ }).click();
  await expect(page.getByRole("heading", { name: /Obrisati razgovor/ })).toBeVisible();
  await page.getByRole("button", { name: "Obriši razgovor", exact: true }).click();

  await expect(page).toHaveURL(/\/ai($|\?)/);
  // Obrisan je JEDINI razgovor - prazno stanje bez ijedne kolone "Razgovori" (frejm Ai1/Ai2).
  await expect(page.getByRole("heading", { name: "Kako mogu da pomognem?" })).toBeVisible();
  await expect(page.getByTestId("ai-razgovori-desktop")).toHaveCount(0);
});

test("409 - poruka u istom razgovoru dok se obrađuje prethodna, prikazana lepo", async ({ page, browser }) => {
  await page.goto("/ai");
  await page.getByTestId("ai-unos").fill("sporo opšte pitanje");
  await page.getByTestId("ai-posalji").click();
  await expect(page).toHaveURL(/\/ai\?r=.+/);
  const url = page.url();

  const page2 = await browser.newPage({ storageState: ".playwright/storageState.json" });
  await page2.goto(url);
  await page2.getByTestId("ai-unos").fill("druga poruka dok je prva u obradi");
  await page2.getByTestId("ai-posalji").click();
  await expect(page2.getByTestId("ai-greska")).toHaveText(/se još obrađuje/);
  await expect(page2.getByTestId("ai-unos")).toBeEnabled();
  await page2.close();

  // Prva poruka (page) se na kraju ipak završava normalno (ne ostaje zaglavljena).
  await expect(page.getByTestId("ai-poruke").getByText(/lažnog režima/)).toBeVisible({ timeout: 5_000 });
});

test("telefon (365px) i tamna tema - lista razgovora preko celog ekrana, dugme brisanja vidljivo", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 365, height: 900 });
  await page.goto("/ai");

  await page.getByTestId("ai-unos").fill("limit pitanje sa telefona");
  await page.getByTestId("ai-posalji").click();
  await expect(page.getByTestId("ai-poruke").getByText(/Do sada si ostvario/)).toBeVisible();

  await page.getByTestId("ai-otvori-listu-telefon").click();
  const mobilna = page.getByTestId("ai-razgovori-telefon");
  await expect(mobilna).toBeVisible();
  await expect(mobilna.getByRole("heading", { name: "Razgovori" })).toBeVisible();
  await expect(mobilna.getByRole("link", { name: "Novi razgovor" })).toBeVisible();
  await expect(mobilna.getByText("limit pitanje sa telefona")).toBeVisible();
  const ovajRed = mobilna.locator("li", { hasText: "limit pitanje sa telefona" });
  await expect(ovajRed.getByRole("button", { name: /Obriši razgovor/ })).toBeVisible();
});

test("429 - dnevni/10-minutni limit poruka prikazan lepo, polje ponovo radi posle greške", async ({ page }) => {
  // MORA biti poslednji test u fajlu - zasićuje 10-minutni prozor (proveriOgranicenjePoruka) za ceo
  // ostatak ove e2e sesije.
  e2eDb("create-ai-messages-bulk", { broj: 20 });
  await page.goto("/ai");
  await page.getByTestId("ai-unos").fill("Ima li mesta za još jednu poruku?");
  await page.getByTestId("ai-posalji").click();

  await expect(page.getByTestId("ai-greska")).toHaveText(/Dostigao si limit od 20 poruka/);
  await expect(page.getByTestId("ai-unos")).toBeEnabled();
  await expect(page.getByTestId("ai-unos")).toHaveValue("");

  await page.getByTestId("ai-unos").fill("Nova poruka");
  await expect(page.getByTestId("ai-posalji")).toBeEnabled();
});
