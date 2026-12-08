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

test("ceka_odobrenje (Mb3) - 'Pregledaj dokumenta' je stvaran link na /odobri (Korak 'Mejlovi banke 4'), ostala dugmad 'Uskoro', prilozi kao čipovi, adresa istaknuta u telu, pilula u istom redu kao naslov", async ({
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
  const pregledaj = desktop.getByRole("link", { name: /^Pregledaj dokumenta/ });
  await expect(odbaci).toBeDisabled();
  await expect(odbaci).toContainText("Uskoro");
  await expect(pregledaj).toBeVisible();
  await expect(pregledaj).toHaveAttribute("href", `/mejlovi-banke/${id}/odobri`);

  await expect(desktop.getByText("Izmeni", { exact: false })).toContainText("Uskoro");
  // Korak 6d: "Promeni za ovog klijenta" je sada STVARAN link (bez "Uskoro"), ali SAMO kad je klijent
  // poznat - ovaj mejl nema klijenta (posiljaocNaziv, ne clientName), pa se link uopšte ne prikazuje.
  await expect(desktop.getByText("Promeni za ovog klijenta")).toHaveCount(0);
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

// Korak 6d (nekadašnji "privremeni prikaz" iz 6c, zamenjen pravom kompozicijom) - "Promeni podešavanje"
// je sada STVARAN link (ne "Uskoro"), kad je uzrok automatskog slanja "izuzetak klijenta". Ovaj test ima
// STARU istoriju bez zabeleženog uzroka (kao mejlovi poslati pre 6d) - uzrok se IZVODI iz trenutnog
// Client.autoSendMode ("auto" ovde => izuzetak). Pun skup scenarija je u mejlovi-banke-detalj-automatski.spec.ts.
test("poslato_devizni (Mb11) - 'Promeni podešavanje' je STVARAN link kad je uzrok izuzetak klijenta (uzrok izveden iz starе istorije bez zabeleženog uzroka)", async ({
  page,
}) => {
  ociscenaBaza();
  const { id: clientId } = e2eDb("find-client-by-name", { clientName: "Acme" }) as { id: string };
  e2eDb("set-client-autosend", { clientId, autoSendMode: "auto" });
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
  const dugme = desktop.getByRole("link", { name: "Promeni podešavanje" });
  await expect(dugme).toBeVisible();
  await expect(dugme).toHaveAttribute("href", "/mejlovi-banke/podesavanja");
  await expect(desktop.getByRole("link", { name: /Otvori fakturu/ })).toHaveCount(0);
  await expect(desktop.getByText("117,20")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
  e2eDb("set-client-autosend", { clientId, autoSendMode: "nasledi" });
});

// Ispravka (Korak "Mejlovi banke 5"): treba_pomoc BEZ iznosa/valute (AI nije prepoznao priliv) sada ima
// pravi ekran (upozorenje + "Ignoriši mejl"), ne više privremeni placeholder - videti
// e2e/mejlovi-banke-pomoc.spec.ts za pun tok ("Nepoznat tip mejla").
test("treba_pomoc bez iznosa/valute (nepoznat tip) - upozorenje i dugme 'Ignoriši mejl', bez linka na fakturu", async ({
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
  await expect(desktop.getByTestId("ignorisi-mejl")).toBeVisible();
  await expect(desktop.getByRole("link", { name: /Otvori fakturu/ })).toHaveCount(0);
});

// Ispravka (korisnikova prijava, Korak "Mejlovi banke 2" tačka 5): upozorenje "banka traži da se
// dokumenta pošalju na ovu DRUGU adresu" sme da se prikaže SAMO kad se replyTo STVARNO razlikuje od
// senderEmail - polje sa adresom i "Izmeni" ostaju u oba slučaja. Pokriveno na desktopu (>=1280px) i
// telefonu (365px, isti princip kao e2e/mejlovi-banke-vizuelno.spec.ts).
test.describe("'Kome vraćam' - upozorenje o drugoj adresi", () => {
  test.afterAll(() => ociscenaBaza());

  for (const sirina of [1440, 365] as const) {
    const testId = sirina >= 1280 ? "mejl-detalj-desktop" : "mejl-detalj-telefon";

    test(`${sirina}px: ISTA adresa (replyTo = senderEmail, bez obzira na velika/mala slova) - BEZ upozorenja`, async ({
      page,
    }) => {
      ociscenaBaza();
      const { id } = e2eDb("create-bank-email", {
        subject: "Priliv - test ISTA",
        receivedAt: new Date().toISOString(),
        kind: "priliv",
        amount: 50_000,
        currency: "EUR",
        clientName: "Acme",
        status: "ceka_odobrenje",
        senderEmail: "obavestenja@erstebank.rs",
        replyTo: "Obavestenja@ErsteBank.rs",
      }) as { id: string };

      await page.setViewportSize({ width: sirina, height: 900 });
      await page.goto(`/mejlovi-banke/${id}`);
      const detalj = page.getByTestId(testId);
      await expect(detalj.getByText("Adresa za odgovor")).toBeVisible();
      // .first() - "Obavestenja@ErsteBank.rs" (replyTo) se poklapa i sa "obavestenja@erstebank.rs" (senderEmail)
      // u kartici "Mejl banke" (getByText je bez razlike velikih/malih slova) - oba su ispravna, bira se prvi.
      await expect(detalj.getByText("Obavestenja@ErsteBank.rs").first()).toBeVisible();
      await expect(detalj.getByText("Izmeni")).toBeVisible();
      await expect(detalj.getByText("Našao sam je u tekstu mejla", { exact: false })).toHaveCount(0);
    });

    test(`${sirina}px: RAZLIČITA adresa - upozorenje VIDLJIVO, adresa i dalje prikazana`, async ({ page }) => {
      ociscenaBaza();
      const { id } = e2eDb("create-bank-email", {
        subject: "Priliv - test RAZLICITA",
        receivedAt: new Date().toISOString(),
        kind: "priliv",
        amount: 50_000,
        currency: "EUR",
        clientName: "Acme",
        status: "ceka_odobrenje",
        senderEmail: "obavestenja@erstebank.rs",
        replyTo: "devizni.dokumenta@erstebank.rs",
      }) as { id: string };

      await page.setViewportSize({ width: sirina, height: 900 });
      await page.goto(`/mejlovi-banke/${id}`);
      const detalj = page.getByTestId(testId);
      await expect(detalj.getByText("devizni.dokumenta@erstebank.rs").first()).toBeVisible();
      await expect(detalj.getByText("Izmeni")).toBeVisible();
      await expect(detalj.getByText("Našao sam je u tekstu mejla", { exact: false })).toBeVisible();
      // .first() - "obavestenja@erstebank.rs" se pojavljuje i u kartici "Mejl banke" ("Od: ...") i u
      // samom tekstu upozorenja - oba su ispravna, bira se prvi.
      await expect(detalj.getByText("obavestenja@erstebank.rs", { exact: false }).first()).toBeVisible();
    });
  }
});

// Ispravka (korisnikova prijava, Korak "Mejlovi banke 2" tačka 3): kind="priliv" ALI AI nije prepoznao
// iznos/valutu (iznosTekst null) je ranije davalo doslovno "Priliv null" - naslov detalja/mrvice sad je
// subjekat mejla. Lista VEĆ prikazuje subjekat direktno (bank-emails-db.ts MejlRed.subject), nedirnuto -
// provereno ovde samo kao regresiona brava.
test.describe("naslov kad AI nije prepoznao iznos (tip 'priliv', iznosTekst null) - subjekat, NIKAD 'Priliv null'", () => {
  let id = "";
  test.beforeAll(() => {
    ociscenaBaza();
    const r = e2eDb("create-bank-email", {
      subject: "Obaveštenje o prilivu na račun",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: null,
      currency: null,
      clientName: "Acme",
      status: "ceka_odobrenje",
    }) as { id: string };
    id = r.id;
  });
  test.afterAll(() => ociscenaBaza());

  for (const sirina of [1440, 365] as const) {
    const testId = sirina >= 1280 ? "mejl-detalj-desktop" : "mejl-detalj-telefon";

    test(`${sirina}px: lista i detalj prikazuju subjekat, NIKAD 'Priliv null'`, async ({ page }) => {
      await page.setViewportSize({ width: sirina, height: 900 });

      await page.goto("/mejlovi-banke");
      const listaTestId = sirina >= 1280 ? "mejlovi-desktop" : "mejlovi-telefon";
      await expect(page.getByTestId(listaTestId).getByText("Obaveštenje o prilivu na račun")).toBeVisible();
      await expect(page.getByTestId(listaTestId).getByText("Priliv null", { exact: false })).toHaveCount(0);

      await page.goto(`/mejlovi-banke/${id}`);
      const detalj = page.getByTestId(testId);
      await expect(detalj.getByText("Obaveštenje o prilivu na račun").first()).toBeVisible();
      await expect(detalj.getByText("Priliv null", { exact: false })).toHaveCount(0);
    });
  }
});
