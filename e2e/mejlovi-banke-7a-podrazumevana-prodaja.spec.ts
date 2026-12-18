// Mejlovi banke, Korak 9i-2 ("Šta radimo sa devizama?", Mb24-26/PhMb24-26) - izbor pri odobravanju
// devizi priliva je UVEK korisnikov, nikad uslovljen Business.fxMode/fxSellPercent (ta polja ostaju u bazi
// zbog Mb8/Mb9 ekrana, ali više ne utiču na Zahtev za prodaju deviza - videti izveštaj Koraka 9i-2).
// Ovaj fajl je zamenio stari "podrazumevana prodaja" test (receipt-time fxMode odluka, ukinuta ovim
// korakom) - integracioni test preko STVARNOG prijema (api/prijem-mejla), isti princip kao
// mejlovi-banke-dosledan-iznos.spec.ts. Firma ostaje u autoSendMode "ask" u svim scenarijima - mejl mora
// da stigne na ceka_odobrenje (Mb4), ne da se pošalje automatski.
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl, sintetickiPrilogPoznatogObavestenja } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

type Inbound = { inboundSlug: string; inboundCode: string };

async function posaljiPriliv(page: Page, subject: string, iznosTekst: string, valuta: string, posiljalac: string) {
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as Inbound;
  const odgovor = await posaljiMejl(
    page,
    inboundSlug,
    inboundCode,
    osnovnoTelo({
      subject,
      text: `E2E_MB_PRILIV:${iznosTekst}:${valuta}:${posiljalac}`,
      // Korak 9i-1: podrazumevano Reply-To ISTO kao pošiljalac (ovaj fajl ne menja "from") - adresa se čita
      // odatle kad tekst ne navodi ulogu eksplicitno.
      replyTo: "obavestenja@erstebank.rs",
      attachments: await sintetickiPrilogPoznatogObavestenja(subject, valuta === "RSD"),
    }),
  );
  return (await odgovor.json()) as { mejlBanke: { status: string; bankEmailId: string } };
}

test("devizni priliv - podrazumevano 'Samo proknjiži' je UVEK izabrano, BEZ obzira na Business.fxMode (regresiona brava)", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE - devizno slanje (i samo Obaveštenje, bez Zahteva) zahteva sačuvan potpis firme.
  e2eDb("set-potpis");
  // fxMode "prodaj_sve" NAMERNO postavljen - dokazuje da više ništa ne odlučuje o Zahtevu osim klika
  // korisnika na ovom ekranu (zadatak tačka 1, "izbor je uvek korisnikov, nikad uslovljen fxMode").
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_sve" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "9i-2 podrazumevano proknjizi", "1.200,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  const mejlPre = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(mejlPre.fxProdatoAmount).toBeNull(); // receipt-time NIKAD ne odlučuje prodaju (Korak 9i-2).

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const kartica = desktop.getByTestId("fx-izbor-kartica");
  await expect(kartica.getByText("Šta radimo sa devizama?")).toBeVisible();
  await expect(kartica.getByRole("button", { name: /Samo proknjiži/ })).toHaveClass(/fxOpcijaIzabrana/);
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible(); // "Obaveštenje" (tab jedini).
  await expect(desktop.getByText("Zahtev za prodaju deviza", { exact: true })).toHaveCount(0);

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${mejlBanke.bankEmailId}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { status: string; fxProdatoAmount: number | null };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.fxProdatoAmount).toBeNull();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("devizni priliv - izbor 'Prodaj ceo iznos' - Zahtev tab se pojavljuje, fxProdatoAmount = ceo priliv, FxProdaja upisana (izvor 'priliv')", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" }); // ignorisano - dokaz.
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "9i-2 prodaj sve", "1.200,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const kartica = desktop.getByTestId("fx-izbor-kartica");
  await kartica.getByRole("button", { name: /Prodaj ceo iznos/ }).click();
  await expect(desktop.getByText("Zahtev za prodaju deviza", { exact: true })).toBeVisible();
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible();

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${mejlBanke.bankEmailId}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { status: string; fxProdatoAmount: number | null };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.fxProdatoAmount).toBe(120_000);

  const { broj: brojFxProdaja } = e2eDb("count-fx-prodaja", { bankEmailId: mejlBanke.bankEmailId, izvor: "priliv" }) as {
    broj: number;
  };
  expect(brojFxProdaja).toBe(1);

  e2eDb("delete-invoice", { id: fakturaId });
});

test("dinarski priliv - kartica 'Šta radimo sa devizama?' se NIKAD ne prikazuje (dinarski priliv nema prodaju), čak ni uz fxMode 'prodaj_sve'", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_sve" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Dinarska",
    valuta: "RSD",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 18_000_00,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "9i-2 dinarski", "18.000,00", "RSD", "Dinarska Firma (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await expect(desktop.getByTestId("fx-izbor-kartica")).toHaveCount(0);

  e2eDb("delete-invoice", { id: fakturaId });
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("izbor 'Prodaj deo' (40%, ručno upisan iznos) na telefonu - polje 'Iznos koji prodajem' i napomena rade", async ({
    page,
  }) => {
    ociscenaBaza();
    e2eDb("set-potpis");
    e2eDb("set-telefon");
    e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 15,
      cenaPara: 120_000,
    }) as { id: string };

    const { mejlBanke } = await posaljiPriliv(page, "9i-2 telefon prodaj deo", "1.200,00", "EUR", "Acme Inc. (E2E)");

    await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
    const telefon = page.getByTestId("odobri-telefon");
    const kartica = telefon.getByTestId("fx-izbor-kartica");
    await kartica.getByRole("button", { name: /Prodaj deo/ }).click();
    await kartica.locator("input:not([type='checkbox'])").first().fill("480,00");
    await expect(kartica.getByText("Najviše 1.200,00 EUR. Ostaje 720,00 EUR.")).toBeVisible();

    await telefon.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
    await page.waitForURL(`**/mejlovi-banke/${mejlBanke.bankEmailId}/poslato`);

    const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
    expect(mejlPosle.fxProdatoAmount).toBe(48_000);

    e2eDb("delete-invoice", { id: fakturaId });
  });
});

test.describe("tamna tema", () => {
  test("kartica 'Šta radimo sa devizama?' u tamnoj temi - opcije čitljive/vidljive", async ({ page }) => {
    ociscenaBaza();
    await page.emulateMedia({ colorScheme: "dark" });
    e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 15,
      cenaPara: 120_000,
    }) as { id: string };

    const { mejlBanke } = await posaljiPriliv(page, "9i-2 tamna tema", "1.200,00", "EUR", "Acme Inc. (E2E)");

    await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
    const desktop = page.getByTestId("odobri-desktop");
    const kartica = desktop.getByTestId("fx-izbor-kartica");
    await expect(kartica.getByText("Samo proknjiži")).toBeVisible();
    await expect(kartica.getByText("Prodaj ceo iznos")).toBeVisible();
    await expect(kartica.getByText("Prodaj deo")).toBeVisible();

    e2eDb("delete-invoice", { id: fakturaId });
  });
});
