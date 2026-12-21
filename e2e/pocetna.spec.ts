// Stranica Početna (Korak izgradnje Početne) - 5 stanja iz zadatka. "novi korisnik" koristi IZOLOVANU
// firmu/korisnika (create-other-user + prava prijava u novom browser kontekstu) jer "E2E Probna Firma"
// (deljena sa svim ostalim spec fajlovima) već ima fakture/mejlove banke iz osnovnog seed-a, pa
// "Počni ovde" na njoj nikad ne bi bila vidljiva. Ostala 4 stanja koriste deljenu firmu (isti obrazac kao
// e2e/porez-unos.spec.ts: delete-tax-decisions u beforeAll/afterAll, scoped samo na TaxDecision).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

const SIRINE = [
  { naziv: "desktop", width: 1440, height: 900 },
  { naziv: "telefon", width: 365, height: 900 },
] as const;
const TEME = ["light", "dark"] as const;

// Van gita (.gitignore: ".scratch*") - samo za Stefanov ručni pregled, nikad se ne komituje.
const FASCIKLA_SNIMAKA = join(process.cwd(), ".scratch-screens", "pocetna");
mkdirSync(FASCIKLA_SNIMAKA, { recursive: true });

// Proverava da nema horizontalnog skrola/prelamanja u svakoj kombinaciji teme/širine, i snima screenshot
// cele stranice za Stefanov ručni pregled (zadatak: "<stanje>-<tema>-<desktop|telefon>.png").
async function proveriIsnimiSveKombinacije(page: Page, stanje: string) {
  for (const tema of TEME) {
    for (const sirina of SIRINE) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize(sirina);
      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol, `${tema}/${sirina.naziv}: nema horizontalnog skrola`).toBeLessThanOrEqual(klijent + 1);

      // Stavka 2 (ispravka, Nadolazeći rokovi) i stavka 1 (ispravka, Čeka tebe): nijedan red u ovim dvema
      // karticama ne sme da prelomi tekst u drugu liniju (naslov, opis/iznos, pilula, dugme) -
      // Range.getClientRects() po listu (element bez element-dece) otkriva prelom nezavisno od toga da li
      // white-space:nowrap i dalje postoji u CSS-u. Ograničeno na [data-testid="rok-red"]/"ceka-red"
      // (stvarni redovi), ne na cele kartice - prazno stanje ("Dodaj rešenje Poreske uprave") ima sopstveni
      // opisni tekst koji se namerno prelama u više linija (po frejmu).
      const prelomi = await page.evaluate(() => {
        const redovi = document.querySelectorAll(
          '[data-testid="nadolazeci-rokovi-kartica"] [data-testid="rok-red"], [data-testid="ceka-tebe-kartica"] [data-testid="ceka-red"]',
        );
        const problemi: string[] = [];
        redovi.forEach((red) => {
          red.querySelectorAll("*").forEach((el) => {
            if (el.children.length > 0) return;
            const tekst = el.textContent?.trim();
            if (!tekst) return;
            const opseg = document.createRange();
            opseg.selectNodeContents(el);
            // Grupiše pravougaonike po zaokruženom "top" - nekoliko pravougaonika na ISTOJ visini (npr.
            // razdvojenih ligaturom/kerningom/ugnježdenim elementom) je i dalje jedna vizuelna linija;
            // prelom je samo kad se pojavi pravougaonik na DRUGOJ visini.
            const visine = new Set(Array.from(opseg.getClientRects()).map((r) => Math.round(r.top)));
            if (visine.size > 1) problemi.push(`"${tekst}" (${visine.size} linije)`);
          });
        });
        return problemi;
      });
      expect(prelomi, `${tema}/${sirina.naziv}: nijedan red u Nadolazećim rokovima ne prelama tekst`).toEqual([]);

      await page.screenshot({
        path: join(FASCIKLA_SNIMAKA, `${stanje}-${tema}-${sirina.naziv}.png`),
        fullPage: true,
      });
    }
  }
  // Vrati na podrazumevano pre sledećeg testa.
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1440, height: 900 });
}

