// Mejlovi banke, Korak 7b ("prepoznavanje odgovora banke na nalog za prodaju deviza") - integracioni
// test (aik_test) PREKO STVARNOG prijema (api/prijem-mejla), isti princip kao
// mejlovi-banke-7a-podrazumevana-prodaja.spec.ts. Kandidat (nalog za prodaju deviza) se postavlja
// direktno preko "create-bank-email" (Mejlovi banke 1 fixture) - brže i ne zavisi od Koraka 7a toka,
// isti princip kao e2e/mejlovi-banke-pomoc.spec.ts.
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

type Inbound = { inboundSlug: string; inboundCode: string };
type MejlBankeOdgovor = { mejlBanke: { status: string; bankEmailId: string } };

function napraviNalogZaProdaju(delimicno?: Partial<{ fxProdatoAmount: number | null; fxKurs: number | null; replyTo: string }>) {
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv na račun",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 120_000,
    currency: "EUR",
    status: "poslato_banci",
    replyTo: "devizni.dokumenta@erstebank.rs",
    sentAt: new Date().toISOString(),
    fxProdatoAmount: 120_000,
    fxKurs: null,
    istorija: [{ label: "Poslato banci", at: new Date().toISOString() }],
    ...delimicno,
  }) as { id: string };
  return id;
}

async function posaljiOdgovorBanke(
  page: Page,
  telo?: Partial<{ from: string; subject: string; text: string; messageId: string }>,
) {
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as Inbound;
  const odgovor = await posaljiMejl(
    page,
    inboundSlug,
    inboundCode,
    osnovnoTelo({
      from: "Erste Bank <devizni.dokumenta@erstebank.rs>",
      subject: "Re: Nalog za prodaju deviza",
      text: "E2E_MB_ODGOVOR_PRODAJA - vaš nalog za prodaju deviza je primljen.",
      ...telo,
    }),
  );
  return (await odgovor.json()) as MejlBankeOdgovor;
}

test("tačno jedan kandidat - vezuje se: Istorija naloga pokazuje 'Banka odgovorila', Mb15 (kurs nepročitan)", async ({
  page,
}) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();

  const { mejlBanke } = await posaljiOdgovorBanke(page);
  expect(mejlBanke.status).toBe("ignorisano");

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as {
    status: string;
    fxKurs: number | null;
    istorija: { label: string }[];
  };
  expect(nalog.status).toBe("poslato_banci"); // status NALOGA se ne menja
  expect(nalog.fxKurs).toBeNull(); // 7b sam NE upisuje kurs (7c čitanje nije poslalo marker pa je "nepročitano")
  expect(nalog.istorija.some((s) => s.label === "Banka odgovorila")).toBe(true);

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Banka odgovorila", { exact: true })).toBeVisible();
  // Korak 7c: pošto je banka odgovorila ali kurs NIJE pročitan (bez E2E_MB_KURS markera), kartica
  // "Prodaja deviza" prelazi na Mb15 (čeka RUČNI unos), ne na stari ravni prikaz "Čeka banku".
  await expect(detalj.getByText("Čeka potvrdu")).toBeVisible();
  await expect(detalj.getByText("Čekam tvoj unos kursa")).toBeVisible();

  // Mejl odgovora SAM je sačuvan i vidljiv (ne gubi se) - status "ignorisano" (postojeći obrazac).
  const mejlOdgovora = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { status: string; kind: string };
  expect(mejlOdgovora.status).toBe("ignorisano");
  expect(mejlOdgovora.kind).toBe("odgovor_na_prodaju");
});

test("dva kandidata - odgovor ide na 'Nepoznat tip' sa prilagođenim upozorenjem, nijedan nalog nije vezan", async ({
  page,
}) => {
  ociscenaBaza();
  const nalog1 = napraviNalogZaProdaju();
  const nalog2 = napraviNalogZaProdaju();

  const { mejlBanke } = await posaljiOdgovorBanke(page);
  expect(mejlBanke.status).toBe("treba_pomoc");

  for (const id of [nalog1, nalog2]) {
    const nalog = e2eDb("get-bank-email", { id }) as { istorija: { label: string }[] };
    expect(nalog.istorija.some((s) => s.label === "Banka odgovorila")).toBe(false);
  }

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Ne mogu sigurno da povežem ovaj odgovor banke")).toBeVisible();
  await expect(desktop.getByTestId("ignorisi-mejl")).toBeVisible();
});

