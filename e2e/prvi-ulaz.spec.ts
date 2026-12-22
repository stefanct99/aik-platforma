// "Prvi ulaz" (onboarding deo 1/2, zadatak: koraci 1-3 za nove naloge; uvoz podataka - deo 2 - ima
// SOPSTVENI, detaljan spec u e2e/prvi-ulaz-uvoz.spec.ts, ovde se prolazi samo minimalno da bi se
// proverio nastavak na Korak 2). Koristi deljenu "E2E Probna Firma" (kao e2e/porez-unos.spec.ts i
// drugi) - prviUlaz* polja se resetuju u beforeAll i vraćaju na "završeno" u afterAll svakog describe
// bloka, da ostali spec fajlovi i dalje vide firmu na uobičajenom (app) stanju (bez preusmeravanja na
// /prvi-ulaz).
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { E2E_CREDS_FILE } from "./test-env";

const SIRINE = [
  { naziv: "desktop", width: 1440, height: 1040 },
  { naziv: "telefon", width: 365, height: 2200 },
] as const;
const TEME = ["light", "dark"] as const;

const FASCIKLA_SNIMAKA = join(process.cwd(), ".scratch-prvi-ulaz");
mkdirSync(FASCIKLA_SNIMAKA, { recursive: true });

// Next.js drži skrivenu/keširanu kopiju prethodne rute u DOM-u posle preusmeravanja (potvrđeno i na
// POSTOJEĆEM /onboarding toku preko prijave, nezavisno od ovog zadatka - nikad se stvarno ne vidi u
// pregledaču). ":visible" ovde isključuje tu kopiju, da provere i klikovi uvek pogode stvarni sadržaj.
function sadrzaj(page: Page) {
  return page.locator('[data-testid="prvi-ulaz-sadrzaj"]:visible');
}

// Isti princip kao e2e/pocetna.spec.ts (proveriIsnimiSveKombinacije): nema horizontalnog skrola, naslov
// reda i dugmad se ne prelamaju (zadatak tačka 10), snima screenshot za ručno poređenje sa frejmom.
async function proveriKombinacije(page: Page, korak: string) {
  // Vrati viewport na ono što je bio PRE poziva (isti razlog kao e2e/prvi-ulaz-uvoz.spec.ts
  // snimiKombinacije) - bez ovoga ostatak testa posle poslednje "telefon" iteracije ispod nastavlja na
  // pogrešnoj (telefonskoj) širini.
  const pocetnaVelicina = page.viewportSize();
  for (const tema of TEME) {
    for (const sirina of SIRINE) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize(sirina);
      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol, `${korak} ${tema}/${sirina.naziv}: nema horizontalnog skrola`).toBeLessThanOrEqual(
        klijent + 1,
      );

      const prelomi = await page.evaluate(() => {
        const koren = document.querySelector('[data-testid="prvi-ulaz-sadrzaj"]');
        if (!koren || koren.getClientRects().length === 0) return [];
        const elementi = koren.querySelectorAll('[data-testid="bez-preloma"], button');
        const problemi: string[] = [];
        elementi.forEach((el) => {
          if (el.children.length > 0) return;
          const tekst = el.textContent?.trim();
          if (!tekst) return;
          const opseg = document.createRange();
          opseg.selectNodeContents(el);
          const visine = new Set(Array.from(opseg.getClientRects()).map((r) => Math.round(r.top)));
          if (visine.size > 1) problemi.push(`"${tekst}" (${visine.size} linije)`);
        });
        return problemi;
      });
      expect(prelomi, `${korak} ${tema}/${sirina.naziv}: dugmad/naslovi redova bez preloma`).toEqual([]);

      // Next.js (sa uključenim "Cache Components"/PPR) ume da posle page.emulateMedia()/setViewportSize()
      // nakratko ostavi DODATNU kopiju iste rute u DOM-u, u normalnom toku (ne samo van ekrana) - vidljivo
      // samo preko automatske provere/snimka, nikad u stvarnom pregledaču (ručno provereno - prijava,
      // promena teme/širine preko stvarnog pregledača, bez emulateMedia/setViewportSize - uvek čisto, i na
      // Koraku 1 i na Koracima 2/3, isti raspored). Zadrži samo kopiju koja stvarno sadrži vidljiv
      // "prvi-ulaz-sadrzaj" (stvarni, trenutni sadržaj - ne nagađanje po poziciji, dupla kopija zna da ima
      // top:0 kao i prava), sakrij ostale. Kratka pauza + DVA prolaza (pre i neposredno pre snimka) - jedan
      // prolaz ume da zakasni za kopijom koja se pojavi tek posle resize-a.
      await page.waitForTimeout(100);
      const sakrijDuplikate = () =>
        page.evaluate(() => {
          const sve = Array.from(document.querySelectorAll<HTMLElement>(".appShell"));
          if (sve.length <= 1) return;
          const stvarni =
            sve.find((el) => {
              const sadrzaj = el.querySelector('[data-testid="prvi-ulaz-sadrzaj"]');
              return sadrzaj && sadrzaj.getClientRects().length > 0;
            }) ?? sve[0];
          sve.forEach((el) => {
            if (el !== stvarni) el.style.display = "none";
          });
        });
      await sakrijDuplikate();
      await page.waitForTimeout(50);
      await sakrijDuplikate();
      await page.screenshot({
        path: join(FASCIKLA_SNIMAKA, `${korak}-${tema}-${sirina.naziv}.png`),
      });
    }
  }
  if (pocetnaVelicina) await page.setViewportSize(pocetnaVelicina);
}