// Ispravka poravnanja: kad su dve kolone u istom redu (ili dve kartice jedna ispod druge u istoj koloni,
// npr. Limit+Poslednje uplate u "Počni ovde" stanju), donje ivice VIDLJIVIH kartica moraju biti u istoj
// liniji (frejmovi Poc1/Dash4_ima/Dash4_auto/Dash4_norez potvrđuju: red je "display:flex;align-items:
// stretch", a POSLEDNJA kartica u kraćoj koloni ima "flex:1" da se razvuče do dna). Proverava se na
// desktop širinama 1440 i 1920 (zadatak), svetla/tamna tema - telefon je jedna kolona, pravilo se ne
// primenjuje. Za svaki [data-testid="pocetna-red"] uzima njegove direktne [data-testid="pocetna-kolona"]
// i poredi donju ivicu POSLEDNJE kartice (bilo kog data-testid koji se završava na "-kartica") u svakoj.
async function proveriPoravnanjeKolona(page: Page) {
  for (const tema of ["light", "dark"] as const) {
    for (const width of [1440, 1920] as const) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width, height: 900 });
      const razlike = await page.evaluate(() => {
        const problemi: string[] = [];
        document.querySelectorAll('[data-testid="pocetna-red"]').forEach((red, indeksReda) => {
          const kolone = Array.from(red.querySelectorAll(':scope > [data-testid="pocetna-kolona"]'));
          if (kolone.length < 2) return;
          const dna = kolone
            .map((kolona) => {
              const kartice = kolona.querySelectorAll('[data-testid$="-kartica"]');
              const poslednja = kartice[kartice.length - 1];
              return poslednja ? poslednja.getBoundingClientRect().bottom : null;
            })
            .filter((b): b is number => b !== null);
          if (dna.length < 2) return;
          const razlika = Math.max(...dna) - Math.min(...dna);
          if (razlika > 1) problemi.push(`red ${indeksReda + 1}: razlika donjih ivica ${razlika.toFixed(1)}px`);
        });
        return problemi;
      });
      expect(razlike, `${tema}/${width}px: donje ivice kartica u istom redu/koloni odstupaju <=1px`).toEqual([]);
    }
  }
  // Vrati na podrazumevano pre sledeće provere/testa.
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1440, height: 900 });
}

test.afterAll(() => {
  // Sigurnosna mreža - čisti rešenje "E2E Probna Firma" bez obzira koji je test poslednji pao.
  e2eDb("delete-tax-decisions");
});

test.describe("Stanje 1: novi korisnik ('Počni ovde')", () => {
  test("2 od 5 koraka, limit 0, 'Još nema uplata', bez Čeka-tebe/Nadolazećih rokova", async ({ browser }) => {
    const drugi = e2eDb("create-other-user") as { userId: string; email: string; password: string };
    try {
      // storageState MORA biti eksplicitno prazan - project (playwright.config.ts) podrazumeva prijavljenu
      // sesiju probne firme (isti princip kao e2e/mejlovi-banke-podesavanja.spec.ts, "drugi prijavljeni
      // korisnik"), ovde treba STVARNO drugi, sopstveni login, ne nasleđenu deljenu sesiju.
      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const page = await context.newPage();

      await page.goto("/prijava");
      await page.getByLabel("E-mail").fill(drugi.email);
      await page.getByLabel("Lozinka").fill(drugi.password);
      await page.getByRole("button", { name: "Prijavi se" }).click();
      await page.waitForURL("**/pocetna", { timeout: 10_000 });

      await expect(page.getByRole("heading", { name: /^Dobro došao, /, level: 1 })).toBeVisible();
      await expect(page.getByText("2 od 5 koraka")).toBeVisible();
      await expect(page.getByText("Nalog je spreman. Još par koraka i krećem da radim umesto tebe.")).toBeVisible();
      await expect(page.getByText("Još nema uplata")).toBeVisible();
      await expect(page.getByTestId("ceka-tebe-kartica")).toHaveCount(0);
      await expect(page.getByTestId("nadolazeci-rokovi-kartica")).toHaveCount(0);
      // Limit: "0" i "od 6.000.000 din" su odvojeni elementi u istom redu (videti LimitKartica.tsx).
      await expect(page.getByText("od 6.000.000 din")).toBeVisible();
      await expect(page.getByText("Pratim od prve uplate")).toBeVisible();

      await proveriIsnimiSveKombinacije(page, "novi-korisnik");

      await proveriPoravnanjeKolona(page);
      await context.close();
    } finally {
      e2eDb("delete-other-business", { userId: drugi.userId });
    }
  });
});

