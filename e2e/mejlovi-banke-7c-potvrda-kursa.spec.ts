// Mejlovi banke, Korak 7c ("Banka javila kurs - čitanje i potvrda jednim klikom") - integracioni test
// (aik_test) PREKO STVARNOG prijema (api/prijem-mejla), isti princip kao
// mejlovi-banke-7b-odgovor-banke.spec.ts. Markeri E2E_MB_KURS/E2E_MB_KURS_NEPROCITAN su SVOJI za ovaj
// korak (mejl-banke-citanje-kursa.ts), odvojeni od E2E_MB_ODGOVOR_PRODAJA (klasifikacija, 7b) - oba mogu
// biti u istom tekstu mejla.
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
type NalogRed = {
  status: string;
  fxKurs: number | null;
  fxDobijenoRsd: number | null;
  fxKursZabelezenAt: string | null;
  staSamUradio: string[];
  istorija: { label: string; at: string; procitaniKurs?: number | null; procitanoDinari?: number | null }[];
};

function napraviNalogZaProdaju(
  delimicno?: Partial<{ status: string; fxProdatoAmount: number | null; fxKurs: number | null; replyTo: string }>,
) {
  const { id } = e2eDb("create-bank-email", {
    subject: "Priliv na račun",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 240_000,
    currency: "EUR",
    status: delimicno?.status ?? "poslato_banci",
    replyTo: "devizni.dokumenta@erstebank.rs",
    sentAt: new Date().toISOString(),
    fxProdatoAmount: 240_000,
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

// 2.400,00 EUR (240000 para) x 117,20 = 28.128.000 para = 281.280,00 RSD - tačno (isti primer kao Mb13).
const KURS_TEKST = "117,20";
const DINARI_TEKST = "281.280,00";

test("odgovor sa čitljivim kursom daje Mb13 (badge, popunjena polja, Istorija 'Čekam tvoju potvrdu kursa')", async ({
  page,
}) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as NalogRed;
  const dogadjaj = nalog.istorija.find((s) => s.label === "Banka odgovorila");
  expect(dogadjaj?.procitaniKurs).toBe(117.2);
  expect(dogadjaj?.procitanoDinari).toBe(28128000);
  expect(nalog.fxKurs).toBeNull(); // AI čitanje NE upisuje fxKurs direktno.

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Čeka potvrdu")).toBeVisible();
  await expect(detalj.getByText("Čekam tvoju potvrdu kursa")).toBeVisible();
  await expect(detalj.getByTestId("polje-kurs")).toHaveValue(KURS_TEKST);
  // Vrednost koja se parsira/šalje ostaje čist broj (bez " RSD") - sufiks je poseban element pored unosa.
  await expect(detalj.getByTestId("polje-dinari")).toHaveValue(DINARI_TEKST);
  await expect(detalj.getByTestId("polje-dinari-sufiks")).toHaveText("RSD");
  await expect(detalj.getByTestId("potvrdi-kurs")).toBeEnabled();
});

test("potvrda upisuje kurs/dinare i prelazi u Mb14 (flat prikaz, Istorija 'Kurs upisan')", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await detalj.getByTestId("potvrdi-kurs").click();

  await expect(detalj.getByText("Kurs upisan")).toBeVisible();
  await expect(detalj.getByTestId("potvrdi-kurs")).not.toBeVisible();
  await expect(detalj.getByText("117,20", { exact: true })).toBeVisible();
  await expect(detalj.getByText("281.280,00 RSD", { exact: true })).toBeVisible();

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as NalogRed;
  expect(nalog.fxKurs).toBe(117.2);
  expect(nalog.fxDobijenoRsd).toBe(28128000);
  expect(nalog.fxKursZabelezenAt).not.toBeNull();
  expect(nalog.istorija.find((s) => s.label === "Kurs upisan")).toBeDefined();
  expect(nalog.staSamUradio.at(-1)).toBe(
    "Banka je odgovorila. Upisao sam kurs 117,20 i 281.280,00 RSD koje si potvrdio.",
  );
});

test("izmena broja pre potvrde - upisuje IZMENJENU (ispravljenu) vrednost, ne pročitanu", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  // Pročitano je 117,20 (dosledno) - korisnik ispravlja na drugi, i dalje dosledan, par pre potvrde.
  await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  // 2.400,00 EUR x 120 = 288.000,00 RSD.
  await detalj.getByTestId("polje-kurs").fill("120");
  await detalj.getByTestId("polje-dinari").fill("288.000,00");
  await detalj.getByTestId("potvrdi-kurs").click();

  await expect(detalj.getByText("Kurs upisan")).toBeVisible();
  const nalog = e2eDb("get-bank-email", { id: nalogId }) as NalogRed;
  expect(nalog.fxKurs).toBe(120);
  expect(nalog.fxDobijenoRsd).toBe(28800000);
});

