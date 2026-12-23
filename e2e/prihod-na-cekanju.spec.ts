// "Prihod na čekanju" (zadatak): tri režima upisa prihoda za devizne fakture (rucno/na_cekanju/odmah),
// potvrda uplate iz Početne/zvona/Knjige prihoda (ista deljena komponenta PotvrdiUplataDialog), limit se
// menja TEK posle potvrde, i podešavanje "Kada se prihod upisuje" (Podešavanja > Računi).
//
// Valuta GBP je namerno korišćena za scenarije koji TRAŽE kurs (seed-exchange-rate + potvrda) - ista
// REZERVISANA valuta kao e2e/kursevi-9h.spec.ts (videti komentar "kursevi-cisti" u scripts/e2e-db.ts:
// GBP/CHF su rezervisane baš da seed-exchange-rate ovde nikad ne kolidira sa kursom koji neki drugi
// spec fajl očekuje za EUR na isti datum). Scenario koji šalje fakturu kroz STVARNI UI tok (bez potvrde,
// bez potrebe za kursom) koristi EUR kao i ostatak paketa (invoice-send.spec.ts).
//
// Čišćenje: "delete-prihod-na-cekanju-podaci" briše SVE fakture/prihode/obaveštenja koje ovaj fajl pravi
// (prepoznaju se po markeru stavke fakture "E2E Na čekanju" - videti scripts/e2e-db.ts), i vraća
// prihodUpisivanjeMode na podrazumevano "na_cekanju" - i u beforeAll i u afterAll, da ponovljeno
// pokretanje ili drugi spec fajlovi ne nasleđuju stanje iz prethodnog pokretanja.
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function danasIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function ociscenaBaza() {
  e2eDb("delete-prihod-na-cekanju-podaci");
  e2eDb("kursevi-cisti");
  e2eDb("set-prihod-upisivanje-mode", { mode: "na_cekanju" });
}

test.beforeAll(() => {
  ociscenaBaza();
});
test.afterAll(() => {
  ociscenaBaza();
});

async function otvoriZvonce(page: Page) {
  await page.getByRole("button", { name: "Obaveštenja" }).click();
  const dialog = page.getByRole("dialog", { name: "Obaveštenja" });
  await expect(dialog).toBeVisible();
  return dialog;
}

// Čita SAMO broj i procenat limita (ne ceo tekst kartice) - "Na čekanju X €, nije uračunato u limit"
// (zadatak tačka 5) je JEDNA promenljiva linija koja sabira SVE čekajuće prihode cele probne firme
// (ne samo one koje OVAJ test napravi - deljena baza sa desetinama drugih spec fajlova), pa bi poređenje
// celog teksta kartice lažno palo kad neki drugi, ranije pokrenut spec fajl (npr. invoice-send.spec.ts,
// koji takođe šalje devizne fakture kroz stvarni UI) ostavi SVOJ, nepovezan "na čekanju" prihod za isti
// period (nalazeno uživo pri punom paketu - videti izveštaj). Broj/procenat limita se NE menjaju time
// (izracunajPausalniLimit ih ispravno isključuje), zato je poređenje baš na njih, ne na ceo tekst.
async function procitajUkupnoLimita(page: Page): Promise<string> {
  await page.goto("/knjiga-prihoda");
  const broj = page.getByTestId("limit-broj");
  const procenatTekst = page.getByTestId("limit-procenat-tekst");
  await expect(broj).toBeVisible();
  return `${await broj.textContent()}|${await procenatTekst.textContent()}`;
}

