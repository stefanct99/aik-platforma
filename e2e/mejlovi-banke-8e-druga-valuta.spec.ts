// Mejlovi banke, Korak 8e DOPUNA ("povezivanje sa fakturom u drugoj valuti je dozvoljeno") - integracioni
// test CELOG toka: treba_pomoc -> ručno povezivanje sa fakturom DRUGE valute (USD) -> odobravanje i slanje
// -> banka odgovara sa kursom -> potvrda kursa. Zadatak (dopuna): prihod/kurs/dinarski iznos/limit/
// obrazac MORAJU uvek koristiti valutu i iznos PRILIVA (EUR), nikad valutu/iznos POVEZANE fakture (USD) -
// faktura doprinosi SAMO svojim brojem (za obrazac) i time što postaje plaćena.
//
// Korak 8g verifikacija (druga, zadatak tačka 2, odluka (b)) - Korak 9h (bank-emails-odobri-db.ts)
// sad SAM traži i upisuje kurs na Income PRE slanja (getSrednjiKurs, keš-prvo), čim mejl ima stranu
// valutu - test više ne pretpostavlja da rate/amountRsd ostaju null do ručnog "Ispravi". EUR je seedovan
// kao FIKSAN keš red (e2eDb "seed-exchange-rate", isti mehanizam kao GBP u kursevi-9h.spec.ts, samo
// direktno u keš umesto u deljeni mock fajl - EUR/USD mock fajl i dalje namerno NE dodiruje, da se
// ponašanje SVIH ostalih, EUR/USD-koristećih e2e testova ne promeni), NIKAD živa NBS mreža.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
  e2eDb("kursevi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

// Isti kalendarski-dan-u-Beogradu izračun kao src/lib/kursevi/datumi.ts (beogradskiDan) - MORA da pogodi
// tačno isti rateDate koji getSrednjiKurs sâm traži (vidi isti obrazac u e2e/kursevi-9h.spec.ts).
function beogradskiDanIso(datum: Date): string {
  const dan = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade" }).format(datum);
  return `${dan}T00:00:00.000Z`;
}

// 1.000,00 EUR (priliv) x 117,20 = 117.200,00 RSD - TAČNO (za razliku od 1.300,00 USD x 117,20 =
// 152.360,00, iznos fakture - ako bi se greškom koristio iznos fakture, ovaj test bi to uhvatio jer su
// brojevi namerno različiti, ne slučajno isti). Isti 117,20 je i FIKSAN keš kurs seedovan ispod - Korak
// 9h ga upiše na Income PRE slanja, banka ga kasnije samo POTVRĐUJE (ista vrednost, ne slučajnost - test
// time dokazuje da "Potvrdi i upiši" ne pregazi već upisan kurs, vidi prihod2 ispod).
const KURS_TEKST = "117,20";
const DINARI_TEKST = "117.200,00";

test("priliv u EUR povezan sa fakturom u USD - prihod/kurs/dinarski iznos/obrazac koriste EUR (priliv), nikad USD (faktura)", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  // Fiksan keš kurs za EUR, danas - Korak 9h ga nalazi PRE nego što bi ikad pokušao pravu mrežu
  // (getSrednjiKurs gleda keš prvo, kursevi-db.ts).
  e2eDb("seed-exchange-rate", { rateDate: beogradskiDanIso(new Date()), currency: "EUR", rate: 117.2 });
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
    obrazacNatpis: "Druga valuta test priliv",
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
  // mejlovi-banke-odobri.spec.ts), nije potreban nikakav unos pre klika. Korak 9i-2: "Prodaj ceo iznos" je
  // sad eksplicitan izbor (da "Potvrdi i upiši" korak ispod uopšte postoji - test i dalje treba fx prodaju).
  await page.goto(`/mejlovi-banke/${id}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await expect(desktop.getByTestId("fx-izbor-kartica")).toBeVisible();
  await desktop.getByRole("button", { name: /Prodaj ceo iznos/ }).click();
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

  // Prihod - EUR/1.000,00 (priliv), NIKAD USD/1.300,00 (faktura); Korak 9h je VEĆ upisao kurs/dinarski
  // iznos pri odobravanju, iz EUR (priliva), NIKAD iz USD (fakture) - 1.000,00 EUR x 117,20, ne
  // 1.300,00 USD x 117,20 (= 152.360,00, namerno drugačiji broj, vidi komentar na vrhu fajla).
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
  expect(prihod1.rate).toBe(117.2);
  expect(prihod1.amountRsd).toBe(11_720_000);

  // 3) Banka odgovara sa kursom, "Potvrdi i upiši" (Korak 7c) - upisuje SAMO BankEmail.fxKurs/
  // fxDobijenoRsd (vidi komentar na vrhu fajla - Income se OVDE namerno ne dira, ostaje na vrednosti
  // koju je Korak 9h VEĆ upisao pri odobravanju, korak 1 iznad).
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

  // Income.rate/amountRsd OSTAJU TAČNO ono što je Korak 9h upisao pri odobravanju - "Potvrdi i upiši" u
  // mejlovima banke ga ne dira (isti broj kao prihod1, ne nov - dokazuje da se ne pregazi).
  const prihod2 = e2eDb("get-income-za-mejl", { id }) as { rate: number | null; amountRsd: number | null };
  expect(prihod2.rate).toBe(117.2);
  expect(prihod2.amountRsd).toBe(11_720_000);

  // 4) Knjiga prihoda - "Ispravi" panel VEĆ prikazuje kurs koji je Korak 9h upisao (red.kurs != null,
  // PrihodPanel.tsx unapred popuni polje, bez ikakvog novog predloga servisa - taj se javlja SAMO kad je
  // kurs==null). Eksplicitno ponovo upisujemo ISTI kurs (umesto da samo potvrdimo postojeću vrednost) da
  // dokažemo da i ručna ispravka i dalje ispravno koristi EUR (priliv), ne USD (fakturu) - dinarski iznos
  // mora ostati 1.000,00 EUR x 117,20 = 117.200,00 din, NIKAD 1.300,00 USD x 117,20 = 152.360,00 din.
  await page.goto("/knjiga-prihoda");
  const red = page.locator("tbody tr", { hasText: "Western Imports LLC" });
  await expect(red).toBeVisible();
  await red.click();
  const panel = page.locator('[class*="panel"]');
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Ispravi" }).click();
  const kursPolje = page.getByLabel("Kurs", { exact: true });
  await expect(kursPolje).toHaveValue("117.2"); // VEĆ popunjeno - Korak 9h ga je upisao pri odobravanju.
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
