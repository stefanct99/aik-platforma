// Mejlovi banke, Korak 9j ("Podesi u banci" Mb32, "Automatsko prosleđivanje" Mb33/Mb34/Mb35) - uputstva i
// Gmail potvrdni kod. Isti princip prijema kao e2e/mejlovi-banke-prijem.spec.ts (posaljiMejl preko
// /api/prijem-mejla), ovde za Gmail-ov potvrdni mejl (gmail-prosledjivanje.ts), ne mejl banke.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
  e2eDb("obrisi-gmail-potvrdni-kod");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test("'Podesi u banci' (Mb32) - adresa, gotov tekst zahteva, veza ka automatskom prosleđivanju", async ({ page }) => {
  ociscenaBaza();
  await page.goto("/mejlovi-banke/uputstvo/podesi-u-banci");
  const desktop = page.getByTestId("podesi-u-banci-desktop");

  await expect(desktop.getByRole("heading", { name: "Mejlovi banke" })).toBeVisible();
  await expect(desktop.getByText("Podesi u banci").first()).toBeVisible();
  await expect(desktop.getByText("Kopiraj našu adresu")).toBeVisible();
  await expect(desktop.getByText(/molim vas da adresu za elektronsku komunikaciju/)).toBeVisible();
  await expect(desktop.getByRole("button", { name: "Kopiraj tekst" })).toBeVisible();
  await expect(desktop.getByRole("link", { name: "Otvori automatsko prosleđivanje" })).toHaveAttribute(
    "href",
    "/mejlovi-banke/uputstvo/prosledjivanje",
  );
  await expect(desktop.getByRole("link", { name: "Nazad na mejlove banke" })).toHaveAttribute("href", "/mejlovi-banke");
});

test("'Automatsko prosleđivanje' (Mb33/35) - Gmail podrazumevan, čekanje koda, prelazak na Outlook", async ({ page }) => {
  ociscenaBaza();
  await page.goto("/mejlovi-banke/uputstvo/prosledjivanje");
  const desktop = page.getByTestId("prosledjivanje-desktop");

  await expect(desktop.getByRole("heading", { name: "Automatsko prosleđivanje" })).toBeVisible();
  // "Dodaj adresu za prosleđivanje" se pojavljuje i kao naslov koraka I unutar opisa koraka ispod njega
  // (citiran naziv dugmeta iz Gmail-a) - exact:true pogađa SAMO naslov koraka.
  await expect(desktop.getByText("Dodaj adresu za prosleđivanje", { exact: true })).toBeVisible();
  await expect(desktop.getByText("Čekam kod od Gmaila")).toBeVisible();
  await expect(desktop.getByRole("button", { name: "Kopiraj kod" })).toHaveCount(0);

  await desktop.getByRole("button", { name: "Outlook" }).click();
  await expect(desktop.getByText("Napravi pravilo")).toBeVisible();
  await expect(desktop.getByRole("link", { name: "Otvori Podesi u banci" })).toHaveAttribute(
    "href",
    "/mejlovi-banke/uputstvo/podesi-u-banci",
  );
  await expect(
    desktop.getByText("Prosleđuj samo automatski preko filtera. Ako mejl banke ručno proslediš (Prosledi)"),
  ).toBeVisible();
});

test("Gmail potvrdni mejl (pravi pošiljalac) stigne preko /api/prijem-mejla - kod se pojavi na ekranu BEZ ručnog osvežavanja (čekanje), NE ide u mejlove banke", async ({
  page,
}) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as { inboundSlug: string; inboundCode: string };

  await page.goto("/mejlovi-banke/uputstvo/prosledjivanje");
  const desktop = page.getByTestId("prosledjivanje-desktop");
  await expect(desktop.getByText("Čekam kod od Gmaila")).toBeVisible();

  const odgovor = await posaljiMejl(
    page,
    inboundSlug,
    inboundCode,
    osnovnoTelo({
      from: "Gmail Team <forwarding-noreply@google.com>",
      subject: "Gmail Forwarding Confirmation - Receive Mail from neko@primer.rs",
      text: "neko@primer.rs has requested to automatically forward mail to your address. Confirmation code: 741852. If you aren't able to access the link, you can send the confirmation code 741852 to neko@primer.rs.",
    }),
  );
  expect(odgovor.ok()).toBe(true);
  expect(await odgovor.json()).toEqual({ ok: true, gmailPotvrda: true });

  // Čekanje (interval osvežavanja na ekranu je 4s) - bez ručnog reload-a stranice.
  await expect(desktop.getByText("Stigao je kod od Gmaila. Upiši ga u Gmail da potvrdiš adresu.")).toBeVisible({
    timeout: 8_000,
  });
  await expect(desktop.getByText("741852")).toBeVisible();
  await expect(desktop.getByRole("button", { name: "Kopiraj kod" })).toBeVisible();

  // Korak 9j tačka 3: NIKAD ne ulazi u mejlove banke (ni listu ni "Treba pomoć").
  const brojBankEmail = e2eDb("broj-bank-email-e2e-firma") as { broj: number };
  expect(brojBankEmail.broj).toBe(0);
});