test("nedosledni brojevi daju Mb15 (pročitano se ne prihvata), ručni unos radi", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  // 1,00 RSD je očigledno nedosledno sa kursom 117,20 za 2.400,00 EUR.
  await posaljiOdgovorBanke(page, { text: "E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:117,20:1,00" });

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as NalogRed;
  const dogadjaj = nalog.istorija.find((s) => s.label === "Banka odgovorila");
  expect(dogadjaj?.procitaniKurs).toBeNull();
  expect(dogadjaj?.procitanoDinari).toBeNull();

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Čeka potvrdu")).toBeVisible();
  await expect(detalj.getByText("Čekam tvoj unos kursa")).toBeVisible();
  await expect(detalj.getByTestId("polje-kurs")).toHaveValue("");
  // Prazno polje (Mb15): placeholder kao do sada, BEZ posebnog sufiks elementa pored njega.
  await expect(detalj.getByTestId("polje-dinari-sufiks")).not.toBeAttached();
  await expect(detalj.getByTestId("potvrdi-kurs")).toBeDisabled();

  await detalj.getByTestId("polje-kurs").fill(KURS_TEKST);
  await detalj.getByTestId("polje-dinari").fill(DINARI_TEKST);
  // Sufiks se pojavljuje čim polje dobije vrednost, vrednost u polju ostaje čist broj.
  await expect(detalj.getByTestId("polje-dinari-sufiks")).toHaveText("RSD");
  await expect(detalj.getByTestId("polje-dinari")).toHaveValue(DINARI_TEKST);
  await expect(detalj.getByTestId("potvrdi-kurs")).toBeEnabled();
  await detalj.getByTestId("potvrdi-kurs").click();
  await expect(detalj.getByText("Kurs upisan")).toBeVisible();
});

test("AI nije pročitao (E2E_MB_KURS_NEPROCITAN) daje Mb15, ručni unos radi", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  await posaljiOdgovorBanke(page, { text: "E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS_NEPROCITAN" });

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Čekam tvoj unos kursa")).toBeVisible();
  await expect(detalj.getByPlaceholder("Na primer 117,20")).toBeVisible();

  await detalj.getByTestId("polje-kurs").fill(KURS_TEKST);
  await detalj.getByTestId("polje-dinari").fill(DINARI_TEKST);
  await detalj.getByTestId("potvrdi-kurs").click();
  await expect(detalj.getByText("Kurs upisan")).toBeVisible();
});

test("greška servisa pri čitanju kursa (E2E_MB_KURS_GRESKA_SERVISA) - mejl se NE gubi, daje Mb15", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  const { mejlBanke } = await posaljiOdgovorBanke(page, {
    text: "E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS_GRESKA_SERVISA",
  });
  expect(mejlBanke.status).toBe("ignorisano"); // uparivanje samo nije pogođeno padom AI poziva za kurs.

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Čekam tvoj unos kursa")).toBeVisible();
});

test("dupli klik na 'Potvrdi i upiši' ne pravi dva upisa u Istoriji", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju();
  await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  const dugme = detalj.getByTestId("potvrdi-kurs");
  await Promise.all([dugme.click(), dugme.click({ force: true }).catch(() => {})]);
  await expect(detalj.getByText("Kurs upisan")).toBeVisible();

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as NalogRed;
  expect(nalog.istorija.filter((s) => s.label === "Kurs upisan")).toHaveLength(1);
});

test("status 'poslato_automatski' prolazi kroz istu Mb13 -> Mb14 putanju", async ({ page }) => {
  ociscenaBaza();
  const nalogId = napraviNalogZaProdaju({ status: "poslato_automatski" });
  await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

  await page.goto(`/mejlovi-banke/${nalogId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await detalj.getByTestId("potvrdi-kurs").click();
  await expect(detalj.getByText("Kurs upisan")).toBeVisible();

  const nalog = e2eDb("get-bank-email", { id: nalogId }) as NalogRed;
  expect(nalog.status).toBe("poslato_automatski"); // status naloga se NE menja potvrdom kursa.
  expect(nalog.fxKurs).toBe(117.2);
});

test("dinarski priliv (bez prodaje deviza) nije pogođen - kartica 'Prodaja deviza' se ne prikazuje", async ({ page }) => {
  ociscenaBaza();
  const { id: dinarskiId } = e2eDb("create-bank-email", {
    subject: "Priliv na račun",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 100_000,
    currency: "RSD",
    status: "poslato_banci",
    sentAt: new Date().toISOString(),
    fxProdatoAmount: null,
    istorija: [{ label: "Poslato banci", at: new Date().toISOString() }],
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${dinarskiId}`);
  const detalj = page.getByTestId("mejl-detalj-desktop");
  await expect(detalj.getByText("Prodaja deviza")).not.toBeVisible();
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("Mb13 na telefonu - polja/dugmad vidljivi i rade", async ({ page }) => {
    ociscenaBaza();
    const nalogId = napraviNalogZaProdaju();
    await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

    await page.goto(`/mejlovi-banke/${nalogId}`);
    const telefon = page.getByTestId("mejl-detalj-telefon");
    await expect(telefon.getByText("Čeka potvrdu")).toBeVisible();
    await telefon.getByTestId("potvrdi-kurs").click();
    await expect(telefon.getByText("Kurs upisan")).toBeVisible();
  });
});

test.describe("tamna tema", () => {
  test("Mb13 u tamnoj temi - badge i polja i dalje vidljivi", async ({ page }) => {
    ociscenaBaza();
    await page.emulateMedia({ colorScheme: "dark" });
    const nalogId = napraviNalogZaProdaju();
    await posaljiOdgovorBanke(page, { text: `E2E_MB_ODGOVOR_PRODAJA E2E_MB_KURS:${KURS_TEKST}:${DINARI_TEKST}` });

    await page.goto(`/mejlovi-banke/${nalogId}`);
    const detalj = page.getByTestId("mejl-detalj-desktop");
    await expect(detalj.getByText("Čeka potvrdu")).toBeVisible();
    await expect(detalj.getByTestId("polje-kurs")).toHaveValue(KURS_TEKST);
  });
});