test.describe("Režim 'na_cekanju' (podrazumevano): slanje devizne fakture kroz stvarni UI", () => {
  test.beforeAll(() => {
    e2eDb("set-prihod-upisivanje-mode", { mode: "na_cekanju" });
  });
  test.afterAll(() => {
    ociscenaBaza();
  });

  test("poslata faktura dobija prihod 'Na čekanju' - ne ulazi u glavnu tabelu ni u limit", async ({
    page,
  }) => {
    const OPIS = "E2E Na čekanju - slanje";
    await page.goto("/fakture/nova");
    await page.getByRole("button", { name: "Izaberi klijenta" }).click();
    await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();
    await page.getByPlaceholder("Opis stavke").fill(OPIS);
    await page.getByPlaceholder("Upiši iznos").fill("500");
    await page.getByRole("button", { name: "Pregledaj i pošalji" }).first().click();
    await page.getByRole("button", { name: "Pošalji fakturu" }).click();
    await expect(page.getByText(/je poslata/)).toBeVisible({ timeout: 10_000 });

    await page.goto("/knjiga-prihoda");
    await expect(page.getByTestId("na-cekanju-kartica")).toBeVisible();
    const kartica = page.getByTestId("na-cekanju-kartica");
    // Kartica je UVEK dva potpuna bloka u DOM-u (desktop tabela + mobilna lista, isti obrazac kao
    // Zvonce.tsx - CSS media upit bira koji se prikazuje) - zato "toContainText" na JEDNOJ (testid)
    // kartici (čita ceo tekst, ne traži TAČNO JEDAN podnode) umesto "getByText(...).toBeVisible()"
    // (koje bi palo na "strict mode violation", pošto tekst postoji dvaput).
    await expect(kartica).toContainText(/Acme Inc\. \(E2E\)/);
    await expect(page.getByText(/Na čekanju .+, nije uračunato u limit/)).toBeVisible();

    // Provera direktno na BAZI preko jedinstvenog markera u opisu stavke (ne poređenje agregatnih
    // brojeva na stranici pre/posle) - "Acme Inc. (E2E)" je DELJEN klijent koji koriste desetine drugih
    // e2e fajlova (videti komentar u e2e/tamna-tema-boje.spec.ts), pa agregatni zbir limita UVEK zavisi
    // i od njihovih podataka, ne samo od OVOG prihoda - precizna provera je da TAČNO OVAJ prihod ima
    // status "na_cekanju" i amountRsd=null, što je ono što zadatak tačka 1b stvarno traži.
    const prihod = e2eDb("get-income-po-opisu-stavke", { opisStavke: OPIS });
    expect(prihod.status).toBe("na_cekanju");
    expect(prihod.amountRsd).toBeNull();
  });
});

test.describe("Potvrda iz tri mesta (Početna/zvonce/Knjiga prihoda) - ista deljena komponenta", () => {
  let incomeId: string;
  const ISSUE_ISO = danasIso();

  test.beforeAll(() => {
    ociscenaBaza();
    const rezultat = e2eDb("create-income-na-cekanju", {
      klijent: "Acme",
      valuta: "GBP",
      cenaPara: 120000,
      issueDateIso: ISSUE_ISO,
      dueDays: 0,
    });
    incomeId = rezultat.incomeId;
    e2eDb("seed-exchange-rate", { rateDate: ISSUE_ISO, currency: "GBP", rate: 150 });
    // "Šta čeka tebe" (Sadrzaj.tsx) se NE prikazuje dok je "Počni ovde" aktivno (prikaziPocniOvde) - treba
    // bar JEDAN mejl banke ikad primljen, da "samoResenje" (nedostaje samo poreski rok) bude tačno (isti
    // uslov koji e2e/pocetna.spec.ts već koristi - "create-invoice-poslata" tamo iznad). Faktura za
    // "imaFakturu" već postoji preko "create-income-na-cekanju" (pravi stvarnu poslatu fakturu).
    e2eDb("create-bank-email", { subject: "Izvod", receivedAt: new Date().toISOString(), status: "ignorisano" });
  });
  test.afterAll(() => {
    e2eDb("mejlovi-cisti");
    ociscenaBaza();
  });

  test("Početna: stavka 'Da li je stigla uplata?' u 'Šta čeka tebe' otvara dijalog", async ({ page }) => {
    await page.goto("/pocetna");
    const kartica = page.getByTestId("ceka-tebe-kartica");
    await expect(kartica).toBeVisible();
    const red = kartica.getByTestId("ceka-red").filter({ hasText: "Da li je stigla uplata?" });
    await expect(red).toBeVisible();
    await expect(red).toContainText(/Acme Inc\. \(E2E\)/);

    await red.getByText("Potvrdi").click();
    const dijalog = page.getByRole("dialog", { name: "Stigla je uplata?" });
    await expect(dijalog).toBeVisible();
    await expect(dijalog.getByText(/Acme Inc\. \(E2E\)/)).toBeVisible();
    await page.getByRole("button", { name: "Još nije stigla" }).click();
    await expect(dijalog).toHaveCount(0);
  });

  test("zvonce: 'Da li je stigla uplata?' sa dugmetom 'Potvrdi' otvara isti dijalog", async ({ page }) => {
    await page.goto("/pocetna");
    const panel = await otvoriZvonce(page);
    await expect(panel.getByText("Da li je stigla uplata?")).toBeVisible();

    await panel.getByRole("button", { name: "Potvrdi" }).click();
    const dijalog = page.getByRole("dialog", { name: "Stigla je uplata?" });
    await expect(dijalog).toBeVisible();
    await expect(dijalog.getByText(/Acme Inc\. \(E2E\)/)).toBeVisible();
    await page.getByRole("button", { name: "Još nije stigla" }).click();
    await expect(dijalog).toHaveCount(0);
  });

  test("Knjiga prihoda: red u kartici 'Na čekanju' otvara isti dijalog, i 'Potvrdi uplatu' stvarno potvrđuje", async ({
    page,
  }) => {
    const limitPre = await procitajUkupnoLimita(page);

    const kartica = page.getByTestId("na-cekanju-kartica");
    await expect(kartica).toBeVisible();
    // Kartica je uvek DVA potpuna bloka u DOM-u (desktop tabela + mobilna lista, CSS bira koji se
    // prikazuje) - ":visible" (Playwright CSS proširenje) pogađa tačno onaj koji je stvarno vidljiv na
    // trenutnoj širini prozora, za razliku od "getByText(...).toBeVisible()" (strict mode violation,
    // pošto tekst/dugme postoje dvaput) ili ".first()" (zavisi od redosleda u markupu, ne od širine).
    await expect(kartica).toContainText(/Acme Inc\. \(E2E\)/);
    await kartica.locator('button:visible:has-text("Potvrdi")').click();

    const dijalog = page.getByRole("dialog", { name: "Stigla je uplata?" });
    await expect(dijalog).toBeVisible();
    await expect(dijalog.getByText(/Acme Inc\. \(E2E\)/)).toBeVisible();
    await expect(dijalog.getByText(/Posle potvrde do limita ostaje/)).toBeVisible();

    await dijalog.getByRole("button", { name: "Potvrdi uplatu" }).click();
    await expect(dijalog).toHaveCount(0, { timeout: 10_000 });

    // Red nestaje iz "Na čekanju" (ili cela kartica, ako je to bila jedina stavka).
    await expect(page.getByTestId("na-cekanju-kartica")).toHaveCount(0);

    const limitPosle = await procitajUkupnoLimita(page);
    expect(limitPosle).not.toBe(limitPre);

    const prihod = e2eDb("get-income", { id: incomeId });
    expect(prihod.status).toBe("potvrdjen");
    expect(prihod.amountRsd).not.toBeNull();
  });

  test("posle potvrde: stavka na Početnoj i u zvonu nestaje (dugme), obaveštenje ostaje u istoriji bez akcije", async ({
    page,
  }) => {
    await page.goto("/pocetna");
    const kartica = page.getByTestId("ceka-tebe-kartica");
    await expect(kartica.getByTestId("ceka-red").filter({ hasText: "Da li je stigla uplata?" })).toHaveCount(0);

    const panel = await otvoriZvonce(page);
    const stavkaZvonca = panel.getByText("Da li je stigla uplata?");
    if ((await stavkaZvonca.count()) > 0) {
      // Obaveštenje može ostati vidljivo u istoriji (zadatak: "obaveštenje ostaje, dugme nestaje") - bitno
      // je da dugme "Potvrdi" više ne postoji UZ taj red.
      await expect(panel.getByRole("button", { name: "Potvrdi" })).toHaveCount(0);
    }
  });
});

