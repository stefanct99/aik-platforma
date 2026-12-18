// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci", Mb4/Mb12/Mb5) -
// /mejlovi-banke/[id]/odobri i /mejlovi-banke/[id]/poslato. Isti princip čišćenja baze kao
// e2e/mejlovi-banke-lista.spec.ts. "Idempotentnost" (zadatak) se ovde testira na nivou servera (pravog
// DB stanja posle slanja), ne na nivou "čiste funkcije" (oznaciMejlPoslatim nije čista funkcija, nema
// sopstveni vitest fajl - isti princip kao ostatak DB sloja u projektu, videti izveštaj).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test("pun tok odobravanja, podrazumevano 'Samo proknjiži', SA fakturom - Faktura+Obaveštenje (BEZ Zahteva, Korak 9i-2), Income i faktura evidentirani tačno jednom", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  const { id: fakturaId, broj: fakturaBroj } = e2eDb("create-draft-invoice") as { id: string; broj: string };
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 1.200,00 EUR, potrebna dokumentacija",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    clientName: "Acme",
    invoiceNumber: fakturaBroj,
    status: "ceka_odobrenje",
    obrazacNatpis: "Odobri pun tok sa fakturom",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await expect(desktop.getByRole("heading", { name: "Odobri i pošalji banci" })).toBeVisible();

  // Prilozi (Korak 9i-2): Faktura (postoji povezana faktura) + Obaveštenje - BEZ Zahteva za prodaju deviza,
  // jer podrazumevani izbor "Šta radimo sa devizama?" je UVEK "Samo proknjiži" (zadatak tačka 1 - automatsko
  // slanje/podrazumevano ponašanje NIKAD ne šalje Zahtev).
  const tabovi = desktop.locator("button", { hasText: /^(Faktura|Obaveštenje|Zahtev za prodaju deviza)$/ });
  await expect(tabovi).toHaveCount(2);
  await expect(desktop.getByText("Faktura", { exact: true })).toBeVisible();
  await expect(desktop.getByText("Obaveštenje", { exact: true }).first()).toBeVisible();
  await expect(desktop.getByText("Zahtev za prodaju deviza", { exact: true })).toHaveCount(0);

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);

  const potvrda = page.getByTestId("poslato-desktop");
  await expect(potvrda.getByText("Dokumenta su poslata banci")).toBeVisible();
  await expect(potvrda.getByText(`Priliv od 1.200,00 EUR je prijavljen. Faktura ${fakturaBroj} je označena kao plaćena.`)).toBeVisible();
  await expect(potvrda.getByRole("link", { name: `Otvori fakturu ${fakturaBroj}` })).toHaveAttribute(
    "href",
    `/fakture/${fakturaId}`,
  );

  const mejlPosle = e2eDb("get-bank-email", { id }) as {
    status: string;
    istorija: { label: string; at: string }[];
    sentAt: string | null;
  };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.sentAt).not.toBeNull();
  expect(mejlPosle.istorija.map((s) => s.label)).toEqual([
    "Mejl banke je stigao",
    "Pripremio sam dokumenta",
    "Ti si odobrio slanje",
    `Poslato na devizni.dokumenta@erstebank.rs`,
  ]);

  const faktura = e2eDb("invoice-by-number", { number: fakturaBroj }) as { status: string };
  expect(faktura.status).toBe("placena");

  const { broj: brojIncome } = e2eDb("count-income-mejl-banke", { id }) as { broj: number };
  expect(brojIncome).toBe(1);

  e2eDb("delete-invoice", { id: fakturaId });
});

