// Udeo klijenata u prihodu, test samostalnosti 70% (Korak 9g, frejmovi Kp11/Kp12, PhKp11/PhKp12). SAMO
// lažni podaci (create-manual-income/create-client preko e2eDb, ista probna firma kao ostali E2E
// testovi) - nijedan snimak ekrana ovde nije stvarnih podataka korisnika.
//
// Ceo e2e paket deli JEDAN probni nalog kroz čitav run (nalog se pravi/briše samo jednom, na početku i
// na kraju celog "npm run test:e2e", ne po spec datoteci) - drugi spec fajlovi (desetine njih) mogu
// ostaviti prihode u istom 365-dnevnom prozoru pre nego što ovaj fajl dođe na red (nađeno uživo: fiksni
// iznosi su prošli izolovano, ali pali u punom paketu jer je tuđi prihod razblažio procenat ispod 70%).
// Zato OVDE ne koristimo postojeće probne klijente ("Acme Inc.", "Dinarska Firma") - njih koriste i
// drugi spec fajlovi - nego 4 SOPSTVENA nova klijenta (čist zbir, 0 pre ovog fajla), a dominantan iznos
// računamo u odnosu na POSTOJEĆE stanje (e2eDb "udeo-klijenata-stanje", isti obrazac kao
// set-limit-income) umesto da pretpostavimo prazan nalog.
import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

const FOLDER = "test-results/screenshots";

const IME_DOMINANTNOG = "E2E Dominantni Klijent (Korak 9g)";
const IME_DRUGOG = "E2E Drugi Klijent (Korak 9g)";
const IME_TRECEG = "E2E Treći Klijent (Korak 9g)";
const IME_CETVRTOG = "E2E Četvrti Klijent (Korak 9g)";

const klijentIdi: Record<string, string> = {};

// Imena klijenata sadrže "(" ")" (specijalni regex znaci) - escape pre ugradnje u RegExp (nađeno uživo:
// new RegExp(ime) je gledao "(Korak 9g)" kao grupu, ne kao doslovne zagrade, pa nije pogađao tekst).
function escapujZaRegex(tekst: string): string {
  return tekst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function dodajPrihode(iznosi: Record<string, number>) {
  const danas = new Date();
  danas.setUTCHours(0, 0, 0, 0);
  for (const [klijent, iznosRsd] of Object.entries(iznosi)) {
    e2eDb("create-manual-income", {
      klijent,
      datum: danas.toISOString(),
      valuta: "RSD",
      iznos: iznosRsd,
      iznosRsd,
      kind: "dinarski",
    });
  }
}

function procitajStanje(): { ukupno: number; najveciIznos: number } {
  return e2eDb("udeo-klijenata-stanje");
}

test.beforeAll(() => {
  mkdirSync(FOLDER, { recursive: true });
  for (const ime of [IME_DOMINANTNOG, IME_DRUGOG, IME_TRECEG, IME_CETVRTOG]) {
    const { id } = e2eDb("create-client", { name: ime });
    klijentIdi[ime] = id;
  }
});

test.afterAll(() => {
  e2eDb("delete-manual-incomes");
  for (const id of Object.values(klijentIdi)) {
    e2eDb("delete-client", { id });
  }
});

test.afterEach(() => {
  e2eDb("delete-manual-incomes");
});

test("stanje bez upozorenja: kartica prikazuje klijente, bez banera", async ({ page }) => {
  const { ukupno: postojece, najveciIznos } = procitajStanje();
  // Ako NEKI DRUGI (ne moj) klijent već ima >=70% pre ovog testa, to je zagađenje iz drugog spec
  // fajla, ne greška ovog koda - preskoči umesto lažnog pada.
  test.skip(
    postojece > 0 && najveciIznos / postojece >= 0.7,
    "Postojeći prihod (iz drugih spec fajlova) već ima klijenta sa >=70% pre dodavanja - zagađenje okruženja, ne ovaj kod.",
  );

  dodajPrihode({
    [IME_DOMINANTNOG]: 400_000_00,
    [IME_DRUGOG]: 300_000_00,
    [IME_TRECEG]: 200_000_00,
    [IME_CETVRTOG]: 100_000_00,
  });

  await page.goto("/knjiga-prihoda");
  await expect(page.getByText("Udeo klijenata u prihodu")).toBeVisible();
  await expect(page.getByText("Poslednjih 12 meseci, po datumu uplate.")).toBeVisible();
  await expect(page.getByText(IME_DOMINANTNOG).first()).toBeVisible();
  await expect(page.getByText(IME_DRUGOG).first()).toBeVisible();
  await expect(page.getByText(/Jedan klijent čini/)).not.toBeVisible();
  // Kružni grafikon (zadatak "uskladi Knjiga prihoda sa okvirima") zamenio je trake - fusnota o pragu 70%
  // je bila vezana za traku/marker koji kružni grafikon (frejm PnK1/PnK2) nema; objašnjenje o "9
  // kriterijuma" i dalje postoji, ali SAMO u baneru (ispod, prikazuje se kad je uslov ispunjen - videti
  // test "stanje sa klijentom preko 70%" niže).

  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-bez-upozorenja_light_1440.png`,
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-bez-upozorenja_dark_1440.png`,
    fullPage: true,
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-bez-upozorenja_dark_375.png`,
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-bez-upozorenja_light_375.png`,
    fullPage: true,
  });
});