test.describe("Režim 'odmah kao plaćeno'", () => {
  test.beforeAll(() => {
    ociscenaBaza();
    e2eDb("set-prihod-upisivanje-mode", { mode: "odmah" });
    // Kurs za EUR na DANAŠNJI dan - bez ovoga "odmah" i dalje upisuje prihod kao "potvrdjen" (ispravno),
    // ali amountRsd ostaje null kad NBS/keš nemaju kurs za taj dan (vikend, praznik, ili samo nema keš) -
    // ISTA posledica kao svaki devizni prihod bez kursa (postojeće, nepromenjeno ponašanje - prihod.ts/
    // izracunajPausalniLimit filtrira "iznosRsd != null"), ne nova greška. Seed ovde čini test
    // deterministički, bez oslanjanja na pravu mrežu/NBS. EUR nije "rezervisana" valuta (GBP/CHF jesu,
    // videti kursevi-cisti), ali datum je "danas" - nijedan drugi spec fajl ne seeduje kurs za "danas".
    e2eDb("seed-exchange-rate", { rateDate: danasIso(), currency: "EUR", rate: 117 });
  });
  test.afterAll(() => {
    ociscenaBaza();
  });

  test("poslata faktura odmah ulazi u knjigu prihoda i u limit, bez kartice 'Na čekanju'", async ({
    page,
  }) => {
    const limitPre = await procitajUkupnoLimita(page);

    await page.goto("/fakture/nova");
    await page.getByRole("button", { name: "Izaberi klijenta" }).click();
    await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();
    await page.getByPlaceholder("Opis stavke").fill("E2E Na čekanju - odmah");
    await page.getByPlaceholder("Upiši iznos").fill("300");
    await page.getByRole("button", { name: "Pregledaj i pošalji" }).first().click();
    await page.getByRole("button", { name: "Pošalji fakturu" }).click();
    await expect(page.getByText(/je poslata/)).toBeVisible({ timeout: 10_000 });

    await page.goto("/knjiga-prihoda");
    await expect(page.getByTestId("na-cekanju-kartica")).toHaveCount(0);

    const limitPosle = await procitajUkupnoLimita(page);
    expect(limitPosle).not.toBe(limitPre);
  });
});

