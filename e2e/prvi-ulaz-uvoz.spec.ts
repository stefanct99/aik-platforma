// "Prvi ulaz" deo 2 - uvoz podataka (BgIm11/21/31 i Ph varijante). Izmišljeni xlsx/csv fajlovi (xlsx
// paket, isti kao parsiranje-excel-csv.ts) - NIKAD stvarni korisnikovi dokumenti (zadatak: "ništa pravo").
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import * as XLSX from "xlsx";
import { e2eDb } from "./db";

const SIRINE = [
  { naziv: "desktop", width: 1440, height: 1040 },
  { naziv: "telefon", width: 365, height: 2200 },
] as const;
const TEME = ["light", "dark"] as const;

const FASCIKLA_SNIMAKA = join(process.cwd(), ".scratch-prvi-ulaz");
mkdirSync(FASCIKLA_SNIMAKA, { recursive: true });

function sadrzaj(page: Page) {
  return page.locator('[data-testid="uvoz-sadrzaj"]:visible');
}

// Isti obrazac kao e2e/prvi-ulaz.spec.ts (proveriKombinacije) - bez horizontalnog skrola, snima screenshot
// za ručno poređenje sa frejmom u .scratch-prvi-ulaz/.
async function snimiKombinacije(page: Page, naziv: string) {
  // Vrati viewport na ono što je bio PRE poziva (ispravka: natpisi taba/duplikata sada zavise od širine
  // ekrana - .samoDesktop/.samoTelefon - pa bez ovoga ostatak testa posle poslednje "telefon" iteracije
  // ispod nastavlja da proverava tekst na pogrešnoj (telefonskoj) širini, iako je stvarni test desktop).
  const pocetnaVelicina = page.viewportSize();
  for (const tema of TEME) {
    for (const sirina of SIRINE) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize(sirina);
      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol, `${naziv} ${tema}/${sirina.naziv}: nema horizontalnog skrola`).toBeLessThanOrEqual(
        klijent + 1,
      );
      await page.waitForTimeout(100);
      await page.evaluate(() => {
        const sve = Array.from(document.querySelectorAll<HTMLElement>(".appShell"));
        if (sve.length <= 1) return;
        const stvarni =
          sve.find((el) => {
            const s = el.querySelector('[data-testid="uvoz-sadrzaj"]');
            return s && s.getClientRects().length > 0;
          }) ?? sve[0];
        sve.forEach((el) => {
          if (el !== stvarni) el.style.display = "none";
        });
      });
      await page.screenshot({ path: join(FASCIKLA_SNIMAKA, `${naziv}-${tema}-${sirina.naziv}.png`) });
    }
  }
  if (pocetnaVelicina) await page.setViewportSize(pocetnaVelicina);
}

function napraviXlsx(putanja: string, redovi: unknown[][]) {
  const list = XLSX.utils.aoa_to_sheet(redovi);
  const knjiga = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(knjiga, list, "List1");
  XLSX.writeFile(knjiga, putanja);
}

function napraviCsv(putanja: string, redovi: string[][]) {
  writeFileSync(putanja, redovi.map((r) => r.join(",")).join("\n"));
}

