// Nova faktura: čuvanje nacrta, validacija, numeracija N/GG-M (zadatak tačka 4).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

// PAD-TEST (popravka dugmeta "Sačuvaj nacrt" na formi) - pre popravke dugme na formi SAČUVA nacrt
// (server-akcija radi), ali ne preusmerava nigde (za razliku od istog dugmeta na koraku pregleda, koje
// preusmerava na /fakture) - korisnik ostaje na istoj strani i izgleda da se ništa nije desilo.
test("klik na 'Sačuvaj nacrt' SA FORME preusmerava na listu faktura, nacrt je tamo sa statusom 'Nacrt'", async ({ page }) => {
  await page.goto("/fakture/nova");
  await page.getByRole("button", { name: "Izaberi klijenta" }).click();
  await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();
  await page.getByPlaceholder("Opis stavke").fill("E2E dugme Sačuvaj nacrt");
  await page.getByPlaceholder("Upiši iznos").fill("200");

  await page.getByRole("button", { name: "Sačuvaj nacrt" }).first().click();

  // Pre popravke: ovde se NE DEŠAVA ništa - dugme na formi sačuva nacrt ali ne preusmerava, pa
  // waitForURL ovde istekne (timeout) i test padne, iako je nacrt u bazi.
  await page.waitForURL("**/fakture");

  await page.getByRole("button", { name: /Nacrti/ }).click();
  const red = page.getByRole("row", { name: /Acme Inc\./ }).first();
  await expect(red).toContainText("Nacrt");
});

// Isto dugme, scenario bez ijedne stavke (samo klijent izabran) - Dinarska Firma (E2E), ne Acme, da ne
// bude dvosmisleno sa drugim nacrtima za Acme napravljenim u ovom fajlu.
test("klik na 'Sačuvaj nacrt' SA FORME sa samo klijentom (bez stavki) preusmerava, nacrt je u listi sa statusom 'Nacrt'", async ({ page }) => {
  await page.goto("/fakture/nova");
  await page.getByRole("button", { name: "Izaberi klijenta" }).click();
  await page.getByRole("button", { name: /Dinarska Firma \(E2E\)/ }).click();

  await page.getByRole("button", { name: "Sačuvaj nacrt" }).first().click();
  await page.waitForURL("**/fakture");

  await page.getByRole("button", { name: /Nacrti/ }).click();
  const red = page.getByRole("row", { name: /Dinarska Firma/ }).first();
  await expect(red).toContainText("Nacrt");
});

// Postojeći tok (otvori nacrt, izmeni, pošalji) ne sme da se pokvari popravkom dugmeta - obilazi ceo put
// od čuvanja (dugme na formi) do slanja (zadatak tačka 4).
test("nacrt sačuvan dugmetom sa forme se kasnije otvara, menja i uspešno šalje", async ({ page }) => {
  await page.goto("/fakture/nova");
  await page.getByRole("button", { name: "Izaberi klijenta" }).click();
  await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();
  await page.getByPlaceholder("Opis stavke").fill("E2E nacrt za izmenu");
  await page.getByPlaceholder("Upiši iznos").fill("300");
  await page.getByRole("button", { name: "Sačuvaj nacrt" }).first().click();
  await page.waitForURL("**/fakture");

  // Nalaz BAŠ ovog nacrta preko opisa stavke (umesto "prvi red za Acme Inc." u listi) - stariji testovi u
  // ovom fajlu takođe prave nacrte za istog klijenta (deljena probna firma), pa "prvi red" ne bi pouzdano
  // bio OVAJ nacrt.
  let faktura = e2eDb("find-draft-invoice-by-item-desc", { desc: "E2E nacrt za izmenu" });
  await page.goto(`/fakture/izmeni/${faktura.id}`);

  await expect(page.getByPlaceholder("Opis stavke")).toHaveValue("E2E nacrt za izmenu");
  await page.getByPlaceholder("Opis stavke").fill("E2E nacrt izmenjen");

  // Ponovo čuvanje dugmetom - mora i dalje da preusmeri (ista popravka važi i za IZMENU postojećeg
  // nacrta, ne samo za novu fakturu).
  await page.getByRole("button", { name: "Sačuvaj nacrt" }).first().click();
  await page.waitForURL("**/fakture");

  faktura = e2eDb("find-draft-invoice-by-item-desc", { desc: "E2E nacrt izmenjen" });
  await page.goto(`/fakture/izmeni/${faktura.id}`);
  await expect(page.getByPlaceholder("Opis stavke")).toHaveValue("E2E nacrt izmenjen");

  await page.getByRole("button", { name: "Pregledaj i pošalji" }).first().click();
  await page.getByRole("button", { name: "Pošalji fakturu" }).click();
  await expect(page.getByText(/je poslata/)).toBeVisible({ timeout: 10_000 });

  const broj = (await page.getByText(/Faktura .+ je poslata/).textContent())!.match(/Faktura (.+) je poslata/)![1];
  const poslataFaktura = e2eDb("invoice-by-number", { number: broj });
  expect(poslataFaktura.status).toBe("poslata");
});