// Korak 9i-2 (zadatak tačka 1): "Prodaj deo" je sad eksplicitan izbor na ekranu odobravanja, sa poljem
// "Iznos koji prodajem" (ne više fixture polje fxProdatoAmount - koje OdobriEkran više i ne čita, uvek
// počinje od "Samo proknjiži").
test("pun tok SA prodajom deviza (izbor 'Prodaj deo') i izmenom iznosa pre slanja", async ({ page }) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv deviza sa prodajom",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    clientName: "Acme",
    status: "ceka_odobrenje",
    obrazacNatpis: "Odobri delimicna prodaja izmena iznosa",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const kartica = desktop.getByTestId("fx-izbor-kartica");

  await kartica.getByRole("button", { name: /Prodaj deo/ }).click();
  const iznosInput = kartica.locator("input:not([type='checkbox'])").first();
  await iznosInput.fill("600,00");
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible();
  await expect(kartica.getByText("Najviše 1.200,00 EUR. Ostaje 600,00 EUR.")).toBeVisible();

  // Izmena iznosa pre slanja - polje je živo (bez odvojenog "Sačuvaj" koraka, Korak 9i-2).
  await iznosInput.fill("900,00");
  await expect(kartica.getByText("Najviše 1.200,00 EUR. Ostaje 300,00 EUR.")).toBeVisible();

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; fxProdatoAmount: number | null };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.fxProdatoAmount).toBe(90_000);
});

test("'Prodaj deo' - validacija (0 < iznos <= priliv), prijavljena TEK pri pokušaju slanja", async ({ page }) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv deviza sa prodajom",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    clientName: "Acme",
    status: "ceka_odobrenje",
    obrazacNatpis: "Odobri promeni iznos validacija",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const kartica = desktop.getByTestId("fx-izbor-kartica");
  await kartica.getByRole("button", { name: /Prodaj deo/ }).click();
  const iznosInput = kartica.locator("input:not([type='checkbox'])").first();

  await iznosInput.fill("1.300,00"); // veći od priliva (1.200,00)
  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await expect(kartica.getByText("Ne možeš prodati više od iznosa priliva.")).toBeVisible();

  await iznosInput.fill("0,00");
  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await expect(kartica.getByText("Iznos mora biti veći od nule.")).toBeVisible();

  const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; fxProdatoAmount: number | null };
  expect(mejlPosle.status).toBe("ceka_odobrenje"); // nije poslato
  expect(mejlPosle.fxProdatoAmount).toBeNull();
});

test("dvostruki klik/ponovljen zahtev - Income i prelaz statusa se dešavaju TAČNO JEDNOM", async ({ page }) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    clientName: "Acme",
    status: "ceka_odobrenje",
    obrazacNatpis: "Odobri dvostruki klik idempotentno",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const dugme = desktop.getByRole("button", { name: /^Odobri i pošalji banci/ });

  // Dva klika "u trku" - dugme se onemogući dok je zahtev u toku (klijentsko "uToku"), a server akcija je
  // SAMA idempotentna (atomski updateMany, status ceka_odobrenje -> poslato_banci) - koji klik god da
  // "pobedi" (ili da li drugi klik uspe da se čak i registruje dok je dugme onemogućeno/stranica
  // preusmerena), krajnje stanje mora biti JEDNO slanje, ne dva. Kratak timeout na oba poziva (3s) - ako
  // dugme u međuvremenu nestane/postane onemogućeno, klik treba brzo da ne uspe, ne da čeka do kraja testa.
  await Promise.allSettled([
    dugme.click({ timeout: 3_000 }),
    dugme.click({ force: true, timeout: 3_000 }),
  ]);
  await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id }) as {
    status: string;
    istorija: { label: string; at: string }[];
  };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.istorija).toHaveLength(4);

  const { broj } = e2eDb("count-income-mejl-banke", { id }) as { broj: number };
  expect(broj).toBe(1);
});

test("ponovljen zahtev kad je mejl VEĆ poslato_banci - /odobri preusmerava na detalj, bez nove izmene", async ({
  page,
}) => {
  ociscenaBaza();
  const sentAtIso = new Date().toISOString();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    clientName: "Acme",
    status: "poslato_banci",
    sentAt: sentAtIso,
    istorija: [{ label: "Poslato na banka@primer.rs", at: sentAtIso }],
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  await page.waitForURL(`**/mejlovi-banke/${id}`);

  const mejlPosle = e2eDb("get-bank-email", { id }) as { istorija: { label: string }[] };
  expect(mejlPosle.istorija).toHaveLength(1); // nepromenjeno, ne dupliranо
});

