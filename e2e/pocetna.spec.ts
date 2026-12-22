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

  test("Stanje: bez rešenja - kartica 'Rok za porez' pokazuje 'Dodaj rešenje' (traka)", async ({ page }) => {
    await page.goto("/pocetna");
    await expect(page.getByText("Još samo rešenje Poreske uprave i sve je spremno.")).toBeVisible();
    // Početna v2: "Nadolazeći rokovi" (v1) je zamenjena karticom "Rok za porez i doprinose" u traci -
    // bez rešenja prikazuje fallback "Dodaj rešenje" (videti TrakaSaBrojevima.tsx).
    const kartica = page.getByTestId("traka-kartica").filter({ hasText: "Rok za porez i doprinose" });
    await expect(kartica.getByText("Dodaj rešenje")).toBeVisible();
    await expect(kartica).toHaveAttribute("href", "/porez/dodaj-resenje");
    await expect(page.getByTestId("ceka-tebe-kartica")).toBeVisible();

    await proveriIsnimiSveKombinacije(page, "bez-resenja");

    await proveriPoravnanjeKolona(page);
  });

  test("Stanje: rešenje + plaćanje ručno - kartica 'Rok za porez' pokazuje datum i broj dana", async ({ page }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    await page.goto("/pocetna");

    const kartica = page.getByTestId("traka-kartica").filter({ hasText: "Rok za porez i doprinose" });
    await expect(kartica.getByText("Dodaj rešenje")).toHaveCount(0);
    await expect(kartica.getByText(/dan(a)?$/).first()).toBeVisible();
    await expect(kartica).toHaveAttribute("href", "/porez");

    await proveriIsnimiSveKombinacije(page, "resenje-rucno");

    await proveriPoravnanjeKolona(page);
  });

  test("Stanje: rešenje + trajni nalozi - rečenica stanja pominje automatsko plaćanje", async ({ page }) => {
    e2eDb("postavi-nacin-placanja", { godina: GODINA, nacin: "trajni_nalog" });
    await page.goto("/pocetna");

    await expect(page.getByText("Sve je pod kontrolom. Plaćanje poreza ide automatski iz banke.")).toBeVisible();
    // Napomena (Početna v2): kartica "Rok za porez" u traci ne pravi razliku ručno/trajni nalog (isto
    // kao ručno plaćanje) - nema polje za to u pocetna-traka.ts, razlika ostaje samo u rečenici stanja
    // iznad i na /porez stranici. Prijavljeno u izveštaju kao pojednostavljenje.
    const kartica = page.getByTestId("traka-kartica").filter({ hasText: "Rok za porez i doprinose" });
    await expect(kartica.getByText(/dan(a)?$/).first()).toBeVisible();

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

// Ispravka (traka sa brojevima): bottom ivice svih kartica trake moraju biti u istoj liniji - red od 4
// na desktopu (1440/1920), 2x2 grid na telefonu (365, poredi se PO REDU grida: grupisano po zaokruženom
// "top").
async function proveriPoravnanjeTrake(page: Page) {
  // Pre provere poravnanja: traka MORA biti prisutna (4 kartice) - inače bi provera ispod ćutke prošla i
  // nad stranicom koja uopšte ne prikazuje traku (npr. "Počni ovde" stanje).
  await expect(page.getByTestId("traka-kartica")).toHaveCount(4);
  for (const tema of ["light", "dark"] as const) {
    for (const sirina of [
      { width: 1440, height: 900 },
      { width: 1920, height: 900 },
      { width: 365, height: 900 },
    ] as const) {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      const problemi = await page.evaluate(() => {
        const kartice = Array.from(document.querySelectorAll('[data-testid="traka-kartica"]'));
        const grupe = new Map<number, number[]>();
        for (const k of kartice) {
          const r = k.getBoundingClientRect();
          const top = Math.round(r.top);
          const postojeca = [...grupe.keys()].find((t) => Math.abs(t - top) <= 1);
          const kljuc = postojeca ?? top;
          if (!grupe.has(kljuc)) grupe.set(kljuc, []);
          grupe.get(kljuc)!.push(r.bottom);
        }
        const problemi: string[] = [];
        grupe.forEach((dna, top) => {
          if (dna.length < 2) return;
          const razlika = Math.max(...dna) - Math.min(...dna);
          if (razlika > 1) problemi.push(`red na top=${top}: razlika donjih ivica ${razlika.toFixed(1)}px`);
        });
        return problemi;
      });
      expect(problemi, `${tema}/${sirina.width}px: kartice trake u istom redu imaju istu visinu`).toEqual([]);
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1440, height: 900 });
}

test.describe("Ispravke Početna v2: panel 'Prilagodi početnu', poravnanje trake, kartica roka bez rešenja", () => {
  let fakturaId: string;

  test.beforeAll(() => {
    e2eDb("delete-tax-decisions");
    e2eDb("delete-pocetna-raspored");
    // "E2E Probna Firma" u osnovnom seed-u nema ni mejl banke ni fakturu (videti komentar na "Stanja 2-5"
    // gore) - bez njih je "prikaziPocniOvde" true (red stanje "Počni ovde"), ne redovna Početna koju ovi
    // testovi proveravaju (traka, panel "Prilagodi početnu").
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
    e2eDb("delete-tax-decisions");
    e2eDb("delete-pocetna-raspored");
    e2eDb("mejlovi-cisti");
    e2eDb("delete-invoice", { id: fakturaId });
  });

  test("Poravnanje kartica trake (red od 4 na 1440/1920, 2x2 grid na 365, svetla/tamna)", async ({ page }) => {
    await page.goto("/pocetna");
    await proveriPoravnanjeTrake(page);
  });

  test("Kartica 'Rok za porez' bez rešenja - 'Dodaj rešenje' ne seče tekst na 365px", async ({ page }) => {
    await page.goto("/pocetna");
    await page.setViewportSize({ width: 365, height: 900 });
    const kartica = page.getByTestId("traka-kartica").filter({ hasText: "Sledeći rok" });
    await expect(kartica.getByText("Dodaj rešenje")).toBeVisible();
    const presecen = await kartica.evaluate((el) => {
      const tekst = Array.from(el.querySelectorAll("*")).find(
        (dete) => dete.children.length === 0 && dete.textContent?.trim() === "Dodaj rešenje",
      );
      if (!tekst) return null;
      return tekst.scrollWidth > tekst.clientWidth + 1;
    });
    expect(presecen, "'Dodaj rešenje' stane cela, bez sečenja (ni ... ni tvrdo odsecanje)").toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("Panel 'Prilagodi početnu' - otvaranje/zatvaranje (fokus, Escape)", async ({ page }) => {
    await page.goto("/pocetna");
    const dugmeOtvori = page.getByRole("button", { name: "Prilagodi početnu" });
    await dugmeOtvori.click();
    const dialog = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await expect(dialog).toBeVisible();
    // Fokus na "Zatvori" odmah po otvaranju (zadatak: "fokus ostaje u panelu").
    await expect(dialog.getByRole("button", { name: "Zatvori" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("Panel - isključivanje sekcije, redosled tastaturom, čuvanje i opstanak posle ponovnog učitavanja", async ({
    page,
  }) => {
    await page.goto("/pocetna");
    await expect(page.getByTestId("traka-kartica")).toHaveCount(4);

    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    let dialog = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await expect(dialog).toBeVisible();

    // Isključi "Poslednje uplate". Napomena: 4 kartice trake se UVEK prikazuju zajedno kao jedan red
    // (Sadrzaj.tsx - "traka-*" sekcije nemaju pojedinačnu vidljivost u samoj traci, samo redosled cele
    // trake kao grupe) - zato ovde gasimo sekciju van trake, da provera stvarno proveri gašenje/čuvanje.
    await dialog.getByRole("switch", { name: /Poslednje uplate/ }).click();
    await expect(dialog.getByRole("switch", { name: /Poslednje uplate/ })).toHaveAttribute("aria-checked", "false");

    // Promeni redosled TASTATUROM: pomeri "Prihod i limit" za jedno mesto na dole (ispod "Šta čeka tebe") -
    // .focus() + Enter (ne klik mišem - dugmad su vizuelno skrivena dok nemaju fokus, zadatak tačka 3).
    const nazivi = dialog.locator('[class*="naziv"]');
    await expect(nazivi.first()).toHaveText("Prihod i limit");
    const dugmeDole = dialog.getByRole("button", { name: 'Pomeri "Prihod i limit" na dole' });
    await dugmeDole.focus();
    await page.keyboard.press("Enter");
    await expect(nazivi.first()).toHaveText("Šta čeka tebe");

    await dialog.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(dialog).toBeHidden();

    // "Poslednje uplate" više nije na stranici, "Šta čeka tebe" je sada u levoj koloni prvog reda.
    await expect(page.getByTestId("poslednje-uplate-kartica")).toHaveCount(0);
    await expect(page.getByTestId("pocetna-kolona").first()).toContainText("Šta čeka tebe");

    // Opstaje posle ponovnog učitavanja stranice.
    await page.reload();
    await expect(page.getByTestId("poslednje-uplate-kartica")).toHaveCount(0);
    await expect(page.getByTestId("pocetna-kolona").first()).toContainText("Šta čeka tebe");

    // "Vrati na početno" NE čuva odmah na serveru - samo lokalni pregled u panelu. Zatvaranje panela BEZ
    // klika na "Sačuvaj" (ovde: Escape) odbacuje tu izmenu.
    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    dialog = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("switch", { name: /Poslednje uplate/ })).toHaveAttribute("aria-checked", "false");
    await dialog.getByRole("button", { name: "Vrati na početno" }).click();
    await expect(dialog.getByRole("switch", { name: /Poslednje uplate/ })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.reload();
    // I dalje sačuvano (bez "Poslednje uplate") - "Vrati na početno" bez "Sačuvaj" nije ništa promenilo na serveru.
    await expect(page.getByTestId("poslednje-uplate-kartica")).toHaveCount(0);

    // Sada stvarno primeni "Vrati na početno" (+ Sačuvaj) - treba da se vrati na podrazumevano (sve sekcije).
    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    dialog = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await dialog.getByRole("button", { name: "Vrati na početno" }).click();
    await dialog.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("poslednje-uplate-kartica")).toHaveCount(1);

    await page.reload();
    await expect(page.getByTestId("traka-kartica")).toHaveCount(4);
  });

  test("Panel - pojedinačna kartica trake se isključuje/uključuje, redosled unutar trake se menja, bez praznog prostora na telefonu", async ({
    page,
  }) => {
    await page.goto("/pocetna");
    await expect(page.getByTestId("traka-kartica")).toHaveCount(4);

    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    const dialog = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await expect(dialog).toBeVisible();

    // Isključi SAMO "Devizni prilivi" (jedna od 4 kartice trake) - ostale 3 ostaju.
    await dialog.getByRole("switch", { name: /Devizni prilivi/ }).click();
    await dialog.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(dialog).toBeHidden();

    const kartice = page.getByTestId("traka-kartica");
    await expect(kartice).toHaveCount(3);
    await expect(kartice.filter({ hasText: "Devizni prilivi" })).toHaveCount(0);

    // Desktop (1440): preostale 3 kartice popunjavaju ceo red, iste visine, donje ivice u istoj liniji.
    await page.setViewportSize({ width: 1440, height: 900 });
    const dnaDesktop = await kartice.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    expect(new Set(dnaDesktop.map((r) => Math.round(r.bottom))).size, "iste donje ivice na 1440px").toBe(1);
    expect(new Set(dnaDesktop.map((r) => Math.round(r.top))).size, "iste gornje ivice na 1440px").toBe(1);
    const trakaSirina = await page.getByTestId("traka-sa-brojevima").evaluate((el) => el.getBoundingClientRect().width);
    const ukupnaSirinaKartica = dnaDesktop.reduce((zbir, r) => zbir + r.width, 0);
    expect(ukupnaSirinaKartica, "3 kartice popunjavaju ceo red (bez praznog prostora), ne samo 3/4 reda").toBeGreaterThan(
      trakaSirina * 0.95,
    );

    // Telefon (365): grid 2x2 bez prazne 4. ćelije - treća (poslednja preostala) kartica ide preko celog
    // reda (dvostruko šira od prve dve), ne ostaje prazno mesto pored nje.
    await page.setViewportSize({ width: 365, height: 900 });
    const dnaTelefon = await kartice.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    const [prva, druga, treca] = dnaTelefon;
    expect(Math.round(prva.top), "prve dve kartice su u istom redu").toBe(Math.round(druga.top));
    expect(treca.top, "treća kartica je u NAREDNOM redu (ne pored prve dve)").toBeGreaterThan(prva.bottom - 1);
    expect(treca.width, "treća (jedina preostala u svom redu) kartica je preko oba stupca - bez prazne ćelije").toBeGreaterThan(
      prva.width * 1.8,
    );
    await page.setViewportSize({ width: 1440, height: 900 });

    // Opstaje posle ponovnog učitavanja.
    await page.reload();
    await expect(page.getByTestId("traka-kartica")).toHaveCount(3);

    // Vrati "Devizni prilivi" nazad.
    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    const dialog2 = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await dialog2.getByRole("switch", { name: /Devizni prilivi/ }).click();
    await dialog2.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(dialog2).toBeHidden();
    await expect(page.getByTestId("traka-kartica")).toHaveCount(4);

    // Redosled UNUTAR trake: pomeri "Rok za porez i doprinose" sasvim na vrh (tastaturom) - treba da
    // postane PRVA kartica trake (levo na desktopu).
    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    const dialog3 = page.getByRole("dialog", { name: "Prilagodi početnu" });
    for (let i = 0; i < 3; i++) {
      await dialog3.getByRole("button", { name: 'Pomeri "Rok za porez i doprinose" na gore' }).focus();
      await page.keyboard.press("Enter");
    }
    await dialog3.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(dialog3).toBeHidden();
    await expect(page.getByTestId("traka-kartica").first()).toContainText("Rok za porez i doprinose");

    await page.reload();
    await expect(page.getByTestId("traka-kartica").first()).toContainText("Rok za porez i doprinose");

    // Vrati na podrazumevani raspored za sledeće testove/spec fajlove.
    await page.getByRole("button", { name: "Prilagodi početnu" }).click();
    const dialog4 = page.getByRole("dialog", { name: "Prilagodi početnu" });
    await dialog4.getByRole("button", { name: "Vrati na početno" }).click();
    await dialog4.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(dialog4).toBeHidden();
    await expect(page.getByTestId("traka-kartica").first()).toContainText("Naplaćeno u 30 dana");
  });
});