test.describe("Prvi ulaz - uvoz podataka (deo 2)", () => {
  let fasciklaFajlova: string;
  let xlsxFakture: string;
  let csvUplate: string;
  let postojecaFaktura: { id: string; broj: string };
  let postojeciKlijentId: string;

  test.beforeAll(async () => {
    e2eDb("resetuj-prvi-ulaz", { korak: 1 });
    e2eDb("cisti-uvoz-podataka");

    // Postojeća faktura (van ovog uvoza) - test duplikata prema "prema već postojećim podacima"
    // (zadatak tačka 3). Ime klijenta NE počinje sa "E2E Uvoz" (cisti-uvoz-podataka ga ne bi smela
    // dirati - briše samo klijente koje je UVOZ sam napravio).
    postojeciKlijentId = e2eDb("create-client", { name: "E2E Preduvoz Klijent" }).id;
    postojecaFaktura = e2eDb("create-invoice-poslata", {
      klijent: "E2E Preduvoz Klijent",
      valuta: "RSD",
      issueDateIso: "2026-11-01T00:00:00.000Z",
      dueDays: 15,
      cenaPara: 500000,
    });

    fasciklaFajlova = mkdtempSync(join(tmpdir(), "aik-e2e-uvoz-"));
    xlsxFakture = join(fasciklaFajlova, "fakture.xlsx");
    napraviXlsx(xlsxFakture, [
      ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
      // Duplikat - isti broj kao postojeća faktura iznad (isključen po defaultu).
      [postojecaFaktura.broj, "E2E Preduvoz Klijent", "01.11.2026", "5000", "RSD"],
      // Nova, obična faktura (biće uparena sa RSD uplatom ispod -> "plaćena").
      ["26/900-1", "E2E Uvoz Acme", "05.11.2026", "10000", "RSD"],
      // Ponavljajuća (2 fakture isti klijent/iznos/valuta, ~30 dana razmaka).
      ["26/900-2", "E2E Uvoz Recurring", "01.10.2026", "20000", "RSD"],
      ["26/900-3", "E2E Uvoz Recurring", "01.11.2026", "20000", "RSD"],
    ]);

    csvUplate = join(fasciklaFajlova, "uplate.csv");
    napraviCsv(csvUplate, [
      ["Broj fakture", "Klijent", "Datum uplate", "Iznos", "Valuta"],
      ["26/900-1", "E2E Uvoz Acme", "10.11.2026", "10000", "RSD"],
      // Uplata bez fakture, u evrima (EUR NIJE u e2e kurs-mock mapi - ostaje "čeka kurs").
      ["", "E2E Uvoz Northwind", "12.11.2026", "300", "EUR"],
    ]);
  });

  test.afterAll(() => {
    e2eDb("cisti-uvoz-podataka");
    e2eDb("delete-invoice", { id: postojecaFaktura.id });
    e2eDb("delete-client", { id: postojeciKlijentId });
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("Korak 1 (Da, uvešću ih) -> ubacivanje -> pregled -> potvrda -> rezultat -> Korak 2", async ({
    page,
  }) => {
    await page.goto("/prvi-ulaz/pocetak");
    await page.getByText("Da, uvešću ih").click();
    await page.getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz$/);
    await expect(sadrzaj(page).getByRole("heading", { name: "Uvezi svoje podatke" })).toBeVisible();

    // "Nastavi" ostaje onemogućeno dok bar jedan fajl nije pročitan (zadatak tačka 1).
    await expect(sadrzaj(page).getByRole("button", { name: "Nastavi" })).toBeDisabled();

    await page.locator('input[type="file"]').setInputFiles([xlsxFakture, csvUplate]);
    await expect(sadrzaj(page).getByText("fakture.xlsx")).toBeVisible();
    await expect(sadrzaj(page).getByText("uplate.csv")).toBeVisible();
    await expect(sadrzaj(page).getByText("Pročitano")).toHaveCount(2, { timeout: 15_000 });
    await expect(sadrzaj(page).getByRole("button", { name: "Nastavi" })).toBeEnabled();

    await snimiKombinacije(page, "uvoz1-ubacivanje");

    // "Nazad" radi na ovom ekranu (zadatak: "'Nazad' radi na svakom ekranu").
    await sadrzaj(page).getByRole("button", { name: "Nazad" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/pocetak$/);
    await page.goto("/prvi-ulaz/uvoz");
    // Fajlovi su sačuvani u bazi (ne samo u formi) - osvežavanje/ponovni dolazak ih ne gubi.
    await expect(sadrzaj(page).getByText("fakture.xlsx")).toBeVisible();

    await sadrzaj(page).getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz\/pregled$/);
    await expect(sadrzaj(page).getByRole("heading", { name: "Evo šta sam pronašla" })).toBeVisible();

    // Statistika (zadatak tačka 3): 4 fakture, 2 uplate, 1 fakture se ponavljaju, 1 u devizama (uplata).
    await expect(sadrzaj(page).getByTestId("uvoz-red-faktura")).toHaveCount(4);
    await expect(sadrzaj(page).getByRole("button", { name: /^Fakture \(4\)/ })).toBeVisible();
    await expect(sadrzaj(page).getByRole("button", { name: /^Uplate \(2\)/ })).toBeVisible();
    await expect(sadrzaj(page).getByRole("button", { name: /^Ponavljaju se \(1\)/ })).toBeVisible();

    // Duplikat (isti broj kao postojeća faktura) je isključen po defaultu i označen (zadatak tačka 3).
    // .and(page.locator(":visible")) - ispravka tačka 2 uvodi DVA "duplikat..." raspona (pun tekst za
    // desktop + kraći za telefon, .samoDesktop/.samoTelefon), getByText sam po sebi ne poštuje CSS
    // display:none (za razliku od getByRole-ovog naziva), pa bi bez ovoga oba razrešila "strict mode
    // violation" (2 poklapanja) - ovde testiramo na desktop širini, pa je samo jedno zaista vidljivo.
    const redDuplikat = sadrzaj(page).locator('[data-testid="uvoz-red-faktura"]', { hasText: postojecaFaktura.broj });
    await expect(redDuplikat.getByText(/duplikat/).and(page.locator(":visible"))).toBeVisible();
    await expect(redDuplikat.locator('input[type="checkbox"]')).not.toBeChecked();

    // Isključi ručno jednu OBIČNU fakturu (zadatak: "korisnik može da isključi red") - ne sme da uđe u uvoz.
    const redAcme = sadrzaj(page).locator('[data-testid="uvoz-red-faktura"]', { hasText: "E2E Uvoz Acme" });
    await redAcme.locator('input[type="checkbox"]').uncheck();

    // Napomena o devizama (zadatak tačka 3, info baner).
    await expect(sadrzaj(page).getByText(/kurs za dan uplate povlačim sama/)).toBeVisible();

    await snimiKombinacije(page, "uvoz2-pregled");

    // "Nazad" vraća batch na "u_toku" (zadatak: "'Nazad' radi na svakom ekranu") - ubacivanje se ponovo
    // otvara (NE direktno pregled - uvoz mora opet da se finalizuje preko "Nastavi", isključenje reda
    // ostaje sačuvano u bazi bez obzira na to).
    await sadrzaj(page).getByRole("button", { name: "Nazad" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz$/);
    await expect(sadrzaj(page).getByText("fakture.xlsx")).toBeVisible();

    await sadrzaj(page).getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz\/pregled$/);
    const redAcmePonovo = sadrzaj(page).locator('[data-testid="uvoz-red-faktura"]', { hasText: "E2E Uvoz Acme" });
    await expect(redAcmePonovo.locator('input[type="checkbox"]')).not.toBeChecked();

    await sadrzaj(page).getByRole("button", { name: "Uvezi sve" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz\/rezultat$/, { timeout: 15_000 });
    await expect(sadrzaj(page).getByRole("heading", { name: "Uvezeno" })).toBeVisible();

    // Isključena Acme faktura (ručno) i duplikat NISU uvezeni - samo 2 ponavljajuće fakture (zadatak
    // tačka 4/5), uplata sa brojem fakture "26/900-1" ostaje bez svoje fakture (ne nalazi je, pa je
    // "bez fakture"), EUR uplata čeka kurs (1 uplata proknjižena + 1 EUR čeka kurs = 2).
    await expect(sadrzaj(page).getByText(/^2 faktura uvezeno/)).toBeVisible();
    await expect(sadrzaj(page).getByText(/2 uplata proknjiženo/)).toBeVisible();
    await expect(sadrzaj(page).getByText(/1 čeka kurs/)).toBeVisible();
    await expect(sadrzaj(page).getByText(/1 mesečna faktura koja se ponavlja/)).toBeVisible();
    await expect(sadrzaj(page).getByText("Uvezene fakture se ne šalju klijentima.")).toBeVisible();

    // "Dupli klik" (zadatak tačka 4) - povratak na pregled (batch je već "zavrsen") vodi NAZAD na rezultat
    // umesto da napravi nov uvoz ili pokaže grešku.
    await page.goto("/prvi-ulaz/uvoz/pregled");
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz\/rezultat$/);

    await snimiKombinacije(page, "uvoz3-rezultat");

    await sadrzaj(page).getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
  });
});

test.describe("Prvi ulaz - uvoz podataka: preskakanje ide direktno na Korak 2", () => {
  test.beforeAll(() => {
    e2eDb("resetuj-prvi-ulaz", { korak: 1 });
  });
  test.afterAll(() => {
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("Ne, krećem od nule -> Korak 2 (bez uvoza)", async ({ page }) => {
    await page.goto("/prvi-ulaz/pocetak");
    await page.getByText("Ne, krećem od nule").click();
    await page.getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
  });
});