test.describe("Režim 'ručno' (postojeće ponašanje nepromenjeno)", () => {
  test.beforeAll(() => {
    ociscenaBaza();
    e2eDb("set-prihod-upisivanje-mode", { mode: "rucno" });
  });
  test.afterAll(() => {
    ociscenaBaza();
  });

  test("poslata faktura ne pravi nikakav prihod automatski", async ({ page }) => {
    await page.goto("/fakture/nova");
    await page.getByRole("button", { name: "Izaberi klijenta" }).click();
    await page.getByRole("button", { name: /Acme Inc\. \(E2E\)/ }).click();
    await page.getByPlaceholder("Opis stavke").fill("E2E Na čekanju - rucno");
    await page.getByPlaceholder("Upiši iznos").fill("150");
    await page.getByRole("button", { name: "Pregledaj i pošalji" }).first().click();
    await page.getByRole("button", { name: "Pošalji fakturu" }).click();
    await expect(page.getByText(/je poslata/)).toBeVisible({ timeout: 10_000 });

    await page.goto("/knjiga-prihoda");
    await expect(page.getByTestId("na-cekanju-kartica")).toHaveCount(0);
  });
});

test.describe("Podešavanja > Računi: 'Kada se prihod upisuje'", () => {
  test.beforeAll(() => {
    e2eDb("set-prihod-upisivanje-mode", { mode: "na_cekanju" });
  });
  test.afterAll(() => {
    ociscenaBaza();
  });

  test("tri opcije sa tekstom iz frejma, čuvanje izbora preživljava osvežavanje stranice", async ({
    page,
  }) => {
    await page.goto("/podesavanja/racuni");
    const kartica = page.getByTestId("kada-se-prihod-upisuje-kartica");
    await expect(kartica).toBeVisible();

    await expect(kartica.getByText("Prihod upisuješ sam, kad uplata stigne.")).toBeVisible();
    await expect(kartica.getByText("Preporučeno")).toBeVisible();
    await expect(
      kartica.getByText(/Kad pošalješ fakturu, prihod se upisuje kao „Na čekanju“\. U limit ulazi tek/),
    ).toBeVisible();
    await expect(kartica.getByText("Prihod ulazi u knjigu prihoda i u limit čim pošalješ fakturu.")).toBeVisible();
    await expect(
      kartica.getByText(/Ako uplata ne stigne, prihod ostaje upisan i računa se u limit/),
    ).toBeVisible();

    const opcijaOdmah = page.getByTestId("prihod-upisivanje-odmah");
    await opcijaOdmah.click();
    await page.getByTestId("sacuvaj-prihod-upisivanje").click();
    await expect(page.getByText("Sačuvano.")).toBeVisible();

    await page.reload();
    const opcijaOdmahInput = page.getByTestId("prihod-upisivanje-odmah").locator('input[type="radio"]');
    await expect(opcijaOdmahInput).toBeChecked();
  });
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "320", width: 320, height: 800 },
    { naziv: "365", width: 365, height: 800 },
    { naziv: "375", width: 375, height: 800 },
  ] as const) {
    test(`${tema}/${sirina.naziv}px: dijalog, kartica 'Na čekanju' i podešavanje bez horizontalnog skrola`, async ({
      page,
    }) => {
      ociscenaBaza();
      const issueIso = danasIso();
      e2eDb("create-income-na-cekanju", {
        klijent: "Acme",
        valuta: "GBP",
        cenaPara: 80000,
        issueDateIso: issueIso,
        dueDays: 0,
      });

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });

      await page.goto("/knjiga-prihoda");
      await expect(page.getByTestId("na-cekanju-kartica")).toBeVisible();
      let skrol = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol.skrol).toBeLessThanOrEqual(skrol.klijent + 1);

      // ":visible" (ne ".first()") - na 320/365/375px je VIDLJIVA mobilna lista, ne desktop tabela
      // (koja je prva u markupu, ali display:none na ovim širinama).
      await page.getByTestId("na-cekanju-kartica").locator('button:visible:has-text("Potvrdi")').click();
      const dijalog = page.getByRole("dialog", { name: "Stigla je uplata?" });
      await expect(dijalog).toBeVisible();
      skrol = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol.skrol).toBeLessThanOrEqual(skrol.klijent + 1);
      await page.getByRole("button", { name: "Još nije stigla" }).click();

      await page.goto("/podesavanja/racuni");
      await expect(page.getByTestId("kada-se-prihod-upisuje-kartica")).toBeVisible();
      skrol = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol.skrol).toBeLessThanOrEqual(skrol.klijent + 1);

      e2eDb("delete-prihod-na-cekanju-podaci");
    });
  }
}
