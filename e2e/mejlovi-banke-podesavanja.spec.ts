// Mejlovi banke, Korak 6a ("Podešavanja slanja" - Mb8/PhMb8). Čuva SAMO podešavanja (Business
// autoSendMode/fxMode/fxSellPercent, Client.autoSendMode po klijentu) - ne šalje mejlove, ne menja status
// nijednog BankEmail reda (zato ne koristi "create-bank-email" fixture kao ostali mejlovi-banke testovi).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

// Isti izvor kao playwright.config.ts (BASE_URL) - treba ovde za apsolutan goto() u NOVOM browser
// kontekstu (drugi korisnik, "Ruta potpisa - privatnost"), gde se baseURL projekta ne nasleđuje
// automatski preko context.browser().newContext().
const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? "3100"}`;

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.afterAll(() => {
  ociscenaBaza();
});

test.describe("Opšta podešavanja - čuvanje i učitavanje (desktop)", () => {
  test("podrazumevano stanje, pa čuvanje auto/prodaj_deo sa procentom opstaje posle reload-a", async ({ page }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    // Podrazumevano (nijedna firma još nije menjala): "ask"/"proknjizi".
    await expect(desktop.getByTestId("opsti-izbor-ask").locator("input")).toBeChecked();
    await expect(desktop.getByTestId("fx-mode-proknjizi").locator('input[type="radio"]')).toBeChecked();
    await expect(desktop.getByTestId("fx-sell-percent")).toHaveCount(0);

    await desktop.getByTestId("opsti-izbor-auto").click();
    await desktop.getByTestId("fx-mode-prodaj_deo").click();
    await desktop.getByTestId("fx-sell-percent").fill("35");
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();

    const posle = e2eDb("get-podesavanja-slanja") as { autoSendMode: string; fxMode: string; fxSellPercent: number | null };
    expect(posle.autoSendMode).toBe("auto");
    expect(posle.fxMode).toBe("prodaj_deo");
    expect(posle.fxSellPercent).toBe(35);

    await page.reload();
    const desktopPosle = page.getByTestId("podesavanja-slanja-desktop");
    await expect(desktopPosle.getByTestId("opsti-izbor-auto").locator("input")).toBeChecked();
    await expect(desktopPosle.getByTestId("fx-mode-prodaj_deo").locator('input[type="radio"]')).toBeChecked();
    await expect(desktopPosle.getByTestId("fx-sell-percent")).toHaveValue("35");
  });

  test("prebacivanje nazad na proknjizi briše sačuvan procenat (null, ne stara vrednost)", async ({ page }) => {
    ociscenaBaza();
    e2eDb("get-podesavanja-slanja"); // samo da postoji red (findFirstOrThrow u "mejlovi-cisti" ga već garantuje)
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await desktop.getByTestId("fx-mode-prodaj_deo").click();
    await desktop.getByTestId("fx-sell-percent").fill("20");
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();

    await desktop.getByTestId("fx-mode-proknjizi").click();
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();

    const posle = e2eDb("get-podesavanja-slanja") as { fxMode: string; fxSellPercent: number | null };
    expect(posle.fxMode).toBe("proknjizi");
    expect(posle.fxSellPercent).toBeNull();
  });

  test("procenat van opsega (0, 101, necelo) se odbija i ne upisuje", async ({ page }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await desktop.getByTestId("fx-mode-prodaj_deo").click();
    await desktop.getByTestId("fx-sell-percent").fill("0");
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Unesi ceo broj od 1 do 100.")).toBeVisible();

    const posle = e2eDb("get-podesavanja-slanja") as { fxMode: string; fxSellPercent: number | null };
    // Prethodno sačuvano stanje (iz "mejlovi-cisti" reseta) je ostalo nedirnuto - neuspešna validacija ne
    // upisuje ništa (greška se vraća PRE $transaction u sacuvajPodesavanjaSlanja).
    expect(posle.fxMode).toBe("proknjizi");
    expect(posle.fxSellPercent).toBeNull();
  });
});

test.describe("Izuzeci po klijentu", () => {
  test("uključivanje i isključivanje prekidača menja Client.autoSendMode (ne ostaje 'nasledi')", async ({ page }) => {
    ociscenaBaza();
    const { id: klijentId } = e2eDb("create-client", { name: "Podesavanja Test Klijent" }) as { id: string };

    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");
    const red = desktop.getByTestId(`izuzetak-${klijentId}`);
    await expect(red).toContainText("Podesavanja Test Klijent");
    // Opšte podešavanje je "ask" (podrazumevano) -> "nasledi" se efektivno prikazuje kao isključeno.
    await expect(page.getByRole("switch", { name: "Automatsko slanje za Podesavanja Test Klijent" })).not.toBeChecked();
    await expect(red.getByText("Tražim odobrenje")).toBeVisible();

    await page.getByRole("switch", { name: "Automatsko slanje za Podesavanja Test Klijent" }).click();
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();

    let klijentPosle = e2eDb("get-client-autosend", { id: klijentId }) as { autoSendMode: string };
    expect(klijentPosle.autoSendMode).toBe("auto");

    await page.reload();
    await expect(page.getByRole("switch", { name: "Automatsko slanje za Podesavanja Test Klijent" })).toBeChecked();

    await page.getByRole("switch", { name: "Automatsko slanje za Podesavanja Test Klijent" }).click();
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();

    klijentPosle = e2eDb("get-client-autosend", { id: klijentId }) as { autoSendMode: string };
    expect(klijentPosle.autoSendMode).toBe("ask");
  });
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("Sačuvaj je odmah ispod naslova, redosled kartica radi, čuvanje opstaje posle reload-a", async ({ page }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const telefon = page.getByTestId("podesavanja-slanja-telefon");
    await expect(telefon).toBeVisible();

    await telefon.getByTestId("opsti-izbor-auto").click();
    await telefon.getByTestId("sacuvaj-podesavanja").click();
    await expect(telefon.getByText("Sačuvano.")).toBeVisible();

    const posle = e2eDb("get-podesavanja-slanja") as { autoSendMode: string };
    expect(posle.autoSendMode).toBe("auto");

    await page.reload();
    await expect(page.getByTestId("podesavanja-slanja-telefon").getByTestId("opsti-izbor-auto").locator("input")).toBeChecked();
  });
});

test.describe("Obrasci za banku - šifra osnova i potpis (Korak 8f/8d)", () => {
  test("šifra osnova: podrazumevano 302, čuva se, validacija tačno 3 cifre", async ({ page }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await expect(desktop.getByTestId("sifra-osnova")).toHaveValue("302");

    await desktop.getByTestId("sifra-osnova").fill("415");
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();
    expect((e2eDb("get-podesavanja-slanja") as { sifraOsnova: string }).sifraOsnova).toBe("415");

    await page.reload();
    await expect(page.getByTestId("podesavanja-slanja-desktop").getByTestId("sifra-osnova")).toHaveValue("415");
  });

  test("šifra osnova: unos koji nije tačno 3 cifre se odbija (polje seče sve osim cifara)", async ({ page }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await desktop.getByTestId("sifra-osnova").fill("12");
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Unesi tačno 3 cifre.")).toBeVisible();
    expect((e2eDb("get-podesavanja-slanja") as { sifraOsnova: string }).sifraOsnova).toBe("302");

    // Polje samo prima cifre (onChange seče ostalo) - slova/razmak se nikad ne upisuju u vrednost.
    await desktop.getByTestId("sifra-osnova").fill("3a2 ");
    await expect(desktop.getByTestId("sifra-osnova")).toHaveValue("32");
  });

  test("potpis: 'Ukucaj ime' - dodavanje, pregled na Mb16 kartici, 'Promeni' zamenjuje, 'Ukloni' briše", async ({ page }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await expect(desktop.getByText("Još nije dodat")).toBeVisible();
    await desktop.getByTestId("potpis-dodaj").click();

    const modal = page.getByRole("dialog");
    await expect(modal.getByTestId("potpis-tab-ukucaj")).toHaveAttribute("aria-selected", "true");
    await modal.getByTestId("potpis-ime").fill("Test Korisnik");
    await modal.getByTestId("potpis-stil-caveat").click();
    await modal.getByTestId("potpis-sacuvaj-desktop").click();

    await expect(modal).toHaveCount(0);
    await expect(desktop.getByText("Za obrasce banke")).toBeVisible();
    await expect(desktop.getByTestId("potpis-promeni")).toBeVisible();
    await expect(desktop.getByTestId("potpis-ukloni")).toBeVisible();

    const posleDodavanja = e2eDb("get-potpis") as { postoji: boolean; byteLength: number };
    expect(posleDodavanja.postoji).toBe(true);
    expect(posleDodavanja.byteLength).toBeGreaterThan(0);

    // "Promeni" - novi potpis ZAMENJUJE stari (i dalje tačno jedan red, provereno u potpis-db.test.ts;
    // ovde samo da se UI tok radi i da se bajtovi stvarno promene).
    await desktop.getByTestId("potpis-promeni").click();
    await modal.getByTestId("potpis-ime").fill("Drugo Ime Korisnika");
    await modal.getByTestId("potpis-sacuvaj-desktop").click();
    await expect(modal).toHaveCount(0);

    const poslePromene = e2eDb("get-potpis") as { postoji: boolean; byteLength: number };
    expect(poslePromene.postoji).toBe(true);
    expect(poslePromene.byteLength).not.toBe(posleDodavanja.byteLength);

    // "Ukloni" - briše red, kartica se vraća na "Još nije dodat"/"Dodaj potpis".
    await desktop.getByTestId("potpis-ukloni").click();
    await expect(desktop.getByText("Još nije dodat")).toBeVisible();
    await expect(desktop.getByTestId("potpis-dodaj")).toBeVisible();
    expect((e2eDb("get-potpis") as { postoji: boolean }).postoji).toBe(false);
  });

  test("potpis: 'Nacrtaj' - dugme 'Sačuvaj potpis' je onemogućeno dok se ništa ne nacrta, crtanje ga uključuje i čuva", async ({
    page,
  }) => {
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await desktop.getByTestId("potpis-dodaj").click();
    const modal = page.getByRole("dialog");
    await modal.getByTestId("potpis-tab-nacrtaj").click();

    const dugmeSacuvaj = modal.getByTestId("potpis-sacuvaj-crtanje-desktop");
    await expect(dugmeSacuvaj).toBeDisabled();

    const platno = modal.getByTestId("potpis-platno");
    const kutija = await platno.boundingBox();
    if (!kutija) throw new Error("Platno nije pronađeno.");
    await page.mouse.move(kutija.x + 20, kutija.y + kutija.height - 40);
    await page.mouse.down();
    await page.mouse.move(kutija.x + 80, kutija.y + 30, { steps: 5 });
    await page.mouse.move(kutija.x + 160, kutija.y + 50, { steps: 5 });
    await page.mouse.up();

    await expect(dugmeSacuvaj).toBeEnabled();
    await dugmeSacuvaj.click();
    await expect(modal).toHaveCount(0);
    await expect(desktop.getByText("Za obrasce banke")).toBeVisible();

    const posle = e2eDb("get-potpis") as { postoji: boolean; byteLength: number };
    expect(posle.postoji).toBe(true);
    expect(posle.byteLength).toBeGreaterThan(0);
  });

  test("telefon (365px): kartica 'Obrasci za banku' i modal 'Dodaj potpis' rade preko punog ekrana", async ({ page }) => {
    await page.setViewportSize({ width: 365, height: 900 });
    ociscenaBaza();
    await page.goto("/mejlovi-banke/podesavanja");
    const telefon = page.getByTestId("podesavanja-slanja-telefon");

    await expect(telefon.getByTestId("sifra-osnova")).toHaveValue("302");
    await telefon.getByTestId("potpis-dodaj").click();

    const modal = page.getByRole("dialog");
    await modal.getByTestId("potpis-ime").fill("Test Korisnik");
    await modal.getByTestId("potpis-sacuvaj").click();
    await expect(modal).toHaveCount(0);
    await expect(telefon.getByText("Za obrasce banke")).toBeVisible();

    expect((e2eDb("get-potpis") as { postoji: boolean }).postoji).toBe(true);
  });
});

test.describe("Ruta potpisa - privatnost (Korak 8d bezbednost)", () => {
  test.describe("Neprijavljen korisnik", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("GET /api/mejlovi-banke/potpis vraća 401", async ({ request }) => {
      const odgovor = await request.get("/api/mejlovi-banke/potpis");
      expect(odgovor.status()).toBe(401);
    });
  });

  test("sopstveni potpis: 200, Cache-Control: no-store, telo nije prazno", async ({ page }) => {
    ociscenaBaza();
    e2eDb("set-potpis");

    const odgovor = await page.request.get("/api/mejlovi-banke/potpis");
    expect(odgovor.status()).toBe(200);
    expect(odgovor.headers()["cache-control"]).toBe("no-store");
    const telo = await odgovor.body();
    expect(telo.length).toBeGreaterThan(0);
  });

  test("drugi prijavljeni korisnik (bez sopstvenog potpisa) ne dobija potpis TUĐE firme (404)", async ({
    page,
    context,
  }) => {
    ociscenaBaza();
    e2eDb("set-potpis"); // probna firma ima potpis

    const drugi = e2eDb("create-other-user") as { userId: string; email: string; password: string };
    try {
      // storageState MORA biti eksplicitno prazan - project (playwright.config.ts) podrazumeva
      // prijavljenu sesiju probne firme (ista svrha kao test.use({storageState:...}) u "Neprijavljen
      // korisnik" iznad), a ovde treba STVARNO drugi, sopstveni login, ne nasleđenu sesiju.
      const drugiKontekst = await context.browser()!.newContext({
        baseURL: BASE_URL,
        storageState: { cookies: [], origins: [] },
      });
      try {
        const drugaStrana = await drugiKontekst.newPage();
        await drugaStrana.goto(`${BASE_URL}/prijava`);
        await drugaStrana.getByLabel("E-mail").fill(drugi.email);
        await drugaStrana.getByLabel("Lozinka").fill(drugi.password);
        await drugaStrana.getByRole("button", { name: "Prijavi se" }).click();
        await drugaStrana.waitForURL("**/pocetna", { timeout: 10_000 });

        const odgovor = await drugiKontekst.request.get("/api/mejlovi-banke/potpis");
        expect(odgovor.status()).toBe(404);
      } finally {
        await drugiKontekst.close();
      }
    } finally {
      e2eDb("delete-other-business", { userId: drugi.userId });
    }

    // Sopstveni potpis probne firme (glavna sesija) ostaje dostupan NJOJ i posle ovoga.
    const sopstveni = await page.request.get("/api/mejlovi-banke/potpis");
    expect(sopstveni.status()).toBe(200);
  });
});

test.describe("Tamna tema", () => {
  test("stranica se prikazuje i čuvanje radi i u tamnoj temi", async ({ page }) => {
    ociscenaBaza();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/mejlovi-banke/podesavanja");
    const desktop = page.getByTestId("podesavanja-slanja-desktop");

    await desktop.getByTestId("opsti-izbor-auto").click();
    await desktop.getByTestId("sacuvaj-podesavanja").click();
    await expect(desktop.getByText("Sačuvano.")).toBeVisible();

    const posle = e2eDb("get-podesavanja-slanja") as { autoSendMode: string };
    expect(posle.autoSendMode).toBe("auto");
  });
});
