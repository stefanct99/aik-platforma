// Mejlovi banke, Korak "Mejlovi banke 5" ("Treba mi tvoja pomoć" - Mb6/Mb7/PhMb6/PhMb7).
// Isti princip čišćenja baze/fajlova kao e2e/mejlovi-banke-odobri.spec.ts i e2e/porez-dodaj-resenje.spec.ts
// (test fajlovi za prilog se prave u privremenom folderu, ne u repozitorijumu, brišu se posle svih testova).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

let dir: string;
let pdfPath: string;
let jpgPath: string;
let laznoPath: string;
let velikiPath: string;

test.beforeAll(() => {
  ociscenaBaza();
  dir = mkdtempSync(path.join(tmpdir(), "aik-e2e-mejlovi-pomoc-"));

  pdfPath = path.join(dir, "ugovor.pdf");
  writeFileSync(pdfPath, Buffer.from("%PDF-1.4\n%proban ugovor\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"));

  jpgPath = path.join(dir, "skenirana-faktura.jpg");
  writeFileSync(jpgPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]));

  // Ekstenzija kaže .pdf, sadržaj je običan tekst - mora da padne na proveri SADRŽAJA, ne ekstenzije.
  laznoPath = path.join(dir, "lazan.pdf");
  writeFileSync(laznoPath, Buffer.from("ovo nije pravi PDF, samo tekst"));

  velikiPath = path.join(dir, "veliki.pdf");
  writeFileSync(velikiPath, Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(10 * 1024 * 1024 + 1024, 0x41)]));
});

test.afterAll(() => {
  ociscenaBaza();
  rmSync(dir, { recursive: true, force: true });
});

test.describe("A1 - Napravi fakturu za ovaj priliv (novi klijent)", () => {
  test("novi klijent -> nova faktura -> mejl se vraća na ceka_odobrenje (desktop)", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 500,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 50_000,
      currency: "EUR",
      posiljaocNaziv: "Delta Studio SRL",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const desktop = page.getByTestId("mejl-detalj-desktop");
    await expect(desktop.getByText("Ne mogu da povežem ovaj priliv")).toBeVisible();
    await expect(desktop.getByText(/Nemam fakturu na 500,00 EUR za pošiljaoca Delta Studio SRL/)).toBeVisible();

    // Opcija 1 je izabrana po defaultu, "novi klijent" je podrazumevana stavka u izboru klijenta.
    const kartica = desktop.getByTestId("sta-da-uradim-kartica");
    await expect(kartica.getByTestId("izbor-klijenta")).toHaveValue("__novi__");
    await kartica.getByTestId("nastavi-pomoc").click();

    await page.waitForURL(/\/fakture\/nova\?mejlBanke=.*&klijent=.*/);
    await expect(page.getByRole("button", { name: "Delta Studio SRL" })).toBeVisible();

    await page.getByRole("button", { name: "Sačuvaj nacrt" }).click();
    await page.waitForURL(`**/mejlovi-banke/${id}`);

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; clientName: string | null; invoiceNumber: string | null };
    expect(mejlPosle.status).toBe("ceka_odobrenje");
    expect(mejlPosle.clientName).toBe("Delta Studio SRL");
    expect(mejlPosle.invoiceNumber).not.toBeNull();

    const { id: noviKlijent } = e2eDb("find-client-by-name", { clientName: "Delta Studio SRL" }) as { id: string | null };
    expect(noviKlijent).not.toBeNull();
  });

  test("novi klijent (naziv se čisti/skraćuje pre pravljenja)", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 100,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 10_000,
      currency: "EUR",
      posiljaocNaziv: "Zenit <script> Trejd.",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForURL(/\/fakture\/nova/);
    await page.getByRole("button", { name: "Sačuvaj nacrt" }).click();
    await page.waitForURL(`**/mejlovi-banke/${id}`);

    const mejlPosle = e2eDb("get-bank-email", { id }) as { clientName: string | null };
    expect(mejlPosle.clientName).toBe("Zenit script Trejd.");
  });
});

