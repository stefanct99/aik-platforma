// Mejlovi banke, Korak 7a ("Mb12 u ručnom toku - podrazumevana prodaja deviza") - integracioni test
// (aik_test) PREKO STVARNOG prijema (api/prijem-mejla, isti princip kao mejlovi-banke-dosledan-iznos.
// spec.ts), ne preko "create-bank-email" fixture-a (taj zaobilazi obradiMejlBanke i ne bi dokazao da se
// podrazumevana prodaja stvarno postavlja PRI PRIJEMU). Firma ostaje u autoSendMode "ask" u svim
// scenarijima - mejl mora da stigne na ceka_odobrenje (Mb12/Mb4), ne da se pošalje automatski.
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

test("fxMode 'prodaj_sve' - devizni priliv stiže na ručno odobravanje kao Mb12 SA 100% (podrazumevani tab 'Prodaja deviza')", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_sve" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Prodaj sve - 7a", "1.200,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(mejlPosle.fxProdatoAmount).toBe(120_000);

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const kartica = desktop.getByTestId("prodaja-kartica");
  await expect(kartica.getByText("1.200,00 EUR (100 %)")).toBeVisible();
  await expect(kartica.getByText("0,00 EUR", { exact: true })).toBeVisible();
  // Prodaja je CELA (100%, ne delimična) - podrazumevani tab ostaje "Obaveštenje" (postojeće ponašanje iz
  // Koraka 4, OdobriEkran.tsx: "prodaja" je podrazumevani tab SAMO kad je delimična). Ovde samo
  // proveravamo da tab "Zahtev za prodaju deviza" (Korak 8g preimenovanje) postoji i da klik na njega
  // pokazuje tačan dokument.
  // Korak 8h NASTAVAK 2: tab "Zahtev za prodaju deviza" sada prikazuje STVARAN popunjen PDF (slika sa
  // servera, ne sopstveni tekstualni dokument) - "NALOG ZA PRODAJU DEVIZA"/"Po kursu banke" su bili tekst
  // STAROG dokumenta, više ne postoje u DOM-u. Provera je sad da se pregled stvarno učita (slika vidljiva).
  await desktop.getByRole("button", { name: "Zahtev za prodaju deviza" }).click();
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("fxMode 'prodaj_deo' (50%) - Mb12 sa brojevima TAČNO kao u frejmu Mb12.dc.html (1.200,00 EUR priliv, 600,00/600,00) + 'Promeni iznos' i dalje radi", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 50 });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Prodaj deo - 7a", "1.200,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(mejlPosle.fxProdatoAmount).toBe(60_000);

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const kartica = desktop.getByTestId("prodaja-kartica");
  await expect(kartica.getByText("600,00 EUR (50 %)")).toBeVisible();
  await expect(kartica.getByText("600,00 EUR", { exact: true })).toBeVisible();

  // "Promeni iznos" (zadatak tačka 7): promeni na 900,00 EUR (75%) pre slanja.
  await kartica.getByRole("link", { name: "Promeni iznos" }).click();
  await desktop.locator('input[inputmode="decimal"]').fill("900,00");
  await desktop.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(kartica.getByText("900,00 EUR (75 %)")).toBeVisible();

  const mejlPoslePromene = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(mejlPoslePromene.fxProdatoAmount).toBe(90_000);

  e2eDb("delete-invoice", { id: fakturaId });
});

