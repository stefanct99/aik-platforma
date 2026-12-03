// "Novo rešenje za {godina}." (Korak 10e-12, PorNov) - prikazuje se SAMO kad firma koja već ima sačuvano
// rešenje otpremi/unese rešenje za NOVIJU godinu. Zaštita rute i izračunavanje razlika su dodatno
// pokriveni jedinično (src/lib/porez-novo-resenje.test.ts, src/lib/porez-novo-resenje-db.test.ts) - ovde
// se proverava uživo kroz oba toka (ekran provere/upload i ručni unos), dugmad i zaštita.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();
let pdfPath: string;

test.beforeAll(() => {
  const dir = mkdtempSync(path.join(tmpdir(), "aik-e2e-novo-resenje-"));
  pdfPath = path.join(dir, "Resenje.pdf");
  writeFileSync(pdfPath, Buffer.from("%PDF-1.4\n%probno rešenje\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"));
});

test.beforeEach(() => {
  e2eDb("delete-tax-document-uploads");
  e2eDb("delete-tax-decisions");
  // Staro (potvrđeno) rešenje za TEKUĆU godinu - ista fiksna suma kao create-tax-decision (22.929,60
  // din/mesečno), da bi poređenje imalo poznato "Do sada".
  e2eDb("create-tax-decision", { godina: GODINA });
});

test.afterAll(() => {
  e2eDb("delete-tax-document-uploads");
  e2eDb("delete-tax-decisions");
});

function parsedResultZaGodinu(godina: number, porezPara: number) {
  return {
    godina,
    pib: "123456789",
    vrstaDokumenta: "oba",
    stavke: {
      porez: { mesecniIznosPara: porezPara, racunPrimaoca: "84071112284332", pozivNaBroj: "97 2322690000007108682", trebaRucnuProveru: false },
      pio: { mesecniIznosPara: 1_231_128, racunPrimaoca: "84072121184326", pozivNaBroj: "97 2322690000007108682", trebaRucnuProveru: false },
      zdravstveno: { mesecniIznosPara: 528_359, racunPrimaoca: "84072121184326", pozivNaBroj: "97 2322690000007108682", trebaRucnuProveru: false },
      nezaposlenost: { mesecniIznosPara: 38_473, racunPrimaoca: "84072121184326", pozivNaBroj: "97 2322690000007108682", trebaRucnuProveru: false },
    },
  };
}

async function popuniRucniUnos(page: import("@playwright/test").Page, porez: string) {
  await page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" }).fill(porez);
  await page.getByRole("textbox", { name: "PIO za radni staž" }).fill("12311,28");
  await page.getByRole("textbox", { name: "Zdravstveno osiguranje" }).fill("5283,59");
  await page.getByRole("textbox", { name: "Osiguranje za slučaj nezaposlenosti" }).fill("384,73");
}

test("upload: rešenje za NOVIJU godinu vodi na /porez/novo-resenje (znacka 'veći'), 'Primeni' čuva i vodi na /porez", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
  e2eDb("set-latest-upload-parsed-result", { parsedResult: parsedResultZaGodinu(GODINA + 1, 510_000) });
  await page.reload();

  await page.getByRole("link", { name: "Sve je tačno, sačuvaj" }).click();
  await expect(page).toHaveURL(/\/porez\/novo-resenje\?uploadId=/);

  await expect(page.getByRole("heading", { name: `Novo rešenje za ${GODINA + 1}.` })).toBeVisible();
  await expect(page.getByText("Iznosi su veći")).toBeVisible();
  await expect(page.getByText("22.929,60").first()).toBeVisible(); // Do sada
  await expect(page.getByText("23.079,60").first()).toBeVisible(); // Novo
  await expect(page.getByText("+150,00").first()).toBeVisible();

  await page.getByRole("button", { name: "Primeni nove iznose" }).click();
  await expect(page).toHaveURL(/\/porez$/);

  const resenje = e2eDb("get-tax-decision", { godina: GODINA + 1 });
  const poVrsti = Object.fromEntries(
    (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
  );
  expect(poVrsti.porez).toBe(510_000);

  // Staro rešenje ostaje netaknuto.
  const staro = e2eDb("get-tax-decision", { godina: GODINA });
  const staroPoVrsti = Object.fromEntries(
    (staro.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
  );
  expect(staroPoVrsti.porez).toBe(495_000);
});

test("ručni unos (bez uploada): rešenje za NOVIJU godinu vodi na /porez/novo-resenje (znacka 'manji')", async ({
  page,
}) => {
  // Trenutna godina VEĆ ima rešenje (beforeEach) - najjednostavniji način da ručni unos cilja NOVIJU
  // godinu (forma nema polje za godinu) je da najnovija sačuvana bude PROŠLA godina.
  e2eDb("delete-tax-decisions");
  e2eDb("create-tax-decision", { godina: GODINA - 1 });

  await page.goto("/porez/unos");
  await popuniRucniUnos(page, "4800,00"); // manje od 4950,00
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();

  await expect(page).toHaveURL(/\/porez\/novo-resenje$/);
  await expect(page.getByRole("heading", { name: `Novo rešenje za ${GODINA}.` })).toBeVisible();
  await expect(page.getByText("Iznosi su manji")).toBeVisible();

  // Ništa nije sačuvano DOK se ne klikne "Primeni" (zadatak: "do klika ništa se ne čuva").
  expect(e2eDb("get-tax-decision", { godina: GODINA })).toBeNull();

  await page.getByRole("button", { name: "Primeni nove iznose" }).click();
  await expect(page).toHaveURL(/\/porez$/);

  const resenje = e2eDb("get-tax-decision", { godina: GODINA });
  const poVrsti = Object.fromEntries(
    (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
  );
  expect(poVrsti.porez).toBe(480_000);

  // Prošlogodišnje rešenje ostaje netaknuto.
  const staro = e2eDb("get-tax-decision", { godina: GODINA - 1 });
  expect(staro).not.toBeNull();
});

test("iste sume (isti mesečni iznosi) - znacka 'isti', odgovarajući podnaslov", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
  // Iste sume kao staro rešenje (495_000 za porez, isto ostalo) - ukupna razlika je nula.
  e2eDb("set-latest-upload-parsed-result", { parsedResult: parsedResultZaGodinu(GODINA + 1, 495_000) });
  await page.reload();

  await page.getByRole("link", { name: "Sve je tačno, sačuvaj" }).click();
  await expect(page).toHaveURL(/\/porez\/novo-resenje\?uploadId=/);

  await expect(page.getByText("Iznosi su isti", { exact: true })).toBeVisible();
  await expect(page.getByText("Pročitao sam novo rešenje. Iznosi su isti kao do sada.")).toBeVisible();
});

test("'Ispravi iznose' (upload) vodi na /porez/unos sa već popunjenim pročitanim iznosima", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  e2eDb("set-latest-upload-parsed-result", { parsedResult: parsedResultZaGodinu(GODINA + 1, 510_000) });
  await page.reload();
  await page.getByRole("link", { name: "Sve je tačno, sačuvaj" }).click();
  await expect(page).toHaveURL(/\/porez\/novo-resenje\?uploadId=/);

  await page.getByRole("link", { name: "Ispravi iznose" }).click();
  await expect(page).toHaveURL(/\/porez\/unos\?uploadId=/);
  await expect(page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" })).toHaveValue(
    "5.100,00",
  );
});