test("pogrešan domen pošiljaoca (lookalike) - odgovor ide na 'Nepoznat tip', nalog nije vezan", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();

  const { mejlBanke } = await posaljiOdgovorBanke(page, {
    from: "Lažna banka <devizni.dokumenta@erstebank.rs.evil.com>",
  });
  expect(mejlBanke.status).toBe("treba_pomoc");

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as { istorija: { label: string }[] };
  expect(nalog.istorija.some((s) => s.label === "Banka odgovorila")).toBe(false);

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Ne mogu sigurno da povežem ovaj odgovor banke")).toBeVisible();
});

test("replay - identičan odgovor (isti messageId) se ne duplira, Istorija naloga ima samo JEDAN događaj", async ({
  page,
}) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  const messageId = `<ponovljen-7b-${Date.now()}@erstebank.rs>`;

  const prvi = await posaljiOdgovorBanke(page, { messageId });
  expect(prvi.mejlBanke.status).toBe("ignorisano");

  const drugi = await posaljiOdgovorBanke(page, { messageId });
  expect(drugi.mejlBanke.bankEmailId).toBe(prvi.mejlBanke.bankEmailId);

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as { istorija: { label: string }[] };
  expect(nalog.istorija.filter((s) => s.label === "Banka odgovorila")).toHaveLength(1);
});

test("akcija 'Ignoriši mejl' radi i na ekranu 'Nepoznat tip' odgovora banke (bez novog frejma)", async ({ page }) => {
  ociscenaBaza();
  const { mejlBanke } = await posaljiOdgovorBanke(page); // nula kandidata - treba_pomoc
  expect(mejlBanke.status).toBe("treba_pomoc");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await desktop.getByTestId("ignorisi-mejl").click();
  await expect(desktop.getByText("Nije sigurno povezan sa nijednim nalogom za prodaju deviza.")).toBeVisible();
  const mejlPosle = e2eDb("get-bank-email", { id: mejlBanke.bankEmailId }) as { status: string };
  expect(mejlPosle.status).toBe("ignorisano");
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("tačno jedan kandidat na telefonu - Istorija pokazuje 'Banka odgovorila'", async ({ page }) => {
    ociscenaBaza();
    const nalogId = napraviNalogZaProdaju();
    await posaljiOdgovorBanke(page);

    await page.goto(`/mejlovi-banke/${nalogId}`);
    const telefon = page.getByTestId("mejl-detalj-telefon");
    await expect(telefon.getByText("Banka odgovorila", { exact: true })).toBeVisible();
  });

  test("Nepoznat tip (odgovor banke) na telefonu - upozorenje i 'Ignoriši mejl'", async ({ page }) => {
    ociscenaBaza();
    const { mejlBanke } = await posaljiOdgovorBanke(page); // nula kandidata
    expect(mejlBanke.status).toBe("treba_pomoc");

    await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
    const telefon = page.getByTestId("mejl-detalj-telefon");
    await expect(telefon.getByText("Ne mogu sigurno da povežem ovaj odgovor banke")).toBeVisible();
    await expect(telefon.getByTestId("ignorisi-mejl")).toBeVisible();
  });
});

test.describe("tamna tema", () => {
  test("Nepoznat tip (odgovor banke) u tamnoj temi - upozorenje i dalje čitljivo/vidljivo", async ({ page }) => {
    ociscenaBaza();
    await page.emulateMedia({ colorScheme: "dark" });
    const { mejlBanke } = await posaljiOdgovorBanke(page); // nula kandidata
    expect(mejlBanke.status).toBe("treba_pomoc");

    await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
    const desktop = page.getByTestId("mejl-detalj-desktop");
    await expect(desktop.getByText("Ne mogu sigurno da povežem ovaj odgovor banke")).toBeVisible();
  });
});
