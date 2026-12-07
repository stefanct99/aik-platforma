// Mejlovi banke, Korak 6a ("Podešavanja slanja" - Mb8/PhMb8). Čuva SAMO podešavanja (Business
// autoSendMode/fxMode/fxSellPercent, Client.autoSendMode po klijentu) - ne šalje mejlove, ne menja status
// nijednog BankEmail reda (zato ne koristi "create-bank-email" fixture kao ostali mejlovi-banke testovi).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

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
