// Prijemna tačka za mejl sa rešenjem Poreske uprave (Korak 10e-9) - servis koji stvarno prima mejlove još
// ne postoji, ovaj test simulira NJEGOV poziv direktno na rutu (isto telo/zaglavlje koje bi taj servis
// poslao) i proverava da se rešenje pojavi na ekranu provere, isto kao da je korisnik ručno otpremio fajl.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { composeInboundAddress } from "../src/lib/inbound-mail";

const TAJNA = process.env.INBOUND_MAIL_SECRET;

test.describe.configure({ mode: "serial" });

test.beforeEach(() => {
  e2eDb("delete-tax-document-uploads");
});
test.afterAll(() => {
  e2eDb("delete-tax-document-uploads");
});

function prilogBaza64(sadrzaj: string): string {
  return Buffer.from(sadrzaj).toString("base64");
}

test("simuliran mejl sa PDF prilogom - pojavljuje se ekran provere na /porez/dodaj-resenje", async ({
  page,
}) => {
  const { inboundSlug, inboundCode, vlasnikEmail } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
    vlasnikEmail: string;
  };

  const odgovor = await page.request.post("/api/prijem-mejla", {
    headers: { "x-inbound-secret": TAJNA ?? "" },
    data: {
      to: composeInboundAddress(inboundSlug, inboundCode),
      from: `Poreska uprava <${vlasnikEmail}>`,
      subject: "Rešenje o utvrđivanju akontacija",
      attachments: [
        {
          fileName: "resenje.pdf",
          mimeType: "application/pdf",
          contentBase64: prilogBaza64("%PDF-1.4\nprobno rešenje\n%%EOF"),
        },
      ],
    },
  });

  expect(odgovor.status()).toBe(200);
  const telo = await odgovor.json();
  expect(telo).toEqual({ ok: true, rezultati: [{ ishod: "procitano", fileName: "resenje.pdf" }] });

  await page.goto("/porez/dodaj-resenje");
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
  await expect(page.getByText("resenje.pdf")).toBeVisible();
});

test("pogrešna tajna - 401, ništa se ne menja na ekranu", async ({ page }) => {
  const { inboundSlug, inboundCode, vlasnikEmail } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
    vlasnikEmail: string;
  };

  const odgovor = await page.request.post("/api/prijem-mejla", {
    headers: { "x-inbound-secret": "pogresna-tajna" },
    data: {
      to: composeInboundAddress(inboundSlug, inboundCode),
      from: vlasnikEmail,
      subject: "Rešenje",
      attachments: [],
    },
  });

  expect(odgovor.status()).toBe(401);

  await page.goto("/porez/dodaj-resenje");
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toHaveCount(0);
});
