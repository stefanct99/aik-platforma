// Mejlovi banke - STVARAN prijem (Korak "Mejlovi banke 2") - isti princip kao e2e/prijem-mejla.spec.ts
// (simulira poziv servisa koji prima mejlove direktno na /api/prijem-mejla), ali za NOVI tok (mejl banke,
// ne rešenje Poreske uprave). AI čitanje je uvek LAŽNO ovde (FAKE_MEJL_BANKE_CITANJE=1, scripts/e2e-server.ts)
// - markeri u "text" polju tela zahteva biraju ishod čitanja (vidi mejl-banke-citanje.ts).
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { composeInboundAddress } from "../src/lib/inbound-mail";

const TAJNA = process.env.INBOUND_MAIL_SECRET;

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
  e2eDb("delete-tax-document-uploads");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

// Premešteno u mejlovi-banke-prijem-posaljiMejl.ts (Korak 6c dopuna) - e2e/mejlovi-banke-auto-slanje.spec.ts
// ponovo koristi ISTE dve funkcije (zadatak: "iskoristi pomoćne funkcije iz ovog fajla"). Uvoz .spec.ts
// fajla iz drugog .spec.ts fajla bi naterao Playwright da PONOVO registruje testove odavde unutar tog
// drugog fajla - zato su premeštene u obično (ne .spec.ts) telo, oba fajla ga uvoze.
import { osnovnoTelo, posaljiMejl } from "./mejlovi-banke-prijem-posaljiMejl";

// Korak 8h NASTAVAK 3 (zadatak tačka 1, Odluka korisnika - "Da, i taj slučaj ide u Treba pomoć", bez
// izuzetka): priliv BEZ PRILOŽENOG PDF-a obrasca banke (ovaj test šalje samo tekst, bez priloga) sad ide u
// "Treba pomoć" čak i kad su klijent/faktura jasno prepoznati - nema šta da se popuni/pošalje banci bez
// pravog obrasca (aplikacija nikad ne šalje/prikazuje sopstveni imitiran dokument).
test("priliv sa JASNIM klijentom (Acme Inc. (E2E)) ali BEZ priloga obrasca - treba_pomoc (klijent je ipak prepoznat, bez slanja)", async ({
  page,
}) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };

  // Korak 9i-1: Reply-To ISTO kao pošiljalac (podrazumevani "from" iz osnovnoTelo) - adresa se tako čita
  // umesto da izostane, da "Banka nije poslala obrazac..." (ne adresa) bude razlog za Treba pomoć ovde.
  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo({
    subject: "Priliv - jasan klijent",
    text: "E2E_MB_PRILIV:500,00:EUR:Acme Inc. (E2E)",
    replyTo: "obavestenja@erstebank.rs",
  }));

  expect(odgovor.status()).toBe(200);
  const telo = await odgovor.json();
  expect(telo.ok).toBe(true);
  expect(telo.mejlBanke.ishod).toBe("sacuvano");
  expect(telo.mejlBanke.status).toBe("treba_pomoc");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as {
    clientName: string | null;
    staSamUradio: string[];
    attachments: unknown[];
  };
  expect(mejl.clientName).toBe("Acme Inc. (E2E)"); // klijent JESTE prepoznat - samo nema obrasca za slanje.
  expect(mejl.staSamUradio).toContain("Banka nije poslala obrazac uz ovaj priliv - nema šta da se popuni i pošalje.");
  expect(mejl.attachments).toHaveLength(0); // nema priloga uopšte - nema šta ni da se "ne prepozna".

  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Treba mi tvoja pomoć").first()).toBeVisible();
  await expect(desktop.getByRole("heading", { name: /Acme Inc/ })).toBeVisible();
});

test("priliv koji se poklapa i sa fakturom koja čeka uplatu ali BEZ priloga obrasca - treba_pomoc (faktura se IPAK povezuje)", async ({
  page,
}) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 150_000,
  }) as { id: string; broj: string };

  // Korak 9i-1: Reply-To ISTO kao pošiljalac - isti razlog kao u prethodnom testu iznad.
  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo({
    subject: "Priliv - sa fakturom",
    text: "E2E_MB_PRILIV:1.500,00:EUR:Acme Inc. (E2E)",
    replyTo: "obavestenja@erstebank.rs",
  }));
  const telo = await odgovor.json();
  expect(telo.mejlBanke.status).toBe("treba_pomoc");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as {
    clientName: string | null;
    invoiceNumber: string | null;
    staSamUradio: string[];
  };
  expect(mejl.clientName).toBe("Acme Inc. (E2E)");
  expect(mejl.invoiceNumber).toBe(broj); // povezivanje sa fakturom i dalje radi, bez obzira na obrazac.
  expect(mejl.staSamUradio.some((s) => s.includes(broj))).toBe(true);
  expect(mejl.staSamUradio).toContain("Banka nije poslala obrazac uz ovaj priliv - nema šta da se popuni i pošalje.");

  e2eDb("delete-invoice", { id: fakturaId });
});

