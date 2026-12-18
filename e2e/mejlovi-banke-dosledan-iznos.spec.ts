// Mejlovi banke - doslednost prikaza iznosa (ispravka posle Koraka 6d): naslov detalja, stavka "Šta sam
// uradio", lista, kartica "Prodaja deviza" i dokumenti (Raspored priliva/Nalog za prodaju deviza) MORAJU
// prikazivati ISTI iznos za jedan mejl - svi čitaju direktno mejl.amount/mejl.fxProdatoAmount (jedini
// izvor), nikad odvojen/ručno upisan tekst. Ovo je regresiona brava protiv greške otkrivene u probnim
// podacima za snimke Koraka 6d (amount=1.800.000 para dok je staSamUradio/subject ručno pisan tekst
// pogrešno govorio "180.000,00" umesto "18.000,00") - STVARAN tok (api/prijem-mejla) ovde dokazuje da je
// aplikacija interno dosledna (iznosTekst iz mejla se parsira u amount PA ISTI iznosTekst ide u rečenicu
// "Prepoznao sam priliv od ..." - isti izvor, mejl-banke-citanje.ts/mejl-banke-obrada-db.ts).
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl, sintetickiPrilogPoznatogObavestenja } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

type Inbound = { inboundSlug: string; inboundCode: string };

async function posaljiPriliv(page: Page, subject: string, iznosTekst: string, valuta: string, posiljalac: string) {
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as Inbound;
  const odgovor = await posaljiMejl(
    page,
    inboundSlug,
    inboundCode,
    osnovnoTelo({
      subject,
      text: `E2E_MB_PRILIV:${iznosTekst}:${valuta}:${posiljalac}`,
      // Korak 9i-1: podrazumevano Reply-To ISTO kao pošiljalac (ovaj fajl ne menja "from") - adresa se čita
      // odatle kad tekst ne navodi ulogu eksplicitno.
      replyTo: "obavestenja@erstebank.rs",
      attachments: await sintetickiPrilogPoznatogObavestenja(subject, valuta === "RSD"),
    }),
  );
  return (await odgovor.json()) as { mejlBanke: { status: string; bankEmailId: string } };
}

// Korak 8g: dinarski priliv NIKAD ne kvalifikuje se za automatsko slanje (partija knjiženja zahteva ručni
// unos, vidi e2e/mejlovi-banke-auto-slanje.spec.ts test "a") - ova provera doslednosti iznosa i dalje važi
// za dinarski, samo kroz RUČNO odobravanje (status "poslato_banci" umesto "poslato_automatski").
test("dinarski priliv (18.000,00 RSD) - naslov, 'Šta sam uradio', lista i dokument 'Raspored priliva' prikazuju ISTI iznos", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1) - slanje (i dinarsko) sad zahteva sačuvan potpis firme.
  e2eDb("set-potpis");
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Dinarska",
    valuta: "RSD",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 18_000_00,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Doslednost iznosa - dinarski", "18.000,00", "RSD", "Dinarska Firma (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const odobriDesktop = page.getByTestId("odobri-desktop");
  await odobriDesktop.locator("input:not([type='checkbox'])").nth(1).fill("1-900-11");
  await odobriDesktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${mejlBanke.bankEmailId}/poslato`);

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByRole("heading")).toContainText("18.000,00 RSD");
  await expect(desktop.getByText("Prepoznao sam priliv od 18.000,00 RSD.")).toBeVisible();
  await expect(desktop.getByText("180.000,00", { exact: false })).toHaveCount(0);

  await page.goto("/mejlovi-banke");
  await expect(page.getByTestId("mejlovi-desktop").getByText("18.000,00 din")).toBeVisible();

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/dokument/raspored-priliva`);
  await expect(page.getByText("18.000,00 RSD")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});

// Korak 9i-2: automatsko slanje NIKAD ne prodaje devize - "Prodaj ceo iznos" je sad UVEK eksplicitan
// izbor korisnika na ekranu ručnog odobravanja (Mb24-26), zato ovaj scenario ide kroz RUČNO odobravanje
// (status "poslato_banci" umesto "poslato_automatski" - isto prilagođavanje kao dinarski test iznad).
test("devizni priliv sa prodajom (2.400,00 EUR, izbor 'Prodaj ceo iznos') - naslov, 'Šta sam uradio', lista, 'Prodaja deviza' i dokument 'Nalog za prodaju deviza' prikazuju ISTI iznos", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 240_000,
  }) as { id: string };

  const { mejlBanke } = await posaljiPriliv(page, "Doslednost iznosa - devizni", "2.400,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("ceka_odobrenje");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/odobri`);
  const odobriDesktop = page.getByTestId("odobri-desktop");
  await odobriDesktop.getByRole("button", { name: /Prodaj ceo iznos/ }).click();
  await odobriDesktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${mejlBanke.bankEmailId}/poslato`);

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByRole("heading")).toContainText("2.400,00 EUR");
  await expect(desktop.getByText("Prepoznao sam priliv od 2.400,00 EUR.")).toBeVisible();
  await expect(desktop.getByText("Poslao sam banci nalog da proda ceo priliv.", { exact: false })).toBeVisible();
  const prodatoRed = desktop.getByText("Prodato", { exact: true }).locator("..");
  await expect(prodatoRed.getByText("2.400,00 EUR")).toBeVisible();

  await page.goto("/mejlovi-banke");
  await expect(page.getByTestId("mejlovi-desktop").getByText("2.400,00 €")).toBeVisible();

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}/dokument/prodaja-deviza`);
  await expect(page.getByText("Iznos za prodaju (100 %)")).toBeVisible();
  await expect(page.getByText("2.400,00").first()).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});
