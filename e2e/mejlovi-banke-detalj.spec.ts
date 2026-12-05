// Mejlovi banke - detalj (Korak "Mejlovi banke 1", Mb3/Mb10/Mb11, PhMb3): 3 stanja prikaza +
// "neopisano" (treba_pomoc, bez frejma u ovom koraku) i tretman dugmadi (zadatak tačka 3 - "Uskoro" vs.
// stvarna akcija). Isti princip čišćenja baze kao e2e/mejlovi-banke-lista.spec.ts.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

// Puni tekst/prilozi/pošiljalac tačno kao Mb3 raw HTML (korisnikov nalaz, tačka 6) - "posiljaocNaziv" bez
// klijenta (ne "Acme Inc. (E2E)" iz glavnog e2e seed-a) daje KRAĆI naslov, pa ova fiksna vrednost ujedno
// proverava i tačku 7 (da li je raniji "pilula ispod naslova" bio samo zbog dužine test-imena).
const MB3_TELO =
  "Poštovani,\n\nobaveštavamo vas da je na vaš devizni račun evidentiran priliv od 1.200,00 EUR od pošiljaoca Acme Inc. Radi evidentiranja priliva molimo vas da dostavite fakturu, raspored priliva i nalog za prodaju deviza.\n\nDokumentaciju pošaljite na adresu devizni.dokumenta@erstebank.rs.\n\nSrdačan pozdrav,\nErste Bank, Sektor platnog prometa";

test("ceka_odobrenje (Mb3) - sva dugmad 'Uskoro', onemogućena, prilozi kao čipovi, adresa istaknuta u telu, pilula u istom redu kao naslov", async ({
  page,
}) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 1.200,00 EUR, potrebna dokumentacija",
    body: MB3_TELO,
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    posiljaocNaziv: "Acme Inc.",
    status: "ceka_odobrenje",
    staSamUradio: ["Pročitao sam mejl.", "Povezao sam uplatu sa fakturom."],
    attachments: ["Raspored priliva.pdf", "Prodaja deviza.pdf"],
  });

  await page.goto(`/mejlovi-banke/${id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  const naslov = desktop.getByRole("heading", { name: /Priliv 1.200,00 EUR/ });
  await expect(naslov).toBeVisible();
  await expect(naslov).toContainText("Acme Inc.");
  await expect(naslov).not.toContainText("(E2E)");
  await expect(desktop.getByText("Čeka tvoje odobrenje")).toBeVisible();

  // Prilozi kao čipovi (tačka 6).
  await expect(desktop.getByText("Raspored priliva.pdf")).toBeVisible();
  await expect(desktop.getByText("Prodaja deviza.pdf")).toBeVisible();

  // Adresa za odgovor istaknuta u telu mejla (tačka 5) - pravi <mark>, ne cela rečenica.
  const istaknuto = desktop.locator("mark", { hasText: "devizni.dokumenta@erstebank.rs" });
  await expect(istaknuto).toHaveCount(1);
  await expect(istaknuto).toHaveText("devizni.dokumenta@erstebank.rs");

  // Pilula status u istom redu kao naslov, ne ispod njega (tačka 7) - vertikalna pozicija bliska
  // naslovu (h1), čega se naslov+pilula NIKAD ne odriču (CSS "flex: none" na ".glavaTekst"). NE
  // proveravamo poziciju dugmadi ovde: na standardnoj Playwright širini (1280px, i uopšte do negde
  // ~1500px) dugmad sa "Uskoro" oznakom (tačka 3, šira nego u frejmu koji tu oznaku nema) ne stanu u
  // isti red i PRELAZE u svoj red ispod - potvrđeno ručno (DevTools) na 1280/1440/1920px. Iznad ~1500px
  // sve tri stvari (naslov, pilula, dugmad) stanu u jedan red, identično frejmu.
  const pilula = desktop.getByText("Čeka tvoje odobrenje");
  const pilulaBox = await pilula.boundingBox();
  const naslovBox = await naslov.boundingBox();
  expect(pilulaBox).not.toBeNull();
  expect(naslovBox).not.toBeNull();
  expect(Math.abs((pilulaBox?.y ?? 0) - (naslovBox?.y ?? 0))).toBeLessThan(40);

  const odbaci = desktop.getByRole("button", { name: /^Odbaci/ });
  const pregledaj = desktop.getByRole("button", { name: /^Pregledaj dokumenta/ });
  await expect(odbaci).toBeDisabled();
  await expect(odbaci).toContainText("Uskoro");
  await expect(pregledaj).toBeDisabled();
  await expect(pregledaj).toContainText("Uskoro");

  await expect(desktop.getByText("Izmeni", { exact: false })).toContainText("Uskoro");
  await expect(desktop.getByText("Promeni za ovog klijenta", { exact: false })).toContainText("Uskoro");
});

test("poslato_dinarski BEZ povezane fakture (Mb10) - nema dugmeta 'Otvori fakturu'", async ({ page }) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 300,00 EUR, poslato banci ručno",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 30_000,
    currency: "EUR",
    clientName: "Acme",
    status: "poslato_banci",
    sentAt: new Date().toISOString(),
  });

  await page.goto(`/mejlovi-banke/${id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Poslato banci").first()).toBeVisible();
  await expect(desktop.getByRole("link", { name: /Otvori fakturu/ })).toHaveCount(0);
});