test.describe("Prvi ulaz - vizuelno (light/dark, desktop/telefon)", () => {
  test.beforeAll(() => {
    e2eDb("resetuj-prvi-ulaz", { korak: 1 });
  });
  test.afterAll(() => {
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("Korak 1, 2 i 3 - bez horizontalnog skrola i bez preloma teksta", async ({ page, context }) => {
    await page.goto("/prvi-ulaz/pocetak");
    await expect(sadrzaj(page).getByRole("heading", { name: "Imaš li fakture i uplate iz ove godine?" })).toBeVisible();
    await proveriKombinacije(page, "korak1");

    // Nova stranica za svaki korak (umesto ponovnog goto na istoj) - Next.js inače zna da ostavi
    // skrivenu/keširanu kopiju prethodne rute u DOM-u posle više uzastopnih navigacija na istoj stranici
    // (komentar uz "sadrzaj" gore); ona se nikad ne vidi u pregledaču, ali na visokim telefonskim
    // prozorima zauzima stvaran prostor u toku i upadne u snimak.
    await page.close();
    const stranica2 = await context.newPage();
    await stranica2.goto("/prvi-ulaz/resenje");
    await expect(sadrzaj(stranica2).getByRole("heading", { name: "Dodaj rešenje Poreske uprave" })).toBeVisible();
    await proveriKombinacije(stranica2, "korak2");

    await stranica2.close();
    const stranica3 = await context.newPage();
    await stranica3.goto("/prvi-ulaz/mejlovi");
    await expect(sadrzaj(stranica3).getByRole("heading", { name: "Poveži mejlove banke" })).toBeVisible();
    await proveriKombinacije(stranica3, "korak3");
    await stranica3.close();
  });
});

test.describe("Prvi ulaz - ceo tok, izbor na svakom koraku", () => {
  test.beforeAll(() => {
    e2eDb("resetuj-prvi-ulaz", { korak: 1 });
  });
  test.afterAll(() => {
    // cisti-uvoz-podataka (ISTA komanda kao prvi-ulaz-uvoz.spec.ts) - briše fakturu/klijenta koje je
    // minimalan prolaz kroz uvoz ovde napravio.
    e2eDb("cisti-uvoz-podataka");
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("Da uvešću ih -> Dodaj rešenje -> Poveži mejlove banke", async ({ page }) => {
    await page.goto("/prvi-ulaz");
    await expect(page).toHaveURL(/\/prvi-ulaz\/pocetak$/);
    await expect(sadrzaj(page).locator('[data-testid="prvi-ulaz-progres"]')).toHaveAttribute(
      "data-procenat",
      "33",
    );

    await sadrzaj(page).getByText("Da, uvešću ih").click();
    await sadrzaj(page).getByRole("button", { name: "Nastavi" }).click();

    // "Da, uvešću ih" sada vodi na uvoz podataka (zadatak deo 2, TOK) pre Koraka 2 - ceo tok uvoza ima
    // svoj spec (prvi-ulaz-uvoz.spec.ts, SOPSTVENI data-testid "uvoz-sadrzaj" - ne isti wrapper kao
    // koraci 1-3), ovde samo minimalan prolaz (1 fajl) da bi se stiglo do Koraka 2.
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz$/);
    const uvozSadrzaj = page.locator('[data-testid="uvoz-sadrzaj"]:visible');
    await page.locator('input[type="file"]').setInputFiles({
      name: "e2e-prvi-ulaz-uvoz.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Broj fakture,Klijent,Datum izdavanja,Iznos,Valuta\n26/900-e2e,E2E Uvoz Prvi Ulaz Klijent,01.11.2026,1000,RSD\n",
      ),
    });
    await expect(uvozSadrzaj.getByText("Pročitano")).toBeVisible({ timeout: 15_000 });
    await uvozSadrzaj.getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz\/pregled$/);
    await uvozSadrzaj.getByRole("button", { name: "Uvezi sve" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/uvoz\/rezultat$/, { timeout: 15_000 });
    await uvozSadrzaj.getByRole("button", { name: "Nastavi" }).click();

    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
    await expect(sadrzaj(page).locator('[data-testid="prvi-ulaz-progres"]')).toHaveAttribute(
      "data-procenat",
      "67",
    );

    // "Kako do rešenja" (postojeći modal, KakoDoResenjaModal) - samo potvrda da se otvara/zatvara, bez
    // provere sadržaja (sadržaj je direktno od korisnika, van dohvata ovog zadatka).
    await sadrzaj(page).getByRole("button", { name: "Kako do rešenja" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // "Dodaj rešenje" je podrazumevano izabran red na Koraku 2 (preporučena opcija, dodatak) - nije
    // potreban klik na red, samo na dugme.
    await sadrzaj(page).getByRole("button", { name: "Dodaj rešenje", exact: true }).click();
    await expect(page).toHaveURL(/\/porez\/dodaj-resenje$/);

    // Korak je sačuvan u bazi (ne samo u formi) - ulazna /prvi-ulaz ruta sada vodi na Korak 3.
    await page.goto("/prvi-ulaz");
    await expect(page).toHaveURL(/\/prvi-ulaz\/mejlovi$/);
    await expect(sadrzaj(page).locator('[data-testid="prvi-ulaz-progres"]')).toHaveAttribute(
      "data-procenat",
      "100",
    );

    await sadrzaj(page).getByRole("button", { name: "Završi" }).click();
    await expect(page).toHaveURL(/\/mejlovi-banke$/);

    // "Prvi ulaz" je završen - ulazna ruta sad vodi direktno na Početnu.
    await page.goto("/prvi-ulaz");
    await expect(page).toHaveURL(/\/pocetna$/);
  });
});

test.describe("Prvi ulaz - preskakanje svega", () => {
  test.beforeAll(() => {
    e2eDb("resetuj-prvi-ulaz", { korak: 1 });
  });
  test.afterAll(() => {
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("Ne krećem od nule -> Preskačem porez -> Preskoči mejlove", async ({ page }) => {
    await page.goto("/prvi-ulaz/pocetak");
    await sadrzaj(page).getByText("Ne, krećem od nule").click();
    await sadrzaj(page).getByRole("button", { name: "Nastavi" }).click();

    // "Dodaj rešenje" je podrazumevano izabran red na Koraku 2 (preporučena opcija, dodatak) - ovaj tok
    // bira "Preskačem", zato eksplicitan klik.
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
    await sadrzaj(page).getByText("Preskačem, porez plaćam sam").click();
    await sadrzaj(page).getByRole("button", { name: "Nastavi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/mejlovi$/);

    await sadrzaj(page).getByText("Preskoči za sada").click();
    await sadrzaj(page).getByRole("button", { name: "Završi" }).click();
    await expect(page).toHaveURL(/\/pocetna$/);
  });
});

test.describe("Prvi ulaz - osvežavanje na Koraku 2 ostaje na Koraku 2", () => {
  test.beforeAll(() => {
    e2eDb("resetuj-prvi-ulaz", { korak: 2 });
  });
  test.afterAll(() => {
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("otvaranje ulazne rute i osvežavanje stranice ostaju na Koraku 2", async ({ page }) => {
    await page.goto("/prvi-ulaz");
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
    await expect(sadrzaj(page).getByRole("heading", { name: "Dodaj rešenje Poreske uprave" })).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
    await expect(sadrzaj(page).getByRole("heading", { name: "Dodaj rešenje Poreske uprave" })).toBeVisible();

    await sadrzaj(page).getByRole("button", { name: "Nazad" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/pocetak$/);
  });
});

// Dodatak: korak se čuva u bazi (po firmi), ne u sesiji - odjava i nova prijava moraju i dalje da vode na
// isti nezavršen korak preko ulazne /prvi-ulaz rute.
test.describe("Prvi ulaz - odjava i ponovna prijava nastavljaju na istom koraku", () => {
  test.beforeAll(() => {
    e2eDb("resetuj-prvi-ulaz", { korak: 2 });
  });
  test.afterAll(() => {
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("prekid na Koraku 2, odjava, ponovna prijava - /prvi-ulaz vodi na Korak 2", async ({
    page,
    context,
  }) => {
    await page.goto("/prvi-ulaz");
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
    await expect(sadrzaj(page).getByRole("heading", { name: "Dodaj rešenje Poreske uprave" })).toBeVisible();

    // Odjava - brisanje kolačića (isti ishod kao "Odjavi se" dugme, OdjaviSeDugme.tsx; to dugme je deo
    // app-shell zaglavlja koje /prvi-ulaz stranice namerno nemaju - AuthShell, kao prijava/registracija).
    await context.clearCookies();

    const { email, password } = JSON.parse(readFileSync(E2E_CREDS_FILE, "utf-8"));
    await page.goto("/prijava");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Lozinka").fill(password);
    await page.getByRole("button", { name: "Prijavi se" }).click();

    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);
    await expect(sadrzaj(page).getByRole("heading", { name: "Dodaj rešenje Poreske uprave" })).toBeVisible();
  });
});

// Dodatak: dok "Prvi ulaz" nije završen, /porez/dodaj-resenje (korišćen preko "Dodaj rešenje" na Koraku 2)
// mora da se vraća u taj tok umesto u uobičajeni /porez - "nazad" (mrvice) na Korak 2, uspeh na Korak 3.
test.describe("Prvi ulaz - Dodaj rešenje (postojeći tok) se vraća u tok", () => {
  let pdfPath: string;

  test.beforeAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
    e2eDb("resetuj-prvi-ulaz", { korak: 2 });

    const dir = mkdtempSync(join(tmpdir(), "aik-e2e-prvi-ulaz-resenje-"));
    pdfPath = join(dir, "Resenje.pdf");
    writeFileSync(pdfPath, Buffer.from("%PDF-1.4\n%probno rešenje\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"));
  });
  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
    e2eDb("zavrsi-prvi-ulaz");
  });

  test("'nazad' (mrvice) vodi na Korak 2, 'Sve je tačno, sačuvaj' vodi na Korak 3", async ({ page }) => {
    await page.goto("/prvi-ulaz/resenje");
    // "Dodaj rešenje" je podrazumevano izabran red (preporučena opcija, dodatak) - nije potreban klik na
    // red, samo na dugme.
    await sadrzaj(page).getByRole("button", { name: "Dodaj rešenje", exact: true }).click();
    await expect(page).toHaveURL(/\/porez\/dodaj-resenje$/);

    // "Nazad" (mrvice "Porez i rokovi") - dok "Prvi ulaz" nije završen, NE vodi na /porez (isti uslov kao
    // uspeh ispod, src/app/(app)/porez/dodaj-resenje/page.tsx + DodajResenjeForm.tsx). Bočni meni ima
    // ISTOIMENI link ka /porez - "main" ograničava na mrvice (zadatak, ne bočni meni).
    await page.getByRole("main").getByRole("link", { name: "Porez i rokovi" }).click();
    await expect(page).toHaveURL(/\/prvi-ulaz\/resenje$/);

    // Ponovo na /porez/dodaj-resenje - ovog puta stvarno otpremi i sačuvaj rešenje (lažan servis čitanja).
    // Red je i dalje podrazumevano izabran (vraćeno na /prvi-ulaz/resenje je sveža forma, Korak 3 iznad).
    await sadrzaj(page).getByRole("button", { name: "Dodaj rešenje", exact: true }).click();
    await expect(page).toHaveURL(/\/porez\/dodaj-resenje$/);

    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    // Fiktivan PDF sadržaj daje DELIMIČNO pročitano (potrebna ručna provera) - "Sve je tačno, sačuvaj"
    // zahteva potpuno pročitano rešenje (isti princip kao e2e/porez-dodaj-resenje.spec.ts, "uspešan tok":
    // POTPUN_PREGLED_2029), ovde nije bitno koja godina/iznosi, samo da je "potpuno".
    e2eDb("set-latest-upload-parsed-result", {
      parsedResult: {
        godina: 2030,
        pib: "123456789",
        vrstaDokumenta: "oba",
        stavke: {
          porez: { mesecniIznosPara: 495_000, racunPrimaoca: "84071112284332", pozivNaBroj: "97 1", trebaRucnuProveru: false },
          pio: { mesecniIznosPara: 1_231_128, racunPrimaoca: "84071112284332", pozivNaBroj: "97 1", trebaRucnuProveru: false },
          zdravstveno: { mesecniIznosPara: 528_359, racunPrimaoca: "84071112284332", pozivNaBroj: "97 1", trebaRucnuProveru: false },
          nezaposlenost: { mesecniIznosPara: 38_473, racunPrimaoca: "84071112284332", pozivNaBroj: "97 1", trebaRucnuProveru: false },
        },
      },
    });
    await page.reload();
    await expect(page.getByText("Sve provere prošle")).toBeVisible();
    await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();

    // Uspeh - dok "Prvi ulaz" nije završen, vraća na Korak 3 umesto na /porez/podeseno (prvo rešenje
    // firme bi inače vodilo tamo - Korak 10e-11).
    await expect(page).toHaveURL(/\/prvi-ulaz\/mejlovi$/);
  });
});