test.describe("A1 - preusmeravanje posle AUTOMATSKOG čuvanja (korisnikova ispravka)", () => {
  test("automatsko čuvanje kreira i poveže fakturu, sledeći eksplicitni klik na 'Sačuvaj nacrt' ipak preusmerava na mejl banke", async ({
    page,
  }) => {
    ociscenaBaza();
    const { id: klijentId } = e2eDb("create-client", { name: "Autosave Klijent" }) as { id: string };
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 123,45 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 12_345,
      currency: "EUR",
      posiljaocNaziv: "Autosave Klijent",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/fakture/nova?mejlBanke=${id}&klijent=${klijentId}`);
    await expect(page.getByRole("button", { name: "Autosave Klijent" })).toBeVisible();

    // Izmena polja (NE klik na dugme) pokreće automatsko čuvanje (2s) - ono mora da bude to koje PRVO
    // poveže fakturu sa mejlom banke, pre ijednog eksplicitnog klika korisnika.
    await page.getByPlaceholder("Opis stavke").fill("Autosave test stavka");
    await expect(page.getByText(/sačuvano u \d/)).toBeVisible({ timeout: 10_000 });

    const mejlPosleAutosave = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosleAutosave.status).toBe("ceka_odobrenje");

    // Faktura je VEĆ povezana (automatskim čuvanjem) - ovaj eksplicitni klik na "Sačuvaj nacrt" ovog puta
    // sam po sebi ne vraća bankEmailId (postojeciId više nije null), ali i dalje MORA da preusmeri, jer je
    // vrednost zapamćena iz automatskog čuvanja.
    await page.getByRole("button", { name: "Sačuvaj nacrt" }).first().click();
    await page.waitForURL(`**/mejlovi-banke/${id}`);
  });
});

test.describe("A1 - sa postojećim klijentom (isto imenom kao pošiljalac)", () => {
  test("klijent se NE duplira, faktura se pravi na njega", async ({ page }) => {
    ociscenaBaza();
    e2eDb("create-client", { name: "Globoteks d.o.o." });
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 200,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 20_000,
      currency: "EUR",
      posiljaocNaziv: "Globoteks d.o.o.",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await expect(kartica.getByTestId("izbor-klijenta")).toHaveValue(/.+/);
    await expect(kartica.getByTestId("izbor-klijenta")).not.toHaveValue("__novi__");
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForURL(/\/fakture\/nova/);
    await page.getByRole("button", { name: "Sačuvaj nacrt" }).click();
    await page.waitForURL(`**/mejlovi-banke/${id}`);

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; clientName: string | null };
    expect(mejlPosle.status).toBe("ceka_odobrenje");
    expect(mejlPosle.clientName).toBe("Globoteks d.o.o.");
  });
});

test.describe("A2 - Poveži sa postojećom fakturom (Korak 8e, lista svih otvorenih faktura)", () => {
  test("ponudi SVE otvorene fakture iste firme (i drugu valutu, sa oznakom), ali NIKAD tuđu fakturu; poveži istu valutu", async ({
    page,
  }) => {
    ociscenaBaza();
    e2eDb("create-client", { name: "Beta Trejd" });
    const { id: fakturaDobra, broj: brojDobre } = e2eDb("create-unpaid-invoice", {
      clientName: "Beta Trejd",
      currency: "EUR",
      price: 30_000,
    }) as { id: string; broj: string };
    // Faktura druge valute - Korak 8e je ponudi (sa oznakom "Druga valuta"), za razliku od dosadašnjeg
    // ponašanja (izostavljena) - videti i test "druga valuta" ispod za tok posle klika.
    const { id: fakturaDrugaValuta } = e2eDb("create-unpaid-invoice", {
      clientName: "Beta Trejd",
      currency: "USD",
      price: 30_000,
    }) as { id: string };
    // Tuđa faktura (druga firma) - NIKAD se ne ponudi (server-side odbijanje ručnog zahteva je
    // pokriveno integracionim testom bank-emails-pomoc-db.test.ts, "odbija TUĐU fakturu").
    const tudjaFirma = e2eDb("create-other-business") as { userId: string; businessId: string };
    e2eDb("create-client", { businessId: tudjaFirma.businessId, name: "Tuđi klijent" });
    e2eDb("create-unpaid-invoice", {
      businessId: tudjaFirma.businessId,
      clientName: "Tuđi klijent",
      currency: "EUR",
      price: 30_000,
    });
    // Nacrt (Korak 8e dopuna, zadatak tačka 1) - klijent još ne zna za nju, ne nudi se za povezivanje.
    const { id: fakturaNacrt } = e2eDb("create-unpaid-invoice", {
      clientName: "Beta Trejd",
      currency: "EUR",
      price: 30_000,
      status: "nacrt",
    }) as { id: string };

    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 300,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 30_000,
      currency: "EUR",
      posiljaocNaziv: "Beta Trejd",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("opcija-postojeca").click();
    const lista = kartica.getByTestId("lista-faktura");
    await expect(lista).toBeVisible();

    // Dobra faktura (EUR, isti iznos i isti klijent) i USD faktura (druga valuta, ista firma) su OBE u
    // listi; tuđa firma nikad.
    const redDobra = kartica.getByTestId(`faktura-red-${fakturaDobra}`);
    const redDrugaValuta = kartica.getByTestId(`faktura-red-${fakturaDrugaValuta}`);
    await expect(redDobra).toBeVisible();
    await expect(redDrugaValuta).toBeVisible();
    await expect(redDrugaValuta.getByText("Druga valuta")).toBeVisible();
    await expect(lista.getByText("Tuđi klijent")).toHaveCount(0);
    await expect(kartica.getByTestId(`faktura-red-${fakturaNacrt}`)).toHaveCount(0);

    // Ništa nije izabrano -> "Nastavi" neaktivno.
    await expect(kartica.getByTestId("nastavi-pomoc")).toBeDisabled();

    await redDobra.click();
    await expect(kartica.getByTestId("recenica-povezivanje")).toHaveText(
      `Priliv od 300,00 € knjižim uz fakturu ${brojDobre} i označavam je kao plaćenu.`,
    );
    await expect(kartica.getByTestId("nastavi-pomoc")).toBeEnabled();
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="sta-da-uradim-kartica"]'));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; invoiceNumber: string | null };
    expect(mejlPosle.status).toBe("ceka_odobrenje");
    expect(mejlPosle.invoiceNumber).toBe(brojDobre);
  });

  test("druga valuta: upozorenje posle izbora, 'Nastavi' aktivno i POVEZUJE (Korak 8e dopuna: druga valuta je dozvoljena)", async ({
    page,
  }) => {
    ociscenaBaza();
    e2eDb("create-client", { name: "Gama Devize" });
    const { id: fakturaUsd, broj: brojUsd } = e2eDb("create-unpaid-invoice", {
      clientName: "Gama Devize",
      currency: "USD",
      price: 50_000,
    }) as { id: string; broj: string };

    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 500,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 50_000,
      currency: "EUR",
      posiljaocNaziv: "Gama Devize",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("opcija-postojeca").click();
    await kartica.getByTestId(`faktura-red-${fakturaUsd}`).click();

    await expect(kartica.getByTestId("upozorenje-druga-valuta")).toHaveText(
      "Faktura je u dolarima, a priliv je u evrima. Proveri da li je to prava faktura.",
    );
    await expect(kartica.getByTestId("recenica-povezivanje")).toHaveCount(0);
    await expect(kartica.getByTestId("nastavi-pomoc")).toBeEnabled();

    // Dopuna (zadatak): povezivanje sa fakturom druge valute je SAD dozvoljeno - akcija više ne odbija.
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="sta-da-uradim-kartica"]'));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; invoiceNumber: string | null };
    expect(mejlPosle.status).toBe("ceka_odobrenje");
    expect(mejlPosle.invoiceNumber).toBe(brojUsd);
  });

  test("prazna lista (nema nijedne otvorene fakture) - poruka i 'Nastavi' neaktivno", async ({ page }) => {
    ociscenaBaza();
    // Garantovana nula - ne samo fakture ovog testa, nego i ostatak koji su mogli ostaviti PRETHODNI
    // testovi (ovog fajla ili drugih u istom paketu, npr. e2e/invoice-draft.spec.ts) - videti komentar na
    // "delete-open-invoices".
    e2eDb("delete-open-invoices");
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 60,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 6_000,
      currency: "EUR",
      posiljaocNaziv: "Nema Faktura DOO",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("opcija-postojeca").click();
    await expect(
      kartica.getByText('Nemaš nijednu fakturu koja čeka uplatu. Izaberi "Napravi fakturu za ovaj priliv".'),
    ).toBeVisible();
    await expect(kartica.getByTestId("lista-faktura")).toHaveCount(0);
    await expect(kartica.getByTestId("nastavi-pomoc")).toBeDisabled();
  });
});

test.describe("A3 - Nije moj priliv (ignorisano)", () => {
  test("ignorisanje: ništa se ne šalje banci, mejl ostaje vidljiv kao obrađen, samo za čitanje", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 75,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 7_500,
      currency: "EUR",
      posiljaocNaziv: "Nepoznata firma",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("opcija-ignorisano").click();
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForFunction(() => document.body.textContent?.includes("Obeleženo je da ovo nije tvoj priliv"));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("ignorisano");

    await expect(page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica")).toHaveCount(0);

    await page.goto("/mejlovi-banke");
    await page.getByRole("link", { name: /Obrađeno/ }).click();
    await expect(page.getByTestId("mejlovi-desktop").getByText("Priliv 75,00 EUR")).toBeVisible();
  });
});

test.describe("Nepoznat tip mejla (treba_pomoc, bez iznosa/valute)", () => {
  test("prikazuje upozorenje i samo dugme 'Ignoriši mejl'", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Obaveštenje banke",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: null,
      currency: null,
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const desktop = page.getByTestId("mejl-detalj-desktop");
    await expect(desktop.getByTestId("sta-da-uradim-kartica")).toHaveCount(0);
    await expect(desktop.getByTestId("ignorisi-mejl")).toBeVisible();

    await desktop.getByTestId("ignorisi-mejl").click();
    await page.waitForFunction(() => document.body.textContent?.includes("Obeleženo je da ovo nije tvoj priliv"));
    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("ignorisano");
  });
});

test.describe("B - Zahtev za dodatni dokument", () => {
  function napraviMejl(replyTo = "dokumenta@erstebank.rs") {
    return e2eDb("create-bank-email", {
      subject: "Potreban dodatni dokument uz priliv",
      receivedAt: new Date().toISOString(),
      kind: "zahtev_dodatni_dokument",
      status: "treba_pomoc",
      replyTo,
    }) as { id: string };
  }

  test("odgovor BEZ priloga - uspeva, status prelazi u poslato_banci, adresa se ne može promeniti iz forme", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl("dokumenta@erstebank.rs");

    await page.goto(`/mejlovi-banke/${id}`);
    const desktop = page.getByTestId("mejl-detalj-desktop");
    await expect(desktop.getByText("Ovo nije standardan obrazac")).toBeVisible();
    const kartica = desktop.getByTestId("odgovori-banci-kartica");
    await expect(kartica.getByText("dokumenta@erstebank.rs")).toBeVisible();

    // Forma nema nikakvo polje za adresu - samo tekst/prilog.
    await expect(kartica.locator('input[name="adresa"], input[type="email"]')).toHaveCount(0);

    await kartica.getByTestId("posalji-odgovor").click();
    await page.waitForFunction(() => document.body.textContent?.includes("Poslato banci"));

    const mejlPosle = e2eDb("get-bank-email", { id }) as {
      status: string;
      istorija: { label: string }[];
      attachments: unknown[];
    };
    expect(mejlPosle.status).toBe("poslato_banci");
    expect(mejlPosle.istorija.at(-1)?.label).toBe("Ti si odgovorio banci");
    expect(mejlPosle.attachments).toHaveLength(0);
  });

  test("odgovor SA ispravnim prilogom (PDF + JPG) - prilozi se evidentiraju (ime/veličina)", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl();

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("odgovori-banci-kartica");
    await kartica.getByTestId("unos-priloga").setInputFiles([pdfPath, jpgPath]);
    await expect(kartica.getByTestId("prilog-red")).toHaveCount(2);

    await kartica.getByTestId("posalji-odgovor").click();
    await page.waitForFunction(() => document.body.textContent?.includes("Poslato banci"));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { attachments: { naziv: string; velicina: number | null }[] };
    expect(mejlPosle.attachments).toHaveLength(2);
    expect(mejlPosle.attachments.map((a) => a.naziv).sort()).toEqual(["skenirana-faktura.jpg", "ugovor.pdf"].sort());
    expect(mejlPosle.attachments.every((a) => a.velicina != null && a.velicina > 0)).toBe(true);
  });

  test("odbijen pogrešan tip sadržaja (ekstenzija .pdf, sadržaj nije PDF)", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl();

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("odgovori-banci-kartica");
    await kartica.getByTestId("unos-priloga").setInputFiles([laznoPath]);
    await kartica.getByTestId("posalji-odgovor").click();
    await expect(kartica.getByText(/mora biti PDF, JPG ili PNG/)).toBeVisible();

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("treba_pomoc");
  });

  test("odbijen fajl preko 10 MB", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl();

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("odgovori-banci-kartica");
    await kartica.getByTestId("unos-priloga").setInputFiles([velikiPath]);
    await expect(kartica.getByText(/je preko 10 MB/)).toBeVisible();
    await expect(kartica.getByTestId("prilog-red")).toHaveCount(0);
  });

  test("prazan tekst se odbija", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl();

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("odgovori-banci-kartica");
    await kartica.getByTestId("tekst-odgovora").selectText();
    await page.keyboard.press("Backspace");
    await expect(kartica.getByTestId("tekst-odgovora")).toHaveValue("");
    await kartica.getByTestId("posalji-odgovor").click();
    await expect(kartica.getByText("Odgovor ne sme biti prazan.")).toBeVisible();

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("treba_pomoc");
  });

  test("dvostruki klik ne šalje dvaput", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl();

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("odgovori-banci-kartica");
    const dugme = kartica.getByTestId("posalji-odgovor");
    await Promise.allSettled([dugme.click({ timeout: 3_000 }), dugme.click({ force: true, timeout: 3_000 })]);
    await page.waitForFunction(() => document.body.textContent?.includes("Poslato banci"));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string; istorija: { label: string }[] };
    expect(mejlPosle.status).toBe("poslato_banci");
    expect(mejlPosle.istorija).toHaveLength(1);
  });

  test("posle slanja, detalj prikazuje 'Poslato banci' bez dugmadi za akciju (samo za čitanje)", async ({ page }) => {
    ociscenaBaza();
    const { id } = napraviMejl();
    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("odgovori-banci-kartica");
    await kartica.getByTestId("posalji-odgovor").click();
    await page.waitForFunction(() => document.body.textContent?.includes("Poslato banci"));

    await page.reload();
    const desktop = page.getByTestId("mejl-detalj-desktop");
    await expect(desktop.getByText("Poslato banci").first()).toBeVisible();
    await expect(desktop.getByTestId("odgovori-banci-kartica")).toHaveCount(0);
    await expect(desktop.getByTestId("posalji-odgovor")).toHaveCount(0);
  });
});

test.describe("Bezbednost - izolacija po firmi, pogrešan status", () => {
  test("tuđ mejl banke (druga firma) vraća 404", async ({ page }) => {
    ociscenaBaza();
    const tudjaFirma = e2eDb("create-other-business") as { userId: string; businessId: string };
    const { id: tudjId } = e2eDb("create-bank-email", {
      businessId: tudjaFirma.businessId,
      subject: "Tuđ mejl",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 10_000,
      currency: "EUR",
      posiljaocNaziv: "Tuđa firma",
      status: "treba_pomoc",
    }) as { id: string };

    const odgovor = await page.request.get(`/mejlovi-banke/${tudjId}`);
    expect(odgovor.status()).toBe(404);
  });

  test("nepostojeći id vraća 404", async ({ page }) => {
    const odgovor = await page.request.get(`/mejlovi-banke/ne-postoji-123`);
    expect(odgovor.status()).toBe(404);
  });

  test("akcija 'Ignoriši mejl' iz pogrešnog statusa (već obrađen) se odbija bez izmene", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 400,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 40_000,
      currency: "EUR",
      posiljaocNaziv: "Gama Co",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-desktop").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("opcija-ignorisano").click();

    // Mejl se u međuvremenu "negde drugde" već obradio (npr. druga sesija) - simulirano direktnom izmenom
    // u bazi PRE klika, isti princip kao idempotentnost u koraku 4 (atomski updateMany sa status-guard-om
    // u WHERE delu odbija ovaj zahtev jer status više nije "treba_pomoc").
    e2eDb("mark-bank-email-poslato", { id });

    await kartica.getByTestId("nastavi-pomoc").click();
    await expect(kartica.getByText("Ovaj mejl više ne čeka pomoć.")).toBeVisible();

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("poslato_banci");
  });
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 900 } });

  test("Mb6 (opcija 1) i tok A1 radi i na telefonu", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 150,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 15_000,
      currency: "EUR",
      posiljaocNaziv: "Telefon Klijent",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const telefon = page.getByTestId("mejl-detalj-telefon");
    await expect(telefon.getByText("Ne mogu da povežem ovaj priliv")).toBeVisible();
    const kartica = telefon.getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForURL(/\/fakture\/nova/);
    await page.getByRole("button", { name: "Sačuvaj nacrt" }).click();
    await page.waitForURL(`**/mejlovi-banke/${id}`);

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("ceka_odobrenje");
  });

  test("Korak 8e - lista/povezivanje postojeće fakture radi i na telefonu", async ({ page }) => {
    ociscenaBaza();
    e2eDb("create-client", { name: "Telefon Devize" });
    const { id: fakturaId, broj } = e2eDb("create-unpaid-invoice", {
      clientName: "Telefon Devize",
      currency: "EUR",
      price: 20_000,
    }) as { id: string; broj: string };

    const { id } = e2eDb("create-bank-email", {
      subject: "Priliv 200,00 EUR",
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 20_000,
      currency: "EUR",
      posiljaocNaziv: "Telefon Devize",
      status: "treba_pomoc",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const kartica = page.getByTestId("mejl-detalj-telefon").getByTestId("sta-da-uradim-kartica");
    await kartica.getByTestId("opcija-postojeca").click();
    await expect(kartica.getByTestId(`faktura-red-${fakturaId}`)).toBeVisible();
    await kartica.getByTestId(`faktura-red-${fakturaId}`).click();
    await expect(kartica.getByTestId("recenica-povezivanje")).toHaveText(
      `Priliv od 200,00 € knjižim uz fakturu ${broj} i označavam je kao plaćenu.`,
    );
    await kartica.getByTestId("nastavi-pomoc").click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="sta-da-uradim-kartica"]'));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("ceka_odobrenje");
  });

  test("Mb7 - odgovor banci radi i na telefonu", async ({ page }) => {
    ociscenaBaza();
    const { id } = e2eDb("create-bank-email", {
      subject: "Potreban dodatni dokument",
      receivedAt: new Date().toISOString(),
      kind: "zahtev_dodatni_dokument",
      status: "treba_pomoc",
      replyTo: "dokumenta@erstebank.rs",
    }) as { id: string };

    await page.goto(`/mejlovi-banke/${id}`);
    const telefon = page.getByTestId("mejl-detalj-telefon");
    const kartica = telefon.getByTestId("odgovori-banci-kartica");
    await kartica.getByTestId("posalji-odgovor").click();
    await page.waitForFunction(() => document.body.textContent?.includes("Poslato banci"));

    const mejlPosle = e2eDb("get-bank-email", { id }) as { status: string };
    expect(mejlPosle.status).toBe("poslato_banci");
  });
});