test("poslato_dinarski SA povezanom fakturom (Mb10) - 'Otvori fakturu {broj}' je STVARAN link", async ({
  page,
}) => {
  ociscenaBaza();
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string; broj: string };

  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 1.200,00 EUR, poslato banci automatski",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    clientName: "Acme",
    invoiceNumber: broj,
    status: "poslato_automatski",
    sentAt: new Date().toISOString(),
  });

  await page.goto(`/mejlovi-banke/${id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  const dugme = desktop.getByRole("link", { name: `Otvori fakturu ${broj}` });
  await expect(dugme).toBeVisible();
  await expect(dugme).toBeEnabled();
  await dugme.click();
  await expect(page).toHaveURL(new RegExp(`/fakture/${fakturaId}$`));

  e2eDb("delete-invoice", { id: fakturaId });
});

test("poslato_devizni (Mb11) - 'Promeni podešavanje' OSTAJE 'Uskoro' čak i sa povezanom fakturom", async ({
  page,
}) => {
  ociscenaBaza();
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 120_000,
  }) as { id: string; broj: string };

  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv 1.200,00 EUR, prodati devizi",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    clientName: "Acme",
    invoiceNumber: broj,
    status: "poslato_automatski",
    sentAt: new Date().toISOString(),
    fxProdatoAmount: 120_000,
    fxKurs: 117.2,
    fxDobijenoRsd: 14_064_000,
    istorija: [{ label: "Mejl stigao", at: new Date().toISOString() }],
  });

  await page.goto(`/mejlovi-banke/${id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  const dugme = desktop.getByRole("button", { name: /^Promeni podešavanje/ });
  await expect(dugme).toBeDisabled();
  await expect(dugme).toContainText("Uskoro");
  await expect(desktop.getByRole("link", { name: /Otvori fakturu/ })).toHaveCount(0);
  await expect(desktop.getByText("117,20")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("treba_pomoc ('neopisano', bez frejma u ovom koraku) - samo Mejl banke kartica + rečenica, bez akcije", async ({
  page,
}) => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Nepoznat pošiljalac - potrebna provera",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: null,
    currency: null,
    status: "treba_pomoc",
  });

  await page.goto(`/mejlovi-banke/${id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Detalji za ovaj status dolaze u sledećem koraku.")).toBeVisible();
  await expect(desktop.getByRole("button")).toHaveCount(0);
  await expect(desktop.getByRole("link", { name: /Otvori fakturu/ })).toHaveCount(0);
});