test("priliv sa NEPOZNATIM pošiljaocem - treba_pomoc", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };

  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo({
    subject: "Priliv - nepoznat pošiljalac",
    text: "E2E_MB_PRILIV:200,00:EUR:Ova Firma Ne Postoji DOO",
  }));
  const telo = await odgovor.json();
  expect(telo.mejlBanke.status).toBe("treba_pomoc");

  // Ispravka (Korak "Mejlovi banke 5"): iznos/valuta JESU prepoznati, samo pošiljalac ne odgovara
  // postojećem klijentu - pravi ekran je "Ne mogu da povežem ovaj priliv" (Mb6), ne više placeholder -
  // videti e2e/mejlovi-banke-pomoc.spec.ts za pun tok ("A1"/"A2"/"A3").
  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}`);
  await expect(
    page.getByTestId("mejl-detalj-desktop").getByText("Ne mogu da povežem ovaj priliv"),
  ).toBeVisible();
});

test("zahtev za dodatni dokument - UVEK treba_pomoc", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };

  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo({
    subject: "Potreban dodatan dokument",
    text: "E2E_MB_DODATNI_DOKUMENT",
  }));
  const telo = await odgovor.json();
  expect(telo.mejlBanke.status).toBe("treba_pomoc");
});

test("neispravan izlaz AI čitanja - mejl se I DALJE čuva (treba_pomoc), ne gubi se", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };

  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo({
    subject: "Neispravan AI izlaz",
    text: "E2E_MB_NEVALJAN_ODGOVOR",
  }));
  expect(odgovor.status()).toBe(200);
  const telo = await odgovor.json();
  expect(telo.ok).toBe(true);
  expect(telo.mejlBanke.ishod).toBe("sacuvano");
  expect(telo.mejlBanke.status).toBe("treba_pomoc");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as { staSamUradio: string[] };
  expect(mejl.staSamUradio).toEqual(["Nisam uspeo da pročitam mejl."]);
});

test("duplikat (isti pošiljalac+naslov+telo) - druga pošiljka se NE čuva kao nov red", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };
  const telo = osnovnoTelo({ subject: "Priliv - duplikat e2e", text: "E2E_MB_PRILIV:100,00:EUR:Nepoznata Firma" });

  const prviOdgovor = await posaljiMejl(page, inboundSlug, inboundCode, telo);
  const prviTelo = await prviOdgovor.json();
  expect(prviTelo.mejlBanke.ishod).toBe("sacuvano");

  const drugiOdgovor = await posaljiMejl(page, inboundSlug, inboundCode, telo);
  expect(drugiOdgovor.status()).toBe(200);
  const drugiTelo = await drugiOdgovor.json();
  expect(drugiTelo.mejlBanke).toEqual({ ishod: "duplikat", bankEmailId: prviTelo.mejlBanke.bankEmailId });
});

test("limit 20 mejlova banke na sat - 21. mejl se odbija (429), ne pojavljuje se na listi", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };
  for (let i = 0; i < 20; i++) {
    e2eDb("create-bank-email", {
      subject: `Ispuna limita ${i}`,
      receivedAt: new Date().toISOString(),
      status: "treba_pomoc",
    });
  }

  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo({
    subject: "21. mejl, preko limita",
    text: "E2E_MB_PRILIV:100,00:EUR:Neko",
  }));
  expect(odgovor.status()).toBe(429);

  await page.goto("/mejlovi-banke");
  await expect(page.getByTestId("mejlovi-desktop").locator('a[href="/mejlovi-banke"]')).toContainText("20");
  await expect(page.getByText("21. mejl, preko limita")).toHaveCount(0);
});

test("STARI tok (vlasnik + PDF rešenje) ostaje NEPROMENJEN i kroz ovaj novi endpoint-kontrakt", async ({
  page,
}) => {
  ociscenaBaza();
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
          contentBase64: Buffer.from("%PDF-1.4\nprobno rešenje\n%%EOF").toString("base64"),
        },
      ],
    },
  });

  expect(odgovor.status()).toBe(200);
  const telo = await odgovor.json();
  // Oblik odgovora je TAČNO isti kao pre Koraka "Mejlovi banke 2" (bez "mejlBanke" polja).
  expect(telo).toEqual({ ok: true, rezultati: [{ ishod: "procitano", fileName: "resenje.pdf" }] });

  await page.goto("/porez/dodaj-resenje");
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

  e2eDb("delete-tax-document-uploads");
});