test.describe("Stanja 2-5: redovan raspored (deljena 'E2E Probna Firma')", () => {
  let fakturaId: string;

  test.beforeAll(() => {
    e2eDb("delete-tax-decisions");
    // "E2E Probna Firma" u osnovnom seed-u NEMA ni mejl banke ni fakturu (samo kad SE POKRENU i drugi spec
    // fajlovi u istom paketu to slučajno dopuni) - ovde to garantujemo eksplicitno, da stanja 2-5 (koja
    // zavise od "samo rešenje nedostaje", tj. mejlovi+fakture već gotovi) rade i kad se ovaj fajl pokrene
    // sam. Status "ignorisano" i rok koji nije kasni - da se ne pojave u "Čeka tebe"/"kasni" neželjeno.
    e2eDb("create-bank-email", { subject: "Izvod", receivedAt: new Date().toISOString(), status: "ignorisano" });
    const { id } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "RSD",
      issueDateIso: new Date().toISOString(),
      dueDays: 30,
      cenaPara: 100000,
    }) as { id: string };
    fakturaId = id;
  });

  test.afterAll(() => {
    e2eDb("mejlovi-cisti");
    e2eDb("delete-invoice", { id: fakturaId });
  });

  test("Stanje: bez rešenja - kartica 'Dodaj rešenje Poreske uprave' umesto Nadolazećih rokova", async ({ page }) => {
    await page.goto("/pocetna");
    await expect(page.getByText("Još samo rešenje Poreske uprave i sve je spremno.")).toBeVisible();
    const kartica = page.getByTestId("nadolazeci-rokovi-kartica");
    await expect(kartica.getByText("Dodaj rešenje Poreske uprave")).toBeVisible();
    await expect(kartica.getByRole("link", { name: "Dodaj rešenje" })).toHaveAttribute("href", "/porez/dodaj-resenje");
    await expect(kartica.getByText("Kako do rešenja")).toBeVisible();
    await expect(page.getByTestId("ceka-tebe-kartica")).toBeVisible();

    await proveriIsnimiSveKombinacije(page, "bez-resenja");

    await proveriPoravnanjeKolona(page);
  });

  test("Stanje: rešenje + plaćanje ručno - 'Treba platiti'/'Kasni' i dugme 'Plati'", async ({ page }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    await page.goto("/pocetna");

    const kartica = page.getByTestId("nadolazeci-rokovi-kartica");
    await expect(kartica.getByText("Nadolazeći rokovi")).toBeVisible();
    await expect(kartica.getByText(/Akontacija za/).first()).toBeVisible();
    await expect(kartica.getByRole("link", { name: "Plati" })).toHaveAttribute("href", /\/porez\/placanje\//);
    await expect(kartica.getByText(/Treba platiti|Kasni/).first()).toBeVisible();

    await proveriIsnimiSveKombinacije(page, "resenje-rucno");

    await proveriPoravnanjeKolona(page);
  });

  test("Stanje: rešenje + trajni nalozi - pilula 'Automatski iz banke', bez dugmeta 'Plati'", async ({ page }) => {
    e2eDb("postavi-nacin-placanja", { godina: GODINA, nacin: "trajni_nalog" });
    await page.goto("/pocetna");

    await expect(page.getByText("Sve je pod kontrolom. Plaćanje poreza ide automatski iz banke.")).toBeVisible();
    const kartica = page.getByTestId("nadolazeci-rokovi-kartica");
    await expect(kartica.getByText("Automatski iz banke").first()).toBeVisible();
    await expect(kartica.getByRole("link", { name: "Plati" })).toHaveCount(0);

    await proveriIsnimiSveKombinacije(page, "resenje-trajni-nalozi");

    await proveriPoravnanjeKolona(page);

    // Vrati na ručno plaćanje - sledeći testovi (i druge spec datoteke u istom serijalu) ne očekuju trajni nalog.
    e2eDb("postavi-nacin-placanja", { godina: GODINA, nacin: "manual" });
  });

  test("Stanje: 90% limita - baner upozorenja i projekcija na kartici limita", async ({ page }) => {
    // Regresija (set-limit-income je nekad "ćutke" tretirao dinarski prihod bez amountRsd kao 0, pa je
    // promašivao traženi procenat kad bi se u istom 365-dnevnom prozoru nagomilao prihod iz drugih spec
    // datoteka - videti scripts/e2e-db.ts "set-limit-income") - ovaj red simulira TAČNO taj slučaj (dinarski,
    // amountRsd=null, kao svaka plaćena RSD faktura preko markInvoicePaid/createInvoiceWithHistory).
    const ponocUtc = new Date();
    ponocUtc.setUTCHours(0, 0, 0, 0);
    const kontaminacija = e2eDb("create-manual-income", {
      // Ponoć UTC - uvek <= "sada" (gornja granica koju set-limit-income sad koristi, videti
      // scripts/e2e-db.ts), pa je ovaj red sigurno unutar njenog prozora bez obzira kad test počne.
      datum: ponocUtc.toISOString(),
      valuta: "RSD",
      iznos: 50_000_000,
      kind: "dinarski",
      opis: "E2E TEST - kontaminacija (dinarski, bez amountRsd), briše se u ovom istom testu",
    }) as { id: string };
    const { id } = e2eDb("set-limit-income", { procenat: 92 }) as { id: string };
    try {
      await page.goto("/pocetna");
      await expect(page.getByTestId("limit-upozorenje-baner")).toBeVisible();
      await expect(page.getByText(/Dostigao si \d+% godišnjeg limita/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Pitaj AI šta to znači" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Prihod po mesecima" })).toHaveAttribute("href", "/knjiga-prihoda");

      await proveriIsnimiSveKombinacije(page, "90-limita");

      await proveriPoravnanjeKolona(page);
    } finally {
      e2eDb("delete-limit-income", { id });
      e2eDb("delete-income", { id: kontaminacija.id });
    }
  });

  test("Stanje: 'Čeka tebe' sa dugim imenom klijenta - red se skraćuje sa '...', ne prelama", async ({ page }) => {
    // Stavka 1 (ispravka): frejmovi (Dash4_ima/PhDash3) imaju samo kratke primere ("Uplata od Northwind
    // Ltd."), pa provera "nijedan red se ne prelama" iz proveriIsnimiSveKombinacije inače nikad ne bi
    // naišla na red dovoljno dug da je uopšte testira. Dugo, izmišljeno ime firme (isti princip kao
    // "Acme Inc."/"Northwind Ltd." svuda drugde u ovom paketu) + kasna faktura daju stvaran "ceka-red".
    const klijent = e2eDb("create-client", {
      name: "Jugoistočna Logistička Grupacija Balkana i Panonske Nizije d.o.o.",
    }) as { id: string };
    const faktura = e2eDb("create-invoice-poslata", {
      klijent: "Jugoistočna",
      valuta: "EUR",
      issueDateIso: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
      dueDays: 30,
      cenaPara: 100000,
    }) as { id: string };
    try {
      await page.goto("/pocetna");
      const kartica = page.getByTestId("ceka-tebe-kartica");
      await expect(kartica).toBeVisible();
      // .first(): deljena firma može u punom paketu imati i druge zakasnele fakture iz ranijih testova
      // (isti princip kao "Treba platiti|Kasni".first() iznad) - ovde je bitno samo da JE prisutan red.
      await expect(kartica.getByText(/kasni/).first()).toBeVisible();

      await proveriIsnimiSveKombinacije(page, "ceka-tebe-dug-red");

      await proveriPoravnanjeKolona(page);
    } finally {
      e2eDb("delete-invoice", { id: faktura.id });
      e2eDb("delete-client", { id: klijent.id });
    }
  });
});
