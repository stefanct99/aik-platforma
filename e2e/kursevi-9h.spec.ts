// Korak 9h (NBS kursevi, Faza 2 - IZGRADNJA), zadatak tačka 6 - integracioni tok preko stvarnog UI-a.
// Izvor kursa je ZAMENJEN preko mock fajla (scripts/e2e-server.ts piše .playwright/.kurs-izvor-mock.json
// pre pokretanja next dev, videti src/lib/kursevi/mock.ts) - FIKSNA mapa { GBP: 135.5 } za CEO e2e proces
// (jedan dugotrajan server, ne može da se menja posred testa). GBP i CHF su REZERVISANE isključivo za ovaj fajl (nijedan drugi e2e spec ih ne koristi) da se
// EUR/USD ponašanje ostalih (već postojećih) testova ne promeni ni za dlaku - GBP uvek uspešno razrešava
// kurs (iz mape), CHF namerno NEDOSTAJE iz mape (simulira "izvor nema podatak za ovu valutu", bez ikakvog
// mrežnog pada - isti ishod, nema potrebe da test obara mrežu).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
  e2eDb("kursevi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

// Isti kalendarski-dan-u-Beogradu izračun kao src/lib/kursevi/datumi.ts (beogradskiDan) - test ovde MORA
// da pogodi TAČNO isti rateDate koji servis sâm koristi, da "seed-exchange-rate" upiše keš red pod
// ključem koji getSrednjiKurs stvarno traži.
function beogradskiDanIso(datum: Date): string {
  const dan = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade" }).format(datum);
  return `${dan}T00:00:00.000Z`;
}

async function odobriPriliv(page: import("@playwright/test").Page, id: string) {
  await page.goto(`/mejlovi-banke/${id}/odobri`);
  await page.getByTestId("odobri-desktop").getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${id}/poslato`);
}

test("odobravanje priliva u stranoj valuti (GBP) upisuje Income.rate/amountRsd iz servisa, bez greške za korisnika", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("create-client", { name: "E2E Kursevi GBP Klijent" });
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 1.000,00 GBP",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 100_000, // 1.000,00 GBP
    currency: "GBP",
    clientName: "E2E Kursevi GBP Klijent",
    status: "ceka_odobrenje",
    obrazacNatpis: "Kursevi deviza GBP priliv",
  }) as { id: string };

  await odobriPriliv(page, id);
  await expect(page.getByTestId("poslato-desktop").getByText("Dokumenta su poslata banci")).toBeVisible();

  const prihod = e2eDb("get-income-za-mejl", { id }) as {
    currency: string;
    amount: number;
    rate: number | null;
    amountRsd: number | null;
  };
  expect(prihod.currency).toBe("GBP");
  // 1.000,00 GBP x 135,50 = 135.500,00 RSD (ista "najmanja jedinica" skala za amount/amountRsd, videti
  // izracunajIznosRsd - 100_000 * 135.5 = 13_550_000).
  expect(prihod.rate).toBe(135.5);
  expect(prihod.amountRsd).toBe(13_550_000);
});

test("izvor nema podatak za valutu (CHF): prihod ostaje bez kursa, 'Odobri' i dalje uspeva bez greške", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("create-client", { name: "E2E Kursevi CHF Oporavak Klijent" });
  const receivedAt = new Date().toISOString();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 500,00 CHF",
    receivedAt,
    kind: "priliv",
    amount: 50_000, // 500,00 CHF
    currency: "CHF",
    clientName: "E2E Kursevi CHF Oporavak Klijent",
    status: "ceka_odobrenje",
    obrazacNatpis: "Kursevi deviza CHF oporavak",
  }) as { id: string };

  await odobriPriliv(page, id);
  await expect(page.getByTestId("poslato-desktop").getByText("Dokumenta su poslata banci")).toBeVisible();

  const presaOdobravanja = e2eDb("get-income-za-mejl", { id }) as { rate: number | null; amountRsd: number | null };
  expect(presaOdobravanja.rate).toBeNull();
  expect(presaOdobravanja.amountRsd).toBeNull();

  // "Povratak izvora": pošto se mock fajl ne menja posred testa (fiksan za ceo proces servera), direktan
  // upis u keš (ExchangeRate) je funkcionalno isto - getSrednjiKurs UVEK prvo gleda
  // keš (videti kursevi-db.ts), pa je ovo isti kôdni put kao da je izvor upravo odgovorio.
  e2eDb("seed-exchange-rate", { rateDate: beogradskiDanIso(new Date(receivedAt)), currency: "CHF", rate: 125, listNumber: 1 });

  // Otvaranje Knjige prihoda poziva popuniKurseveKojiNedostaju PRE učitavanja redova (Korak 9h tačka 5a).
  await page.goto("/knjiga-prihoda");

  const posleOtvaranja = e2eDb("get-income-za-mejl", { id }) as { rate: number | null; amountRsd: number | null };
  expect(posleOtvaranja.rate).toBe(125);
  expect(posleOtvaranja.amountRsd).toBe(6_250_000); // 500,00 CHF x 125,00 = 62.500,00 RSD
});

test("ručno ispravljen kurs (Ispravi) nije pregažen dopunom za nedostajuće kurseve", async ({ page }) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("create-client", { name: "E2E Kursevi CHF Rucno Klijent" });
  const receivedAt = new Date().toISOString();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 CHF",
    receivedAt,
    kind: "priliv",
    amount: 30_000, // 300,00 CHF
    currency: "CHF",
    clientName: "E2E Kursevi CHF Rucno Klijent",
    status: "ceka_odobrenje",
    obrazacNatpis: "Kursevi deviza CHF rucno",
  }) as { id: string };

  await odobriPriliv(page, id);
  const presaOdobravanja = e2eDb("get-income-za-mejl", { id }) as { rate: number | null };
  expect(presaOdobravanja.rate).toBeNull(); // CHF nije u mapi - kao i gore.

  // Korisnik ručno upisuje kurs kroz "Ispravi" PRE nego što bilo koji izvor stigne do podatka.
  await page.goto("/knjiga-prihoda");
  const red = page.locator("tbody tr", { hasText: "E2E Kursevi CHF Rucno Klijent" });
  await red.click();
  const panel = page.locator('[class*="panel"]');
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Ispravi" }).click();
  const kursPolje = page.getByLabel("Kurs", { exact: true });
  await expect(kursPolje).toHaveValue(""); // CHF nema predlog (nije u mapi) - polje ostaje prazno kao pre ovog koraka.
  await kursPolje.fill("140");
  await page.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(panel.getByText("140,00", { exact: true })).toBeVisible();

  // Sad "izvor ima podatak" za isti dan (keš seed) - dopuna NE SME da pregazi ručno upisanu vrednost,
  // pošto cilja SAMO redove sa rate == null (zadatak: "prihod koji korisnik ručno ispravi ne sme da bude
  // pregažen").
  e2eDb("seed-exchange-rate", { rateDate: beogradskiDanIso(new Date(receivedAt)), currency: "CHF", rate: 999, listNumber: 1 });
  await page.goto("/knjiga-prihoda");

  const posle = e2eDb("get-income-za-mejl", { id }) as { rate: number | null; amountRsd: number | null };
  expect(posle.rate).toBe(140);
  expect(posle.amountRsd).toBe(4_200_000); // 300,00 CHF x 140,00 - nepromenjeno, NIKAD 999 iz keša.
});