test("pokušaj otvaranja /odobri za mejl DRUGE firme vraća 404", async ({ page }) => {
  ociscenaBaza();
  const tudjaFirma = e2eDb("create-other-business") as { userId: string; businessId: string };
  try {
    const { id: tudjId } = e2eDb("create-bank-email", {
      businessId: tudjaFirma.businessId,
      subject: "Tuđ priliv",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 1_000,
      currency: "EUR",
      status: "ceka_odobrenje",
    }) as { id: string };

    const odgovor = await page.request.get(`/mejlovi-banke/${tudjId}/odobri`);
    expect(odgovor.status()).toBe(404);

    const odgovorPoslato = await page.request.get(`/mejlovi-banke/${tudjId}/poslato`);
    expect(odgovorPoslato.status()).toBe(404);
  } finally {
    e2eDb("delete-other-business", { userId: tudjaFirma.userId });
  }
});

test("/odobri za mejl koji NIJE 'ceka_odobrenje' preusmerava na detalj (ne 404)", async ({ page }) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    status: "treba_pomoc",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  await page.waitForURL(`**/mejlovi-banke/${id}`);
});

test("/poslato za mejl koji NIJE 'poslato_banci' preusmerava na detalj", async ({ page }) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    status: "ceka_odobrenje",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/poslato`);
  await page.waitForURL(`**/mejlovi-banke/${id}`);
});

test("neispravna adresa i prazan naslov - greške na srpskom, bez slanja", async ({ page }) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    status: "ceka_odobrenje",
    obrazacNatpis: "Odobri neispravna adresa prazan naslov",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  const adresaInput = desktop.locator("input:not([type='checkbox'])").first();
  const naslovInput = desktop.locator("input:not([type='checkbox'])").nth(1);

  await adresaInput.fill("nije-mejl-adresa");
  await naslovInput.fill("");

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await expect(desktop.getByText("Upiši ispravnu adresu pre slanja.")).toBeVisible();
  await expect(desktop.getByText("Naslov ne sme biti prazan.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/mejlovi-banke/${id}/odobri$`));

  const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
  expect(mejlPosle.status).toBe("ceka_odobrenje");
});