test("'Ispravi iznose' (ručni unos) vodi na /porez/unos sa VEĆ UKUCANIM (nesačuvanim) iznosima", async ({
  page,
}) => {
  e2eDb("delete-tax-decisions");
  e2eDb("create-tax-decision", { godina: GODINA - 1 });

  await page.goto("/porez/unos");
  await popuniRucniUnos(page, "4800,00");
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(page).toHaveURL(/\/porez\/novo-resenje$/);

  await page.getByRole("link", { name: "Ispravi iznose" }).click();
  await expect(page).toHaveURL(/\/porez\/unos$/);
  await expect(page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" })).toHaveValue(
    "4800,00",
  );
});

test("'Idi na' /porez direktno (bez nepotvrđenog novijeg rešenja) - zaštita rute preusmerava sa /porez/novo-resenje", async ({
  page,
}) => {
  await page.goto("/porez/novo-resenje");
  await expect(page).toHaveURL(/\/porez$/);
});

test("zaštita rute: tuđ/nepostojeći uploadId u URL-u se ne prihvata (preusmerava na /porez)", async ({ page }) => {
  await page.goto("/porez/novo-resenje?uploadId=ne-postoji-123");
  await expect(page).toHaveURL(/\/porez$/);
});

test("server ponovo proverava pre 'Primeni' - izmenjen (zastareo) nacrt u kolačiću se odbija, ništa se ne čuva", async ({
  page,
}) => {
  e2eDb("delete-tax-decisions");
  e2eDb("create-tax-decision", { godina: GODINA - 1 });

  await page.goto("/porez/unos");
  await popuniRucniUnos(page, "4800,00");
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  await expect(page).toHaveURL(/\/porez\/novo-resenje$/);

  // Neko je u međuvremenu već sačuvao rešenje za TEKUĆU godinu (npr. drugi tab) - nacrt cilja godinu koja
  // više nije novija. Simulirano direktno (umesto drugog taba) - menja se SAMO baza, kolačić ostaje isti,
  // da se proveri da server PONOVO proverava pri "Primeni", ne veruje kolačiću "na reč".
  e2eDb("create-tax-decision", { godina: GODINA });

  await page.getByRole("button", { name: "Primeni nove iznose" }).click();
  await expect(page.getByText("Ovo rešenje više nije novije od poslednjeg sačuvanog.")).toBeVisible();
  await expect(page).toHaveURL(/\/porez\/novo-resenje$/); // nije preusmerilo, ostalo je na istom ekranu

  const resenje = e2eDb("get-tax-decision", { godina: GODINA });
  const poVrsti = Object.fromEntries(
    (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
  );
  expect(poVrsti.porez).not.toBe(480_000); // nacrt (4800,00) NIJE primenjen preko već postojećeg
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1280, height: 900 },
    { naziv: "telefon", width: 375, height: 900 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: dugmad vidljiva, bez horizontalnog skrola`, async ({ page }) => {
      await page.goto("/porez/dodaj-resenje");
      await page.locator('input[type="file"]').setInputFiles(pdfPath);
      e2eDb("set-latest-upload-parsed-result", { parsedResult: parsedResultZaGodinu(GODINA + 1, 510_000) });
      await page.reload();
      await page.getByRole("link", { name: "Sve je tačno, sačuvaj" }).click();
      await expect(page).toHaveURL(/\/porez\/novo-resenje\?uploadId=/);

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });

      await expect(page.getByRole("button", { name: "Primeni nove iznose" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Ispravi iznose" })).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });
  }
}
