// Mejlovi banke - Korak 8b, ispravke posle prvog stvarnog testa (zadatak tačka 2): dugačak naziv
// klijenta/nalogodavca NE SME da polomi red u tabeli liste (projektno pravilo - tekst u redu tabele se
// nikad ne lomi, treba ELIPSA), a oznaka statusa u naslovu detalja MORA ostati cela vidljiva (ili ide
// ispod naslova, nikad odsečena sa desne strane / sa horizontalnim skrolom). Isti princip provere
// (bez skrola, boundingBox) kao e2e/mejlovi-banke-vizuelno.spec.ts (telefon/tamna tema petlja).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

// Sintetičko, namerno dugačko ime (NIJE iz pravog PDF-a/test-mejlovi/ - izmišljeno, isti princip kao
// "Acme" u ostatku paketa) - dovoljno dugačko da na uobičajenim širinama ekrana zahteva skraćivanje.
const DUGACKO_IME = "Acme Globalna Trgovinska Korporacija za Spoljnu Trgovinu i Logistiku d.o.o.";

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

let mejlId = "";

test.beforeAll(() => {
  ociscenaBaza();
  const { id } = e2eDb("create-bank-email", {
    subject: "Obaveštenje o deviznom prilivu",
    receivedAt: new Date().toISOString(),
    kind: "priliv",
    amount: 24528,
    currency: "USD",
    posiljaocNaziv: DUGACKO_IME,
    status: "treba_pomoc",
  }) as { id: string };
  mejlId = id;
});
test.afterAll(() => ociscenaBaza());

async function bezHorizontalnogSkrola(page: import("@playwright/test").Page) {
  const { skrol, klijent } = await page.evaluate(() => ({
    skrol: document.documentElement.scrollWidth,
    klijent: document.documentElement.clientWidth,
  }));
  expect(skrol).toBeLessThanOrEqual(klijent + 1);
}

for (const tema of ["light", "dark"] as const) {
  test(`${tema}: lista (desktop) - dugačak naziv klijenta se skraćuje sa tri tačke, red ostaje jednored`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/mejlovi-banke");

    const red = page.getByTestId("mejlovi-desktop").getByText(DUGACKO_IME);
    await expect(red).toBeVisible();

    // Ime se vizuelno skraćuje (ellipsis): element je ŠIRI iznutra (scrollWidth) nego što prikazuje
    // (clientWidth) - dokaz da je tekst zaista odsečen, ne samo da CSS pravilo postoji.
    const { scrollW, clientW, visinaReda } = await red.evaluate((el) => ({
      scrollW: el.scrollWidth,
      clientW: el.clientWidth,
      visinaReda: el.getBoundingClientRect().height,
    }));
    expect(scrollW).toBeGreaterThan(clientW);
    // Red ostaje jednored (ne lomi se u više linija) - visina bliska jednoj liniji teksta.
    expect(visinaReda).toBeLessThan(30);

    await expect(red).toHaveCSS("white-space", "nowrap");
    await expect(red).toHaveCSS("text-overflow", "ellipsis");

    await bezHorizontalnogSkrola(page);
  });

  test(`${tema}: detalj (desktop) - oznaka statusa u naslovu ostaje cela vidljiva, bez skrola`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/mejlovi-banke/${mejlId}`);

    const naslov = page.getByTestId("mejl-detalj-desktop").locator("h1");
    await expect(naslov).toContainText(DUGACKO_IME);

    const pilula = page.getByTestId("mejl-detalj-desktop").getByText("Treba mi tvoja pomoć");
    await expect(pilula).toBeVisible();

    const box = await pilula.boundingBox();
    expect(box).not.toBeNull();
    const sirinaEkrana = await page.evaluate(() => document.documentElement.clientWidth);
    // Pilula se ne sme odseći sa desne strane ekrana/okvira.
    expect(box!.x + box!.width).toBeLessThanOrEqual(sirinaEkrana + 1);
    expect(box!.x).toBeGreaterThanOrEqual(0);

    await bezHorizontalnogSkrola(page);
  });

  test(`${tema}/telefon: detalj - oznaka statusa ostaje cela vidljiva (ispod naslova ako ne staje), bez skrola`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/mejlovi-banke/${mejlId}`);

    const pilula = page.getByTestId("mejl-detalj-telefon").getByText("Treba mi tvoja pomoć");
    await expect(pilula).toBeVisible();

    const box = await pilula.boundingBox();
    expect(box).not.toBeNull();
    const sirinaEkrana = await page.evaluate(() => document.documentElement.clientWidth);
    expect(box!.x + box!.width).toBeLessThanOrEqual(sirinaEkrana + 1);
    expect(box!.x).toBeGreaterThanOrEqual(0);

    await bezHorizontalnogSkrola(page);
  });

  test(`${tema}/telefon: lista - dugačak naziv klijenta ne izaziva horizontalni skrol`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/mejlovi-banke");

    await expect(page.getByTestId("mejlovi-telefon").getByText(DUGACKO_IME, { exact: false })).toBeVisible();
    await bezHorizontalnogSkrola(page);
  });
}
