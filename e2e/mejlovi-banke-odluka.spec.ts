// Mejlovi banke, Korak 6b (Mb9/PhMb9, prozor "Kako da obrađujem mejlove banke?") - prozor se prikazuje
// SAMO pri ulasku u /mejlovi-banke (listu), kad Business.autoSendOdlukaDonetaAt nije doneta. Opšte
// čišćenje "mejlovi-cisti" (e2e/db.ts) ostavlja odluku VEĆ donetom (da ne bi iskakala u ostalim
// mejlovi-banke testovima) - ovaj fajl je JEDINI koji je namerno postavlja na null preko
// "set-odluka-doneta", za svoje scenarije.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

function odlukaNijeDoneta() {
  ociscenaBaza();
  e2eDb("set-odluka-doneta", { doneta: false });
}

test.afterAll(() => {
  ociscenaBaza();
});

test.describe("Prikazivanje prozora (desktop)", () => {
  test("prikazuje se kad odluka nije doneta, zatvara se i ne prikazuje ponovo posle reload-a", async ({ page }) => {
    odlukaNijeDoneta();
    await page.goto("/mejlovi-banke");
    await expect(page.getByRole("dialog", { name: "Kako da obrađujem mejlove banke?" })).toBeVisible();

    await page.getByTestId("odluka-ostavi-desktop").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("ne prikazuje se na ekranu Podešavanja slanja, čak ni kad odluka nije doneta", async ({ page }) => {
    odlukaNijeDoneta();
    await page.goto("/mejlovi-banke/podesavanja");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("podesavanja-slanja-desktop")).toBeVisible();
  });
});

test.describe("Uključi automatsku obradu", () => {
  test("upisuje TAČNO izabran autoSendMode (ne podrazumevan) i ne dira Business.fxMode/fxSellPercent", async ({
    page,
  }) => {
    odlukaNijeDoneta();
    // Namerno postavljena prepoznatljiva vrednost PRE otvaranja prozora (regresiona brava, zadatak tačka
    // 6e Koraka 9k) - prozor (Mb9) više ne nudi izbor "šta radim sa devizama" (kartica je uklonjena), pa
    // "Uključi" grana više ne sme da upiše fxMode/fxSellPercent.
    e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "prodaj_deo", fxSellPercent: 77 });
    await page.goto("/mejlovi-banke");
    const dijalog = page.getByRole("dialog");
    await expect(dijalog).toBeVisible();

    // Podrazumevano predloženo je "ask" (samo predlog) - ovde se namerno bira DRUGA vrednost ("ask" je
    // ovde već izabrano preko fixture-a iznad, pa se bira suprotno - "auto") da se dokaže da se upisuje
    // izbor iz prozora, ne fiksna podrazumevana vrednost.
    await dijalog.getByTestId("opsti-izbor-auto").click();
    await dijalog.getByTestId("odluka-ukljuci-desktop").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const posle = e2eDb("get-podesavanja-slanja") as {
      autoSendMode: string;
      fxMode: string;
      fxSellPercent: number | null;
      odlukaDoneta: boolean;
    };
    expect(posle.autoSendMode).toBe("auto");
    expect(posle.fxMode).toBe("prodaj_deo");
    expect(posle.fxSellPercent).toBe(77);
    expect(posle.odlukaDoneta).toBe(true);

    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("nema karticu 'Devizni priliv', 'Kad stigne mejl banke' zauzima punu širinu, pregled prati novi tekst", async ({
    page,
  }) => {
    odlukaNijeDoneta();
    await page.goto("/mejlovi-banke");
    const dijalog = page.getByRole("dialog");
    await expect(dijalog).toBeVisible();

    await expect(dijalog.getByText("Devizni priliv: šta radim sa novcem")).toHaveCount(0);
    await expect(dijalog.getByTestId("odluka-fx-proknjizi")).toHaveCount(0);
    await expect(dijalog.getByTestId("odluka-fx-prodaj_sve")).toHaveCount(0);

    // Podrazumevano predloženo u prozoru (zadatak): "auto" - pregled prati taj izbor.
    await expect(
      dijalog.getByText(
        "Kad banka javi priliv, pročitam mejl, popunim dokumenta i pošaljem ih banci. Dobiješ mejl kad je gotovo. Devize ostaju na deviznom računu dok ih ti ne prodaš.",
      ),
    ).toBeVisible();

    await dijalog.getByTestId("opsti-izbor-ask").click();
    await expect(
      dijalog.getByText(
        "Kad banka javi priliv, pripremim dokumenta i sačekam tvoje odobrenje. Devizni priliv ostaje na računu dok ne odlučiš da li i koliko prodaješ.",
      ),
    ).toBeVisible();
  });
});

test.describe("Ostavi odobravanje", () => {
  test("ne menja autoSendMode/fxMode, samo upisuje da je odluka doneta", async ({ page }) => {
    odlukaNijeDoneta(); // "mejlovi-cisti" (unutar ovoga) ostavlja autoSendMode:"ask", fxMode:"proknjizi"
    await page.goto("/mejlovi-banke");
    const dijalog = page.getByRole("dialog");
    await expect(dijalog).toBeVisible();

    // Namerno se menja izbor U PROZORU (auto), pa se ipak klikne "Ostavi" - dokazuje da se baš ništa ne
    // upisuje bez obzira šta je trenutno izabrano u prozoru.
    await dijalog.getByTestId("opsti-izbor-auto").click();
    await dijalog.getByTestId("odluka-ostavi-desktop").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const posle = e2eDb("get-podesavanja-slanja") as { autoSendMode: string; fxMode: string; odlukaDoneta: boolean };
    expect(posle.autoSendMode).toBe("ask");
    expect(posle.fxMode).toBe("proknjizi");
    expect(posle.odlukaDoneta).toBe(true);
  });
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("dugme 'Uključi automatsku obradu' je iznad 'Ostavi odobravanje', puna širina, i upisuje podrazumevano", async ({
    page,
  }) => {
    odlukaNijeDoneta();
    await page.goto("/mejlovi-banke");
    const ukljuci = page.getByTestId("odluka-ukljuci");
    const ostavi = page.getByTestId("odluka-ostavi");
    await expect(ukljuci).toBeVisible();
    await expect(ostavi).toBeVisible();

    const boxUkljuci = await ukljuci.boundingBox();
    const boxOstavi = await ostavi.boundingBox();
    expect(boxUkljuci).not.toBeNull();
    expect(boxOstavi).not.toBeNull();
    expect(boxUkljuci!.y).toBeLessThan(boxOstavi!.y);
    expect(boxUkljuci!.width).toBeGreaterThan(300);
    expect(boxOstavi!.width).toBeGreaterThan(300);

    // Podrazumevano predloženo u prozoru (zadatak): "auto", bez diranja opcija. Prozor više ne nudi izbor
    // "šta radim sa devizama" (Korak 9k) - fxMode ostaje netaknut, šta god "mejlovi-cisti" reset ostavio.
    await ukljuci.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const posle = e2eDb("get-podesavanja-slanja") as { autoSendMode: string; fxMode: string };
    expect(posle.autoSendMode).toBe("auto");
    expect(posle.fxMode).toBe("proknjizi");
  });
});

test.describe("Tamna tema", () => {
  test("prozor se prikazuje i 'Ostavi odobravanje' radi i u tamnoj temi", async ({ page }) => {
    odlukaNijeDoneta();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/mejlovi-banke");
    const dijalog = page.getByRole("dialog");
    await expect(dijalog).toBeVisible();

    await dijalog.getByTestId("odluka-ostavi-desktop").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const posle = e2eDb("get-podesavanja-slanja") as { odlukaDoneta: boolean };
    expect(posle.odlukaDoneta).toBe(true);
  });
});

test.describe("Dupli klik", () => {
  test("ne pravi grešku, krajnje stanje je JEDNA odluka (atomski updateMany)", async ({ page }) => {
    odlukaNijeDoneta();
    await page.goto("/mejlovi-banke");
    const dugme = page.getByTestId("odluka-ukljuci-desktop");
    await expect(dugme).toBeVisible();

    // Isti obrazac kao e2e/mejlovi-banke-odobri.spec.ts ("Odobri i pošalji banci" dupli klik) - dva klika
    // "u trku", kratak timeout da brzo ne uspe ako je dugme u međuvremenu onemogućeno/prozor zatvoren.
    await Promise.allSettled([
      dugme.click({ timeout: 3_000 }),
      dugme.click({ force: true, timeout: 3_000 }),
    ]);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const posle = e2eDb("get-podesavanja-slanja") as { autoSendMode: string; fxMode: string; odlukaDoneta: boolean };
    expect(posle.autoSendMode).toBe("auto");
    expect(posle.fxMode).toBe("proknjizi");
    expect(posle.odlukaDoneta).toBe(true);
  });
});
