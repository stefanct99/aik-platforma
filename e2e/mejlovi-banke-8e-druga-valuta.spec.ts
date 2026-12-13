// Mejlovi banke, Korak 8e DOPUNA ("povezivanje sa fakturom u drugoj valuti je dozvoljeno") - integracioni
// test CELOG toka: treba_pomoc -> ručno povezivanje sa fakturom DRUGE valute (USD) -> odobravanje i slanje
// -> banka odgovara sa kursom -> potvrda kursa. Zadatak (dopuna): prihod/kurs/dinarski iznos/limit/
// obrazac MORAJU uvek koristiti valutu i iznos PRILIVA (EUR), nikad valutu/iznos POVEZANE fakture (USD) -
// faktura doprinosi SAMO svojim brojem (za obrazac) i time što postaje plaćena.
//
// Nalaz (istraženo pre pisanja ovog testa, korisnik odlučio "van obima, testiraj kroz Ispravi"): korak
// "Potvrdi i upiši" u mejlovima banke (bank-emails-potvrda-kursa-db.ts) upisuje kurs SAMO na BankEmail
// (fxKurs/fxDobijenoRsd) - NIKAD na povezani Income red (rate/amountRsd), koji knjiga prihoda i limit
// stvarno koriste (prihodi-db.ts). Taj red se upisuje JEDINO preko odvojenog panela "Ispravi" u Knjizi
// prihoda (ispraviPrihod) - postojeći, nepovezan gap (NBS integracija je, po komentaru u schema.prisma,
// namerno odložena, poseban kasniji korak), zato ovaj test POSLE "Potvrdi i upiši" u mejlovima banke
// dodatno ide u Knjigu prihoda i upisuje ISTI kurs preko "Ispravi", da proveri da dinarski iznos tad
// ispravno koristi EUR (priliv), ne USD (faktura).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

// 1.000,00 EUR (priliv) x 117,20 = 117.200,00 RSD - TAČNO (za razliku od 1.300,00 USD x 117,20 =
// 152.360,00, iznos fakture - ako bi se greškom koristio iznos fakture, ovaj test bi to uhvatio jer su
// brojevi namerno različiti, ne slučajno isti).
const KURS_TEKST = "117,20";
const DINARI_TEKST = "117.200,00";