test("'Odloži' vraća na detalj BEZ ikakve izmene", async ({ page }) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    status: "ceka_odobrenje",
    staSamUradio: ["Pročitao sam mejl."],
    obrazacNatpis: "Odobri odlozi bez izmene",
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await desktop.getByRole("button", { name: /^Nazad/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${id}`);

  const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; staSamUradio: string[] };
  expect(mejlPosle.status).toBe("ceka_odobrenje");
  expect(mejlPosle.staSamUradio).toEqual(["Pročitao sam mejl."]);
});

test("'Pregledaj dokumenta' na detalju vodi na /odobri; značka u meniju pada za 1 posle slanja", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  const { id: id1 } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    status: "ceka_odobrenje",
    obrazacNatpis: "Odobri pregledaj dokumenta znacka",
  }) as { id: string };
  e2eDb("create-bank-email", {
    subject: "Priliv 400,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 40_000,
    currency: "EUR",
    status: "ceka_odobrenje",
  });

  await page.goto(`/mejlovi-banke/${id1}`);
  const sidebarStavka = page.locator("nav[aria-label='Glavni meni']").getByRole("link", { name: /Mejlovi banke/ });
  await expect(sidebarStavka.locator("span")).toHaveText("2");

  const desktop = page.getByTestId("mejl-detalj-desktop");
  await desktop.getByRole("link", { name: "Pregledaj dokumenta" }).click();
  await page.waitForURL(`**/mejlovi-banke/${id1}/odobri`);

  await page
    .getByTestId("odobri-desktop")
    .getByRole("button", { name: /^Odobri i pošalji banci/ })
    .click();
  await page.waitForURL(`**/mejlovi-banke/${id1}/poslato`);

  await page.goto("/mejlovi-banke");
  await expect(sidebarStavka.locator("span")).toHaveText("1");
});

test("detalj za status 'poslato_banci' prikazuje 'Poslato banci' BEZ dugmadi za akciju", async ({ page }) => {
  ociscenaBaza();
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string; broj: string };
  try {
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 1.200,00 EUR, prodati devizi",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      clientName: "Acme",
      invoiceNumber: broj,
      status: "poslato_banci",
      sentAt: new Date().toISOString(),
      fxProdatoAmount: 120_000,
      fxKurs: 117.2,
      fxDobijenoRsd: 14_064_000,
      istorija: [{ label: "Poslato na banka@primer.rs", at: new Date().toISOString() }],
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const desktop = page.getByTestId("mejl-detalj-desktop");
    await expect(desktop.getByText("Poslato banci").first()).toBeVisible();
    await expect(desktop.getByRole("link", { name: /Otvori fakturu/ })).toHaveCount(0);
    await expect(desktop.getByRole("button", { name: /Promeni podešavanje/ })).toHaveCount(0);
  } finally {
    e2eDb("delete-invoice", { id: fakturaId });
  }
});

test.describe("Telefon (365px)", () => {
  // Realna visina telefona (ne veštački visok ekran) - baš zato se donja dugmad posle skrolovanja mogu
  // stvarno proveriti protiv fiksne donje navigacije (BottomNav), ne samo kliknuti (Playwright .click()
  // sam skroluje do elementa čak i kad view ne mora stvarno da se skroluje).
  test.use({ viewport: { width: 365, height: 800 } });

  test("pun tok odobravanja na telefonu + potvrda ('Poslato banci' bez adrese)", async ({ page }) => {
    ociscenaBaza();
    // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
    e2eDb("set-potpis");
    e2eDb("set-telefon");
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 300,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 30_000,
      currency: "EUR",
      clientName: "Acme",
      status: "ceka_odobrenje",
      obrazacNatpis: "Odobri telefon pun tok",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}/odobri`);
    const telefon = page.getByTestId("odobri-telefon");
    await expect(telefon.getByRole("heading", { name: "Odobri i pošalji banci" })).toBeVisible();
    await telefon.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
    await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);

    const potvrda = page.getByTestId("poslato-telefon");
    await expect(potvrda.getByText("Dokumenta su poslata banci")).toBeVisible();
    await expect(potvrda.getByText("Poslato banci", { exact: true })).toBeVisible();
    await expect(potvrda.getByText(/Poslato na /)).toHaveCount(0);
  });

  test("posle skrolovanja do dna (sadržaj SA prodajom deviza, najduži slučaj): dugme 'Odobri i pošalji banci' je vidljivo, klikabilno i NE preklapa se sa donjom navigacijom", async ({
    page,
  }) => {
    ociscenaBaza();
    // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
    e2eDb("set-potpis");
    e2eDb("set-telefon");
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv deviza sa prodajom",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      clientName: "Acme",
      status: "ceka_odobrenje",
      obrazacNatpis: "Odobri telefon skrolovanje dno",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}/odobri`);
    const telefon = page.getByTestId("odobri-telefon");
    const dugme = telefon.getByRole("button", { name: /^Odobri i pošalji banci/ });

    // Korak 9i-2: izbor "Prodaj deo" (sadržaj SA prodajom deviza, najduži slučaj - polje "Iznos koji
    // prodajem" + napomena ispod kartice) umesto fixture polja fxProdatoAmount (OdobriEkran ga više ne čita).
    await telefon.getByTestId("fx-izbor-kartica").getByRole("button", { name: /Prodaj deo/ }).click();
    await telefon.getByTestId("fx-izbor-kartica").locator("input:not([type='checkbox'])").first().fill("600,00");

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(dugme).toBeInViewport();

    const preklapanje = await page.evaluate(() => {
      const dugmad = [...document.querySelectorAll('[data-testid="odobri-telefon"] button')].find((b) =>
        b.textContent?.includes("Odobri i pošalji banci"),
      ) as HTMLElement;
      const nav = document.querySelector('nav[aria-label="Glavni meni"]') as HTMLElement;
      const b = dugmad.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      return b.bottom > n.top;
    });
    expect(preklapanje).toBe(false);

    await dugme.click();
    await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);
  });
});