// Iznos za dominantnog klijenta tako da je njegov udeo >=85% (sigurna margina iznad 70%) BEZ OBZIRA
// koliko iznosi "ostatak" (postojeći prihod drugih klijenata u istom prozoru, iz drugih spec fajlova, +
// 3 moja manja klijenta): D/(D+ostatak) >= 0.85  =>  D >= (0.85/0.15) * ostatak.
function dominantanIznos(ostatak: number): number {
  return Math.ceil((0.85 / 0.15) * ostatak) + 1_000_000_00;
}

test("stanje sa klijentom preko 70%: baner, narandžast red, link 'Pitaj AI' -> /ai", async ({ page }) => {
  const { ukupno: postojece } = procitajStanje();
  const ostaliMoji = 250_000_00 + 100_000_00 + 50_000_00;
  const dominantan = dominantanIznos(postojece + ostaliMoji);

  dodajPrihode({
    [IME_DOMINANTNOG]: dominantan,
    [IME_DRUGOG]: 250_000_00,
    [IME_TRECEG]: 100_000_00,
    [IME_CETVRTOG]: 50_000_00,
  });

  await page.goto("/knjiga-prihoda");

  // Procenat je formatProcenatPrirodno (jedna decimala, zarez - "89,1%", ne nužno ceo broj "89%" kao u
  // frejmovima jer dinamički izračunat udeo retko ispadne okrugao).
  const baner = page.getByText(/Jedan klijent čini \d{1,3}(?:,\d)?% tvog prihoda/);
  await expect(baner).toBeVisible();
  const tekstBanera = await baner.innerText();
  const procenatBanera = tekstBanera.match(/(\d{1,3}(?:,\d)?)%/)?.[1] ?? "";
  expect(Number(procenatBanera.replace(",", "."))).toBeGreaterThanOrEqual(70);

  await expect(
    page.getByText(
      new RegExp(
        `${escapujZaRegex(IME_DOMINANTNOG)}.*je u poslednjih 12 meseci doneo ${escapujZaRegex(procenatBanera)}% prihoda, a to je jedan od 9 kriterijuma testa samostalnosti\\. Ako je ispunjeno 5 ili više kriterijuma, prihod od tog klijenta se oporezuje kao drugi prihod\\.`,
      ),
    ),
  ).toBeVisible();

  const link = page.getByRole("link", { name: "Pitaj AI" }).first();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/ai");

  // Prvi red kartice (najveći klijent) prikazuje ISTI procenat kao baner - kružni grafikon (frejm
  // PnK1/PnK2) ima razmak ispred "%" u legendi (za razliku od banera), zato "${procenat} %" ovde.
  await expect(page.getByText(`${procenatBanera} %`).first()).toBeVisible();

  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-sa-upozorenjem_light_1440.png`,
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-sa-upozorenjem_dark_1440.png`,
    fullPage: true,
  });
});

test("telefon: kartica i baner preko punog ekrana, bez kolone iznosa u redu", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  const { ukupno: postojece } = procitajStanje();
  const ostaliMoji = 250_000_00 + 100_000_00 + 50_000_00;
  const dominantan = dominantanIznos(postojece + ostaliMoji);

  dodajPrihode({
    [IME_DOMINANTNOG]: dominantan,
    [IME_DRUGOG]: 250_000_00,
    [IME_TRECEG]: 100_000_00,
    [IME_CETVRTOG]: 50_000_00,
  });

  await page.goto("/knjiga-prihoda");
  await expect(page.getByText(/Jedan klijent čini \d{1,3}(?:,\d)?% tvog prihoda/)).toBeVisible();
  await expect(page.getByText("Udeo klijenata u prihodu")).toBeVisible();
  await expect(page.getByText(IME_DOMINANTNOG).first()).toBeVisible();
  // Red u legendi nema kolonu iznosa (zadatak "uskladi Knjiga prihoda sa okvirima" - kružni grafikon,
  // frejm PnK1/PnK2, prikazuje samo tačku/ime/procenat) - obrazac iznosa ("123.456 din") se ne pojavljuje
  // (ne tražimo golo "din" - imena klijenata bi ga lažno pogodila preko "din" supstringova da smo
  // koristili šire pretrage).
  await expect(
    page.locator('[class*="legendaRed"]').filter({ hasText: /\d[\d.,]* din\b/ }),
  ).toHaveCount(0);

  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-telefon_light_375.png`,
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({
    path: `${FOLDER}/udeo-klijenata-telefon_dark_375.png`,
    fullPage: true,
  });
});