test.describe("Telefon (375px)", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("dugme 'Sačuvaj nacrt' na formi radi isto i na telefonu", async ({ page }) => {
    await page.goto("/fakture/nova");
    await page.getByRole("button", { name: "Izaberi klijenta" }).click();
    await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();
    await page.getByPlaceholder("Opis stavke").fill("E2E telefon Sačuvaj nacrt");
    await page.getByPlaceholder("Upiši iznos").fill("250");

    await page.getByRole("button", { name: "Sačuvaj nacrt" }).first().click();
    await page.waitForURL("**/fakture");
  });
});

test("nacrt sa samo klijentom (bez stavki) se čuva bez validacije", async ({ page }) => {
  // Potpuno prazna forma se NAMERNO ne čuva kao nacrt (InvoiceEditor.tsx: "Prazna forma koju korisnik
  // zatvori ne ostavlja nacrt"). Server (sacuvajNacrtAction) zahteva klijenta da bi SAČUVAO nacrt - zato
  // ovaj test koristi klijenta (stvarno obavezno polje za nacrt), ne samo stavku (vidi test ispod za
  // slučaj "stavka bez klijenta", koji sada prikazuje poruku umesto da tiho ne uspe).
  //
  // Namerno NE klikće na dugme "Sačuvaj nacrt" (ono sad preusmerava na /fakture posle popravke) - ovaj
  // test proverava da nacrt BEZ stavki ne izaziva grešku validacije, što automatsko čuvanje proverava
  // nezavisno od dugmeta (dugme ima svoj pad-test iznad).
  await page.goto("/fakture/nova");
  await expect(page.getByText("nije sačuvano")).toBeVisible();

  await page.getByRole("button", { name: "Izaberi klijenta" }).click();
  await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();

  await expect(page.getByText(/sačuvano u \d/)).toBeVisible({ timeout: 10_000 });
});

test("stavka bez klijenta: poruka ispod polja 'Klijent' kad automatsko čuvanje ne uspe, nestaje kad se klijent izabere", async ({ page }) => {
  await page.goto("/fakture/nova");
  await page.getByPlaceholder("Opis stavke").fill("E2E stavka bez klijenta");

  // Automatsko čuvanje (2s posle poslednje izmene) pokuša i ne uspe bez klijenta - poruka se pojavljuje
  // ispod polja "Klijent", forma i dalje pokazuje "nije sačuvano" (bez ovoga bi zauvek ostalo bez objašnjenja).
  await expect(page.getByText("Izaberi klijenta da bi se nacrt sačuvao.")).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("nije sačuvano")).toBeVisible();

  await page.getByRole("button", { name: "Izaberi klijenta" }).click();
  await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();

  // Poruka nestaje čim je klijent izabran, i nacrt se zatim uspešno čuva (klijent je sad postavljen).
  await expect(page.getByText("Izaberi klijenta da bi se nacrt sačuvao.")).not.toBeVisible();
  await expect(page.getByText(/sačuvano u \d/)).toBeVisible({ timeout: 10_000 });
});

test("'Pregledaj i pošalji' bez klijenta i stavki prikazuje greške, ne nastavlja na slanje", async ({ page }) => {
  await page.goto("/fakture/nova");
  await page.getByRole("button", { name: "Pregledaj i pošalji" }).first().click();

  await expect(page.getByText("Izaberi klijenta kome šalješ fakturu.")).toBeVisible();
  await expect(page.getByText("Upiši opis stavke i iznos veći od 0.")).toBeVisible();
});

test("faktura sa klijentom i stavkom dobija broj u obliku N/GG-M pri čuvanju", async ({ page }) => {
  // Namerno NE klikće na dugme "Sačuvaj nacrt" (ono sad preusmerava na /fakture posle popravke, pa bi
  // odmah napustilo stranu pre provere polja "Broj" ispod) - oslanja se na automatsko čuvanje, isto kao
  // test iznad.
  await page.goto("/fakture/nova");
  await page.getByRole("button", { name: "Izaberi klijenta" }).click();
  await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();

  await page.getByPlaceholder("Opis stavke").fill("E2E usluga");
  await page.getByPlaceholder("Upiši iznos").fill("150");

  await expect(page.getByText(/sačuvano u \d/)).toBeVisible({ timeout: 10_000 });

  // Broj fakture nema label/data-testid - polje je u omotu sa natpisom "Broj" (span, ne label - zato ne
  // radi getByLabel). getByText(exact:true) je TAČAN tekst (ne i "Poziv na broj", koje postoji niže na formi).
  const brojPolje = page
    .locator('[class*="poljeOmot"]')
    .filter({ has: page.getByText("Broj", { exact: true }) })
    .locator("input");
  await expect(brojPolje).toHaveValue(/^\d+\/\d{2}-(1[0-2]|[1-9])$/);
});