test("priliv u EUR povezan sa fakturom u USD - prihod/kurs/dinarski iznos/obrazac koriste EUR (priliv), nikad USD (faktura)", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("create-client", { name: "Western Imports LLC" });
  const { id: fakturaId, broj: fakturaBroj } = e2eDb("create-unpaid-invoice", {
    clientName: "Western Imports LLC",
    currency: "USD",
    price: 130_000, // 1.300,00 USD - namerno RAZLIČIT iznos od priliva, da pomeša bilo koju pogrešnu zamenu.
  }) as { id: string; broj: string };

  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 1.000,00 EUR",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 100_000, // 1.000,00 EUR
    currency: "EUR",
    posiljaocNaziv: "Western Imports LLC",
    status: "treba_pomoc",
    fxProdatoAmount: 100_000, // ceo priliv na prodaju (da "Potvrdi i upiši" korak uopšte postoji).
  }) as { id: string };

  // 1) Povezivanje - faktura DRUGE valute (USD), status "poslata" (nacrt/placena/tuđa se ne nude - Korak
  // 8e dopuna tačka 1, pokriveno jedinično u bank-emails-pomoc-db.test.ts).
  await page.goto(`/mejlovi-banke/${id}`);
  const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
  await kartica.getByTestId("opcija-postojeca").click();
  await kartica.getByTestId(`faktura-red-${fakturaId}`).click();
  await expect(kartica.getByTestId("upozorenje-druga-valuta")).toBeVisible();
  await expect(kartica.getByTestId("nastavi-pomoc")).toBeEnabled();
  await kartica.getByTestId("nastavi-pomoc").click();
  await page.waitForFunction(() => !document.querySelector('[data-testid="sta-da-uradim-kartica"]'));

  const posleVeze = e2eDb("get-bank-email", { id }) as { status: string; invoiceNumber: string | null };
  expect(posleVeze.status).toBe("ceka_odobrenje");
  expect(posleVeze.invoiceNumber).toBe(fakturaBroj);

  // Obrazac (Raspored priliva) - broj fakture, ali IZNOS PRILIVA (ne 1.300,00 USD fakture).
  await page.goto(`/mejlovi-banke/${id}/dokument/raspored-priliva`);
  await expect(page.getByText("1.000,00 EUR")).toBeVisible();
  await expect(page.getByText(fakturaBroj)).toBeVisible();
  await expect(page.getByText("1.300,00")).toHaveCount(0);
  await expect(page.getByText(/USD|\$/)).toHaveCount(0);

  // 2) Odobravanje i slanje - podrazumevana adresa/naslov/poruka su već validni (isti princip kao
  // mejlovi-banke-odobri.spec.ts), nije potreban nikakav unos pre klika.
  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await expect(desktop.getByTestId("prodaja-kartica")).toBeVisible();
  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);

  const potvrda = page.getByTestId("poslato-desktop");
  await expect(
    potvrda.getByText(`Priliv od 1.000,00 EUR je prijavljen. Faktura ${fakturaBroj} je označena kao plaćena.`),
  ).toBeVisible();

  const posleSlanja = e2eDb("get-bank-email", { id }) as {
    status: string;
    istorija: { label: string }[];
  };
  expect(posleSlanja.status).toBe("poslato_banci");
  expect(posleSlanja.istorija.map((s) => s.label)).toEqual([
    "Mejl banke je stigao",
    "Pripremio sam dokumenta",
    "Ti si odobrio slanje",
    "Poslato na devizni.dokumenta@erstebank.rs",
  ]);

  const fakturaPosle = e2eDb("invoice-by-number", { number: fakturaBroj }) as { status: string };
  expect(fakturaPosle.status).toBe("placena");

  // Prihod - EUR/1.000,00 (priliv), NIKAD USD/1.300,00 (faktura); kurs/dinarski iznos još nisu upisani.
  const prihod1 = e2eDb("get-income-za-mejl", { id }) as {
    amount: number;
    currency: string;
    kind: string;
    invoiceId: string;
    rate: number | null;
    amountRsd: number | null;
  };
  expect(prihod1.amount).toBe(100_000);
  expect(prihod1.currency).toBe("EUR");
  expect(prihod1.kind).toBe("devizni");
  expect(prihod1.invoiceId).toBe(fakturaId);
  expect(prihod1.rate).toBeNull();
  expect(prihod1.amountRsd).toBeNull();

  // 3) Banka odgovara sa kursom, "Potvrdi i upiši" (Korak 7c) - upisuje SAMO BankEmail.fxKurs/
  // fxDobijenoRsd (vidi komentar na vrhu fajla - Income se OVDE namerno ne dira).
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };
  await posaljiMejl(
    page,
    inboundSlug,
    inboundCode,
    osnovnoTelo({
      from: "Erste Bank <devizni.dokumenta@erstebank.rs>",
      subject: "Re: Nalog za prodaju deviza",
      text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}`,
    }),
  );

  await page.goto(`/mejlovi-banke/${id}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Čekam tvoju potvrdu kursa")).toBeVisible();
  await detalj.getByTestId("potvrdi-kurs").click();
  await expect(detalj.getByText("Kurs upisan")).toBeVisible();

  const posleKursa = e2eDb("get-bank-email", { id }) as {
    fxKurs: number | null;
    fxDobijenoRsd: number | null;
    istorija: { label: string }[];
  };
  expect(posleKursa.fxKurs).toBe(117.2);
  expect(posleKursa.fxDobijenoRsd).toBe(11_720_000);
  expect(posleKursa.istorija.map((s) => s.label)).toEqual([
    "Mejl banke je stigao",
    "Pripremio sam dokumenta",
    "Ti si odobrio slanje",
    "Poslato na devizni.dokumenta@erstebank.rs",
    "Banka odgovorila",
    "Kurs upisan",
  ]);

  // Income.rate/amountRsd OSTAJU null posle "Potvrdi i upiši" u mejlovima banke - potvrđuje nalaz iz
  // komentara na vrhu fajla (postojeći, nepovezan gap, van obima ove dopune).
  const prihod2 = e2eDb("get-income-za-mejl", { id }) as { rate: number | null; amountRsd: number | null };
  expect(prihod2.rate).toBeNull();
  expect(prihod2.amountRsd).toBeNull();

  // 4) Knjiga prihoda - "Ispravi" upisuje isti kurs na SAM Income red (jedini put koji amountRsd stvarno
  // postavlja, vidi prihodi-db.ts ispraviPrihod). Dinarski iznos mora biti 1.000,00 EUR x 117,20 =
  // 117.200,00 din, NIKAD 1.300,00 USD x 117,20 = 152.360,00 din.
  await page.goto("/knjiga-prihoda");
  const red = page.locator("tbody tr", { hasText: "Western Imports LLC" });
  await expect(red).toBeVisible();
  await red.click();
  const panel = page.locator('[class*="panel"]');
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Ispravi" }).click();
  const kursPolje = page.getByLabel("Kurs", { exact: true });
  await expect(kursPolje).toHaveValue("");
  await kursPolje.fill("117.2"); // input[type=number] - tačka, ne zarez (prikaz koristi zarez, vidi KURS_TEKST niže).
  await page.getByRole("button", { name: "Sačuvaj" }).click();

  await expect(panel.getByText(KURS_TEKST, { exact: true })).toBeVisible();
  await expect(panel.getByText(`${DINARI_TEKST} din`)).toBeVisible();
  await expect(panel.getByText("152.360,00")).toHaveCount(0);

  const prihod3 = e2eDb("get-income-za-mejl", { id }) as { rate: number | null; amountRsd: number | null };
  expect(prihod3.rate).toBe(117.2);
  expect(prihod3.amountRsd).toBe(11_720_000); // 1.000,00 EUR x 117,20 - limit koristi OVU vrednost direktno
  // (izracunajPausalniLimit sabira Income.amountRsd - vidi pausalni-limit.ts), zato je ispravan amountRsd
  // ovde dovoljan dokaz da i limit koristi kurs primenjen na EUR (priliv), ne na USD (fakturu).
});