// Korak 8g (zadatak tačka 1): devizni priliv UVEK dobija i "Zahtev za prodaju deviza" (bez obzira na
// fxProdatoAmount) - ranije se tab nije ni prikazivao kad fxMode nije postavio prodaju (ovde: "proknjizi"),
// sad postoji. Korak 8h NASTAVAK 2: tab prikazuje STVARAN popunjen PDF - polje za iznos ostaje PRAZNO
// (nema šta da se izmisli bez fx prodaje), ne stari tekst "Nije uneto" (taj je bio samo za sopstveni
// dokument aplikacije).
test("fxMode 'proknjizi' - izgleda kao Mb4 bez kartice 'Prodaja deviza', ALI tab 'Zahtev za prodaju deviza' i dalje postoji (devizni, Korak 8g)", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 70_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Proknjizi - 7a", "700,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(mejlPosle.fxProdatoAmount).toBeNull();

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await expect(desktop.getByTestId("prodaja-kartica")).toHaveCount(0);
  await desktop.getByRole("button", { name: "Zahtev za prodaju deviza" }).click();
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("dinarski priliv - izgleda kao Mb4 ČAK I kad je fxMode 'prodaj_sve' (dinarski priliv nikad nema prodaju)", async ({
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

  const { mejlBanke } = await posaljiPriliv(page, "Dinarski - 7a", "18.000,00", "RSD", "Dinarska Firma (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(mejlPosle.fxProdatoAmount).toBeNull();

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await expect(desktop.getByTestId("prodaja-kartica")).toHaveCount(0);

  e2eDb("delete-invoice", { id: fakturaId });
});

test("odobravanje šalje i pravi poslato_banci sa fxProdatoAmount i BEZ kursa; detalj pokazuje 'Čeka banku' i 'Čekam kurs od banke' (kao Mb11, pre nego banka javi kurs)", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 50 });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Salje se - 7a", "1.200,00", "EUR", "Acme Inc. (E2E)");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${mejlBanke.bankEmailId}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as {
    status: string;
    fxProdatoAmount: number | null;
    fxKurs: number | null;
    fxDobijenoRsd: number | null;
  };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.fxProdatoAmount).toBe(60_000);
  expect(mejlPosle.fxKurs).toBeNull();
  expect(mejlPosle.fxDobijenoRsd).toBeNull();

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Prodato", { exact: true })).toBeVisible();
  await expect(detalj.getByText("Čeka banku").first()).toBeVisible();
  // "Poslato banci" se javlja i u StatusPilula značci (vrh) i u Istoriji (poslednja, zadatak) - uzimamo
  // poslednju (Istorija dolazi iza značke u DOM redosledu).
  await expect(detalj.getByText("Poslato banci", { exact: true }).last()).toBeVisible();
  await expect(detalj.getByText("Čekam kurs od banke")).toBeVisible();
  // Rečenica "Šta sam uradio" VIŠE ne tvrdi da je prodaja izvršena (Korak 7a, tačka 2).
  await expect(detalj.getByText(/Poslao sam banci nalog da proda 50% priliva\. Dinare upisujem kad banka javi kurs\./)).toBeVisible();
  await expect(detalj.getByText(/dinari su na tvom računu/)).toHaveCount(0);

  e2eDb("delete-invoice", { id: fakturaId });
});

test("nema retroaktivnosti - promena fxMode POSLE prijema ne menja fxProdatoAmount na mejlu koji još čeka odobrenje", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 50_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Bez retroaktive - 7a", "500,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");
  const pre = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(pre.fxProdatoAmount).toBeNull();

  // Vlasnik SAD menja podešavanje na "prodaj_sve" - mejl je VEĆ primljen i čeka odobrenje.
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_sve" });

  const posle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { fxProdatoAmount: number | null };
  expect(posle.fxProdatoAmount).toBeNull(); // nepromenjeno - nema retroaktivnosti

  e2eDb("delete-invoice", { id: fakturaId });
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("fxMode 'prodaj_deo' (50%) na telefonu - PhMb12 sa brojevima kao u frejmu", async ({ page }) => {
    ociscenaBaza();
    e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 50 });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 15,
      cenaPara: 120_000,
    }) as { id: string };

    const { mejlBanke } = await posaljiPriliv(page, "Telefon prodaj deo - 7a", "1.200,00", "EUR", "Acme Inc. (E2E)");

    await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
    const telefon = page.getByTestId("odobri-telefon");
    const kartica = telefon.getByTestId("prodaja-kartica");
    await expect(kartica.getByText("600,00 EUR (50 %)")).toBeVisible();

    e2eDb("delete-invoice", { id: fakturaId });
  });
});

test.describe("tamna tema", () => {
  test("fxMode 'prodaj_deo' (50%) u tamnoj temi - kartica 'Prodaja deviza' i dalje čitljiva/vidljiva", async ({ page }) => {
    ociscenaBaza();
    await page.emulateMedia({ colorScheme: "dark" });
    e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 50 });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 15,
      cenaPara: 120_000,
    }) as { id: string };

    const { mejlBanke } = await posaljiPriliv(page, "Tamna tema - 7a", "1.200,00", "EUR", "Acme Inc. (E2E)");

    await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
    const desktop = page.getByTestId("odobri-desktop");
    await expect(desktop.getByTestId("prodaja-kartica").getByText("600,00 EUR (50 %)")).toBeVisible();

    e2eDb("delete-invoice", { id: fakturaId });
  });
});
