// Upload rešenja Poreske uprave + AI čitanje (Korak 10e-1/10e-2, frejm Rez2/Rez3). AI servis čitanja je
// LAŽAN u E2E-u (scripts/e2e-server.ts postavlja FAKE_RESENJE_CITANJE=1, resenje-citanje.ts prepoznaje
// markere u sadržaju fajla - "da se ne troši novac i ne zavisi od interneta", zadatak). Test fajlovi se
// prave u privremenom folderu (ne u repozitorijumu) pre testova, brišu se posle.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { formatDatumDugiGenitiv } from "../src/lib/datum";

test.describe.configure({ mode: "serial" });

let pdfPath: string;
let pngPath: string;
let laznoPdfPath: string;
let velikoPdfPath: string;
let nijeResenjePath: string;
let greskaServisaPath: string;
let pogresnaFirmaPath: string;
let bezPibaPath: string;
let samoDoprinosiPath: string;

test.beforeAll(() => {
  e2eDb("delete-tax-document-uploads");

  const dir = mkdtempSync(path.join(tmpdir(), "aik-e2e-dodaj-resenje-"));

  pdfPath = path.join(dir, "Resenje.pdf");
  writeFileSync(pdfPath, Buffer.from("%PDF-1.4\n%probno rešenje\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"));

  pngPath = path.join(dir, "slika-resenja.png");
  writeFileSync(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]));

  // Ekstenzija KAŽE .pdf, sadržaj je obično tekst - mora da padne na proveri SADRŽAJA, ne ekstenzije.
  laznoPdfPath = path.join(dir, "lazno-resenje.pdf");
  writeFileSync(laznoPdfPath, Buffer.from("ovo je obican tekst, ne pravi PDF"));

  velikoPdfPath = path.join(dir, "veliko-resenje.pdf");
  writeFileSync(
    velikoPdfPath,
    Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(20 * 1024 * 1024 + 1024, 0x41)]),
  );

  // Marker u sadržaju bira ishod lažnog servisa čitanja (resenje-citanje.ts, lazniRezultatCitanja) - i
  // dalje prolazi proveru tipa (pravi %PDF- header), samo čitanje "ne uspeva" na drugi način.
  nijeResenjePath = path.join(dir, "neki-drugi-dokument.pdf");
  writeFileSync(nijeResenjePath, Buffer.from("%PDF-1.4\nE2E_FAKE_NIJE_RESENJE\n%%EOF"));

  greskaServisaPath = path.join(dir, "resenje-greska-servisa.pdf");
  writeFileSync(greskaServisaPath, Buffer.from("%PDF-1.4\nE2E_FAKE_GRESKA_SERVISA\n%%EOF"));

  pogresnaFirmaPath = path.join(dir, "tudje-resenje.pdf");
  writeFileSync(pogresnaFirmaPath, Buffer.from("%PDF-1.4\nE2E_FAKE_POGRESNA_FIRMA\n%%EOF"));

  bezPibaPath = path.join(dir, "resenje-bez-piba.pdf");
  writeFileSync(bezPibaPath, Buffer.from("%PDF-1.4\nE2E_FAKE_BEZ_PIBA\n%%EOF"));

  // Korak 10e-7c marker (dodat tada u resenje-citanje.ts), prvi put kao fajl ovde - Korak 10e-7f ga
  // koristi za DRUGO (živo, u zoni) otpremanje.
  samoDoprinosiPath = path.join(dir, "resenje-doprinosi.pdf");
  writeFileSync(samoDoprinosiPath, Buffer.from("%PDF-1.4\nE2E_FAKE_SAMO_DOPRINOSI\n%%EOF"));
});

test.afterAll(() => {
  e2eDb("delete-tax-document-uploads");
});

// Korak 10e-3: ekran provere je "lepljiv" (poslednji pročitan, nepotvrđen upload se prikazuje čak i posle
// osvežavanja/nove posete) - zato svaki test ovde počinje od ČISTOG stanja (prazna zona za prevlačenje),
// ne od onoga što je prethodni test ostavio. Ovo takođe resetuje dnevni limit čitanja (broji se iz
// POSTOJEĆIH redova) pre svakog testa - svaki test ima pun budžet od 5 pokušaja.
test.beforeEach(() => {
  e2eDb("delete-tax-document-uploads");
});

test("prihvata ispravan PDF, čita ga (lažan servis) i odmah prikazuje ekran provere (Korak 10e-3)", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);

  // Posle čitanja ide SE DIREKTNO na Rez4c (Korak 10e-3) - nema više međuporuke "Provera stiže u
  // sledećem koraku". Leva kolona (ime fajla, oznake 1-4) je vraćena u Koraku 10e-6.
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
  await expect(page.getByText("Porez na prihod od samostalne delatnosti")).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload).not.toBeNull();
  expect(upload.fileName).toBe("Resenje.pdf");
  expect(upload.mimeType).toBe("application/pdf");
  expect(upload.status).toBe("procitano");
  expect(upload.parsedResult.godina).toBe(2026);
  // Ključ fajla NIKAD ne sme da sadrži originalno ime (zadatak).
  expect(upload.storageKey).not.toContain("Resenje");

  // Leva kolona - stilizovan dokument sa 4 numerisane oznake (Korak 10e-6, frejm Rez4c) - ime fajla i
  // oznake 1-4 su prikazane; olovka pored svakog reda desne liste vodi na /porez/unos?uploadId=....
  await expect(page.getByText("Resenje.pdf")).toBeVisible();
  const oznake = page.locator('[class*="dokBedz"]:visible');
  await expect(oznake).toHaveCount(4);
  await expect(oznake).toHaveText(["1", "2", "3", "4"]);

  const olovke = page.locator('[class*="redOlovka"]');
  await expect(olovke).toHaveCount(4);
  for (const olovka of await olovke.all()) {
    await expect(olovka).toHaveAttribute("href", `/porez/unos?uploadId=${upload.id}`);
  }
});

test("prihvata i PNG, ne samo PDF", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pngPath);

  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.mimeType).toBe("image/png");
  expect(upload.status).toBe("procitano");
});

test("odbija fajl čiji SADRŽAJ nije PDF/JPG/PNG, i pored .pdf ekstenzije u imenu", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(laznoPdfPath);

  await expect(page.getByText("Fajl mora biti PDF, JPG ili PNG.")).toBeVisible();
  // Zona za prevlačenje ostaje (korisnik odmah pokuša ponovo) - dugme "Izaberi fajl" i dalje vidljivo.
  await expect(page.getByRole("button", { name: /Izaberi fajl/ })).toBeVisible();
});

test("odbija fajl preko 20 MB", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(velikoPdfPath);

  await expect(page.getByText(/je preko 20 MB, nije učitano\./)).toBeVisible();
});

test("AI čitanje javlja da fajl nije rešenje - greška na istom mestu kao loš tip/veličina", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(nijeResenjePath);

  await expect(page.getByText("Ovo ne izgleda kao rešenje Poreske uprave. Proveri fajl ili unesi iznose ručno.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Izaberi fajl/ })).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.fileName).toBe("neki-drugi-dokument.pdf");
  expect(upload.status).toBe("greska_citanja");
  expect(upload.parsedResult).toBeNull();
});

test("AI čitanje javlja grešku servisa - greška na istom mestu, fajl ostaje sačuvan sa statusom greska_citanja", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(greskaServisaPath);

  await expect(
    page.getByText("Rešenje nije moglo da se pročita (greška servisa). Pokušaj ponovo ili unesi iznose ručno."),
  ).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  expect(upload.fileName).toBe("resenje-greska-servisa.pdf");
  expect(upload.status).toBe("greska_citanja");
});

test("korisnik ne vidi tuđe fajlove - upload pripada ISKLJUČIVO firmi ulogovanog korisnika", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  await page.locator('input[type="file"]').setInputFiles(pdfPath);
  await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

  const upload = e2eDb("get-latest-tax-document-upload");
  const drugaFirma = e2eDb("create-other-business");
  try {
    expect(upload.businessId).not.toBe(drugaFirma.businessId);
  } finally {
    e2eDb("delete-other-business", { userId: drugaFirma.userId });
  }
});

// Korak 10e-5a: "Kako do rešenja" je bio neaktivan tekst od Koraka 10e-1 - sada otvara modal sa
// uputstvom (tačan tekst od korisnika).
test("link 'Kako do rešenja' otvara modal sa uputstvom i zatvara se", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.getByRole("button", { name: "Kako do rešenja" }).click();

  // Naslov modala - getByText("Kako do rešenja") bi pogodio i dugme koje ga otvara (identičan tekst),
  // zato se naslov traži preko klase Modal.tsx (.naslov), isti obrazac kao ostali E2E testovi u projektu.
  await expect(page.locator('[class*="naslov"]', { hasText: "Kako do rešenja" })).toBeVisible();
  await expect(page.getByText("Otvori aplikaciju mPorezi, prijavi se i pritisni ePorezi.")).toBeVisible();
  await expect(
    page.getByText("Izaberi poreskog obveznika koji je tvoja firma (preduzetnik), ako ih imaš više."),
  ).toBeVisible();
  await expect(page.getByText("Dole desno pritisni Poresko sanduče.")).toBeVisible();
  await expect(
    page.getByText(
      'Pronađi dva rešenja za godinu: "Rešenje o utvrđivanju akontacija poreza na dohodak građana" i "Rešenje o utvrđivanju akontacija doprinosa za obavezno socijalno osiguranje".',
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Izveštaj o načinu utvrđivanja paušalnog prihoda ti ne treba. Na računaru isto možeš preko portala ePorezi, u poreskom sandučetu.",
    ),
  ).toBeVisible();

  await page.getByRole("button", { name: "Zatvori" }).click();
  await expect(page.getByText("Otvori aplikaciju mPorezi, prijavi se i pritisni ePorezi.")).not.toBeVisible();
});

// Korak 10e-5b: pristupačnost modala "Kako do rešenja" - dodata u deljenoj komponenti Modal.tsx,
// zato ova provera posredno pokriva role/aria/fokus/Escape za svaki modal u aplikaciji.
test("modal 'Kako do rešenja' je pristupačan: dialog, fokus pri otvaranju, Escape i povratak fokusa", async ({
  page,
}) => {
  await page.goto("/porez/dodaj-resenje");
  const dugmeOtvori = page.getByRole("button", { name: "Kako do rešenja" });
  await dugmeOtvori.click();

  const dijalog = page.getByRole("dialog", { name: "Kako do rešenja" });
  await expect(dijalog).toBeVisible();
  await expect(dijalog).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dijalog).not.toBeVisible();
  await expect(dugmeOtvori).toBeFocused();
});

test("link 'Unesi iznose ručno' vodi na postojeću formu /porez/unos", async ({ page }) => {
  await page.goto("/porez/dodaj-resenje");
  await page.getByRole("link", { name: "Unesi iznose ručno" }).click();
  await expect(page).toHaveURL(/\/porez\/unos$/);
});

// Ekran provere pročitanog rešenja (Korak 10e-3, frejm Rez4c/PhRez4c) - lažni servis čitanja uvek vraća
// ISTI, namerno NEPOTPUN odgovor (samo "porez" ima iznos, ostalo prazno - Korak 10e-2), zato se za
// "potpuno pročitano" stanje parsedResult menja DIREKTNO u bazi (set-latest-upload-parsed-result) - NE
// dira se čitač (zadatak). test.beforeEach iznad (čisto stanje po testu) važi i ovde.
test.describe("Korak 10e-3: provera i čuvanje pročitanog rešenja", () => {
  const POTPUN_PREGLED_2029 = {
    godina: 2029,
    // Korak 10e-7c: čuva se PIB FIRME (potvrđen preko spojenog stanja), ne sirova vrednost iz
    // parsedResult - zato mora biti ISTI kao PIB "E2E Probna Firma" (scripts/e2e-seed.ts).
    pib: "123456789",
    // Korak 10e-7c: resenje-potvrda-db.ts sad čita ovo polje pri spajanju (čak i za jedan upload) -
    // "oba" odgovara stvarnom sadržaju ove fiksture (sve 4 stavke popunjene).
    vrstaDokumenta: "oba",
    stavke: {
      porez: {
        mesecniIznosPara: 495_000,
        racunPrimaoca: "84071112284332",
        pozivNaBroj: "97 2322690000007108682",
        trebaRucnuProveru: false,
      },
      pio: {
        mesecniIznosPara: 1_231_128,
        racunPrimaoca: "84071112284332",
        pozivNaBroj: "97 2322690000007108682",
        trebaRucnuProveru: false,
      },
      zdravstveno: {
        mesecniIznosPara: 528_359,
        racunPrimaoca: "84071112284332",
        pozivNaBroj: "97 2322690000007108682",
        trebaRucnuProveru: false,
      },
      nezaposlenost: {
        mesecniIznosPara: 38_473,
        racunPrimaoca: "84071112284332",
        pozivNaBroj: "97 2322690000007108682",
        trebaRucnuProveru: false,
      },
    },
  };

  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
  });

  test("uspešan tok: potpuno pročitano rešenje - 'Sve je tačno, sačuvaj' čuva i vodi na /porez/podeseno (Korak 10e-11: PRVO rešenje firme)", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    e2eDb("set-latest-upload-parsed-result", { parsedResult: POTPUN_PREGLED_2029 });
    await page.reload();

    await expect(page.getByText("Sve provere prošle")).toBeVisible();
    await expect(page.getByText("22.929,60 din")).toBeVisible(); // Ukupno mesečno
    await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();
    // Korak 10e-11: ovo je PRVO ikad sačuvano rešenje za "E2E Probna Firma" u ovom test-nalogu (probni
    // nalog je svež, scripts/e2e-seed.ts) - zato vodi na ekran "Sve je podešeno", ne direktno na /porez
    // (detaljno testirano u e2e/porez-podeseno.spec.ts; ovde samo potvrđujemo da NIJE ostalo na /porez).
    await expect(page).toHaveURL(/\/porez\/podeseno$/);

    const resenje = e2eDb("get-tax-decision", { godina: 2029 });
    expect(resenje.pib).toBe("123456789");
    expect(resenje.fileName).toBe("Resenje.pdf");
    expect(resenje.source).toBe("procitano");
    const poVrsti = Object.fromEntries(
      (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
    );
    expect(poVrsti).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });

    // Fajl je obrisan, upload markiran potvrđenim, pročitane vrednosti NISU zadržane duplo u bazi.
    const upload = e2eDb("get-latest-tax-document-upload");
    expect(upload.status).toBe("potvrdjeno");
    expect(upload.parsedResult).toBeNull();
  });

  test("nepotpuno pročitano - samo 'Ispravi iznose' (bez pilule, bez dugmeta za čuvanje); ispravka i čuvanje", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    // Bilo koji validan fajl - lažni servis (bez markera) uvek vraća ISTI nepotpun odgovor (Korak 10e-2).
    await page.locator('input[type="file"]').setInputFiles(pngPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    await expect(page.getByText("Sve provere prošle")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toHaveCount(0);
    await expect(page.getByText("Proveri ručno").first()).toBeVisible();

    await page.getByRole("link", { name: "Ispravi iznose" }).click();
    await expect(page).toHaveURL(/\/porez\/unos\?uploadId=/);

    // Prepunjeno pročitanim vrednostima (fake kanonski odgovor: SAMO "porez" ima iznos, ostalo prazno).
    await expect(
      page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" }),
    ).toHaveValue("4.950,00");
    await expect(page.getByRole("textbox", { name: "PIO za radni staž" })).toHaveValue("");

    // Popuni ono što nedostaje pa sačuvaj - POSTOJEĆA forma/akcija (Korak 10b-1/10c-1), nepromenjena.
    await page.getByRole("textbox", { name: "PIO za radni staž" }).fill("12.311,28");
    await page.getByRole("textbox", { name: "Zdravstveno osiguranje" }).fill("5.283,59");
    await page.getByRole("textbox", { name: "Osiguranje za slučaj nezaposlenosti" }).fill("384,73");
    await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
    await expect(page).toHaveURL(/\/porez$/);

    const upload = e2eDb("get-latest-tax-document-upload");
    expect(upload.status).toBe("potvrdjeno");

    const resenje = e2eDb("get-tax-decision", { godina: 2026 });
    expect(resenje.source).toBe("procitano");
    const poVrsti = Object.fromEntries(
      (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
    );
    expect(poVrsti).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });
  });

  test("osvežavanje stranice ponovo prikazuje ekran provere za poslednji nepotvrđen fajl", async ({ page }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    await expect(page.getByText("Porez na prihod od samostalne delatnosti")).toBeVisible();
  });

  test("upozorenje o zameni kad firma već ima rešenje za pročitanu godinu (DODATAK, zadatak tačka 5)", async ({
    page,
  }) => {
    e2eDb("create-tax-decision", { godina: 2028 });

    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pngPath);
    e2eDb("set-latest-upload-parsed-result", { parsedResult: { ...POTPUN_PREGLED_2029, godina: 2028 } });
    await page.reload();

    await expect(
      page.getByText(
        "Već imaš rešenje za 2028. Ako sačuvaš, iznosi za tu godinu se zamenjuju. Plaćeni meseci ostaju.",
      ),
    ).toBeVisible();
  });
});

// Spajanje dva rešenja (porez i doprinosi, otpremljena ZASEBNO) u jednu celinu (Korak 10e-7c). Ekran
// provere u OVOM koraku nema način da otpremi drugi fajl dok je već prikazan (to je Korak 10e-7d) - zato
// se drugi upload pravi DIREKTNO u bazi (create-tax-document-upload), isti princip kao
// set-latest-upload-parsed-result iznad.
test.describe("Korak 10e-7c: spajanje dva rešenja otpremljena zasebno", () => {
  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
  });

  test("otpremi porez, pa doprinose (drugi direktno u bazi) - spojene vrednosti, čuvanje upisuje sve četiri i zatvara oba uploada", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    // Prvi upload: lažni servis bez markera vraća SAMO porez, ali NEPOTPUN (samo mesečni iznos, bez
    // računa/poziva - Korak 10e-2) - zato se odmah menja na POTPUN porez (set-latest-upload-parsed-
    // result), isti princip kao "uspešan tok" test iznad.
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", {
      parsedResult: {
        godina: 2026,
        pib: "123456789",
        vrstaDokumenta: "porez",
        stavke: {
          porez: {
            mesecniIznosPara: 495_000,
            racunPrimaoca: "84071112284332",
            pozivNaBroj: "97 2322690000007108682",
            trebaRucnuProveru: false,
          },
          pio: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
          zdravstveno: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
          nezaposlenost: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
        },
      },
    });

    // Drugi upload (doprinosi) - direktno u bazi, noviji od prvog.
    e2eDb("create-tax-document-upload", {
      fileName: "Resenje-doprinosi.pdf",
      createdAt: new Date(Date.now() + 2000).toISOString(),
      parsedResult: {
        godina: 2026,
        pib: "123456789",
        vrstaDokumenta: "doprinosi",
        stavke: {
          porez: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
          pio: {
            mesecniIznosPara: 1_231_128,
            racunPrimaoca: "84071112284332",
            pozivNaBroj: "97 2322690000007108682",
            trebaRucnuProveru: false,
          },
          zdravstveno: {
            mesecniIznosPara: 528_359,
            racunPrimaoca: "84071112284332",
            pozivNaBroj: "97 2322690000007108682",
            trebaRucnuProveru: false,
          },
          nezaposlenost: {
            mesecniIznosPara: 38_473,
            racunPrimaoca: "84071112284332",
            pozivNaBroj: "97 2322690000007108682",
            trebaRucnuProveru: false,
          },
        },
      },
    });
    await page.reload();

    // Spojeno stanje: sve četiri stavke tu, "Sve provere prošle" i dugme za čuvanje se nude (isto
    // ponašanje kao jedan potpun dokument, zadatak tačka H).
    await expect(page.getByText("Sve provere prošle")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toBeVisible();
    await expect(page.getByText("4.950,00 din")).toBeVisible(); // porez - iz PRVOG uploada
    await expect(page.getByText("12.311,28 din")).toBeVisible(); // pio - iz DRUGOG uploada

    await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();
    // Korak 10e-11: PRVO rešenje firme u OVOM describe bloku (prethodni blok, "Korak 10e-3", svoje
    // rešenje briše u afterAll) - vodi na "Sve je podešeno", ne direktno na /porez.
    await expect(page).toHaveURL(/\/porez\/podeseno$/);

    const resenje = e2eDb("get-tax-decision", { godina: 2026 });
    const poVrsti = Object.fromEntries(
      (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
    );
    expect(poVrsti).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });

    // OBA uploada su zatvorena (ne samo onaj čiji je id poslat sa klijenta, Korak 10e-7c odluka F) - ni
    // jedan ne ostaje "procitano" (fajlovi su obrisani preko storage sloja, provereno jedinično).
    const uploadi = e2eDb("list-tax-document-uploads") as { fileName: string; status: string }[];
    expect(uploadi).toHaveLength(2);
    for (const upload of uploadi) {
      expect(upload.status).toBe("potvrdjeno");
    }
  });
});

// Ekran kad je pročitano samo jedno od dva rešenja (Korak 10e-7d). Lažni servis se koristi SAMO za
// otpremanje (da upload prođe svoj tok) - sadržaj se odmah prepravlja na POTPUN, jednogrupni rezultat
// preko set-latest-upload-parsed-result (isti princip kao "uspešan tok" test u Koraku 10e-3), jer lažni
// servis bez markera vraća NEPOTPUN porez (samo iznos, bez računa/poziva - Korak 10e-2).
// Potpuni (racun+poziv popunjeni, ne samo iznos) jednogrupni rezultati - lažni servis bez markera vraća
// NEPOTPUN porez (samo iznos - Korak 10e-2), zato se za "čist" fali_porez/fali_doprinosi prikaz koristi
// direktan upis u bazu (set-latest-upload-parsed-result), isti princip kao Korak 10e-3 "uspešan tok" test.
const POREZ_KOMPLETAN = {
  godina: 2026,
  pib: "123456789",
  vrstaDokumenta: "porez",
  stavke: {
    porez: {
      mesecniIznosPara: 495_000,
      racunPrimaoca: "84071112284332",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
    pio: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    zdravstveno: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    nezaposlenost: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
  },
};

const DOPRINOSI_KOMPLETAN = {
  godina: 2026,
  pib: "123456789",
  vrstaDokumenta: "doprinosi",
  stavke: {
    porez: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    pio: {
      mesecniIznosPara: 1_231_128,
      racunPrimaoca: "84072121184326",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
    zdravstveno: {
      mesecniIznosPara: 528_359,
      racunPrimaoca: "84072121184326",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
    nezaposlenost: {
      mesecniIznosPara: 38_473,
      racunPrimaoca: "84072121184326",
      pozivNaBroj: "97 2322690000007108682",
      trebaRucnuProveru: false,
    },
  },
};

test.describe("Korak 10e-7d: fali jedno od dva rešenja", () => {
  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
  });

  test("(a) samo porez otpremljen - značka 'Fali jedno rešenje', dugme 'Otpremi rešenje o doprinosima', BEZ dugmeta za čuvanje", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: POREZ_KOMPLETAN });
    await page.reload();

    await expect(page.getByText("Fali jedno rešenje")).toBeVisible();
    // Korak 10e-7f: isprekidan red je postao zona za otpremanje (zadatak tačka 2) - statičan tekst
    // "Rešenje o doprinosima: čeka se" je zamenjen pozivom na akciju.
    await expect(page.getByText("Izaberi fajl ili prevuci ovde")).toBeVisible();
    await expect(page.getByText("Čeka rešenje o doprinosima")).toHaveCount(3); // pio, zdravstveno, nezaposlenost
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toHaveCount(0);
    await expect(page.getByText("Čuvanje se nudi kad su sva četiri iznosa tu.")).toBeVisible();
  });

  test("(b) samo doprinosi otpremljeni - dugme 'Otpremi rešenje o porezu', BEZ dugmeta za čuvanje", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: DOPRINOSI_KOMPLETAN });
    await page.reload();

    await expect(page.getByText("Fali jedno rešenje")).toBeVisible();
    // Korak 10e-7f: isprekidan red je postao zona za otpremanje (zadatak tačka 2).
    await expect(page.getByText("Izaberi fajl ili prevuci ovde")).toBeVisible();
    await expect(page.getByText("Čeka rešenje o porezu")).toBeVisible();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o porezu" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toHaveCount(0);
  });

  test("(c) posle drugog rešenja - ekran pokazuje OBA fajla i nudi čuvanje", async ({ page }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: POREZ_KOMPLETAN });
    await page.reload();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();

    // Korak 10e-7f: dugme više ne resetuje ekran na zonu za prevlačenje - samo otvara isti (deljeni,
    // skriveni) file input, koji je od sada jedini input[type=file] na ekranu (ekran "provera" ne crta
    // više početnu zonu). Desna kartica (pročitano) ostaje vidljiva cele vreme - to posebno provera
    // "Korak 10e-7f" blok ispod.
    await page.locator('input[type="file"]').setInputFiles(pngPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: DOPRINOSI_KOMPLETAN });
    await page.reload();

    // Korak 10e-7d popravka: značka "Sve provere prošle" i dugme "Sve je tačno, sačuvaj" MORAJU biti
    // vidljivi ZAJEDNO (oba čitaju isto pregled.svePotpuno, DodajResenjeForm.tsx) - na širini ovog testa
    // (Playwright podrazumevana, desktop) ovo je slučaj; na telefonskim širinama (≤767px) značka se NE
    // crta po postojećem, namernom pravilu od Koraka 10e-6 (PhRez4c je ne crta) - to NIJE greška 10e-7d,
    // navedeno u izveštaju.
    await expect(page.getByText("Sve provere prošle")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toBeVisible();
    await expect(page.getByText("Resenje.pdf")).toBeVisible();
    await expect(page.getByText("slika-resenja.png")).toBeVisible();

    await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();
    // Korak 10e-11: PRVO rešenje firme u OVOM describe bloku (prethodni blok svoje briše u afterAll) -
    // vodi na "Sve je podešeno", ne direktno na /porez.
    await expect(page).toHaveURL(/\/porez\/podeseno$/);

    const resenje = e2eDb("get-tax-decision", { godina: 2026 });
    const poVrsti = Object.fromEntries(
      (resenje.obligations as { kind: string; monthlyAmount: number }[]).map((o) => [o.kind, o.monthlyAmount]),
    );
    expect(poVrsti).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });

    const uploadi = e2eDb("list-tax-document-uploads") as { status: string }[];
    expect(uploadi).toHaveLength(2);
    for (const upload of uploadi) expect(upload.status).toBe("potvrdjeno");
  });
});

// Otpremanje DRUGOG rešenja na istom ekranu, bez resetovanja (Korak 10e-7f). Desna kartica ("Šta sam
// pročitao") ostaje montirana cele vreme - ovi testovi dokazuju da klik na dugme ne menja ekran/URL (a),
// da se ažuriranje desi na licu mesta bez reload-a (b, preko DOM markera postavljenog ručno - nestao bi i
// na reload-u i na remontiranju), i da greška ostaje u isprekidanom redu dok pročitano ostaje netaknuto
// (c). Potpunost spojenih dokumenata (sva četiri iznosa, čuvanje) je već dokazana u Koraku 10e-7c/7d preko
// upisa direktno u bazu - ovde je poenta MEHANIKA (nema reload-a/remonta), ne potpunost drugog dokumenta.
test.describe("Korak 10e-7f: otpremanje drugog rešenja na istom ekranu", () => {
  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
  });

  test("(a) klik na 'Otpremi rešenje o doprinosima' ne sakriva desnu karticu i ne menja URL", async ({ page }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: POREZ_KOMPLETAN });
    await page.reload();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();

    const urlPre = page.url();
    // Zadatak tačka 3: dugme SAMO otvara izbor fajla (isti input), ne menja ekran - ne biramo fajl ovde.
    await page.getByRole("button", { name: "Otpremi rešenje o doprinosima" }).click();

    await expect(page.locator('[class*="pregledKartica"]')).toBeVisible();
    await expect(page.getByText("Šta sam pročitao", { exact: true })).toBeVisible();
    await expect(page.getByText("Resenje.pdf")).toBeVisible();
    expect(page.url()).toBe(urlPre);
  });

  test("(b) posle otpremanja drugog fajla desna kartica se ažurira BEZ reload-a (isti DOM čvor, ista adresa)", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: POREZ_KOMPLETAN });
    await page.reload();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();

    const urlPre = page.url();
    // Ručni marker na desnoj kartici - reload ili remontiranje bi ga izgubili (React ih ne upravlja),
    // ostaje SAMO ako je čvor isti nakon drugog otpremanja (zadatak tačka 1/5: "isti klijentski state").
    await page.locator('[class*="pregledKartica"]').evaluate((el) => el.setAttribute("data-e2e-marker", "isti-cvor"));

    // Drugi fajl ide kroz ISTI deljeni input kao dugme (zadatak tačka 3). Bez marker-fajla za POTPUN
    // rezultat ovde (lažni servis bez markera daje nepotpun porez) - poenta ovog testa je mehanika
    // (nema reload-a), ne potpunost; potpunost dva spojena dokumenta je u Koraku 10e-7c/7d.
    await page.locator('input[type="file"]').setInputFiles(samoDoprinosiPath);
    await expect(page.getByText("resenje-doprinosi.pdf")).toBeVisible();

    await expect(page.locator('[class*="pregledKartica"]')).toHaveAttribute("data-e2e-marker", "isti-cvor");
    expect(page.url()).toBe(urlPre);
    await expect(page.getByText("Resenje.pdf")).toBeVisible();
  });

  test("(c) greška (pogrešna firma) se prikazuje u isprekidanom redu, pročitano i desna strana ostaju netaknuti", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: POREZ_KOMPLETAN });
    await page.reload();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();

    const urlPre = page.url();
    await page.locator('input[type="file"]').setInputFiles(pogresnaFirmaPath);

    // Kratka poruka u istom redu (zadatak tačka 6) - NE cela Rez5 kartica (ta nema tačku na kraju).
    await expect(page.getByText("Ovo rešenje nije za tvoju firmu.")).toBeVisible();
    await expect(page.getByText("Resenje.pdf")).toBeVisible();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();
    expect(page.url()).toBe(urlPre);
  });
});

// Poređenje PIB-a (Korak 10e-4, frejm Rez5/PhRez5). Lažni servis podrazumevano vraća ISTI PIB kao "E2E
// Probna Firma" (123456789, scripts/e2e-seed.ts) - markeri biraju drugačije ponašanje, videti
// lazniRezultatCitanja (resenje-citanje.ts).
test.describe("Korak 10e-4: poređenje PIB-a", () => {
  test("PIB se poklapa - ponaša se kao do sada (Rez4c, status 'procitano')", async ({ page }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    const upload = e2eDb("get-latest-tax-document-upload");
    expect(upload.status).toBe("procitano");
    expect(upload.pibNaResenju).toBeNull();
  });

  test("PIB se NE poklapa - Rez5, ništa nije upisano u TaxDecision, fajl i parsedResult su obrisani", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pogresnaFirmaPath);

    await expect(page.getByRole("heading", { name: "Ovo rešenje nije za tvoju firmu" })).toBeVisible();
    await expect(
      page.getByText("PIB na rešenju se ne poklapa sa PIB-om firme koju si uneo. Zbog toga ga nisam upisao."),
    ).toBeVisible();
    await expect(page.getByText("999999999")).toBeVisible(); // PIB na rešenju
    await expect(page.getByText("123456789")).toBeVisible(); // PIB tvoje firme
    // Telefon nema desnu pomoćnu karticu (zadatak) - ovde je pane desktop širine, kartica OSTAJE.
    await expect(page.getByText("Ili prosledi mejlom")).toBeVisible();

    const upload = e2eDb("get-latest-tax-document-upload");
    expect(upload.status).toBe("pogresna_firma");
    expect(upload.parsedResult).toBeNull();
    expect(upload.pibNaResenju).toBe("999999999");
    expect(upload.pibFirme).toBe("123456789");

    const resenje = e2eDb("get-tax-decision", { godina: 2026 });
    expect(resenje).toBeNull();
  });

  test("PIB nije pročitan - NIJE neslaganje, ostaje Rez4c ali BEZ pilule/dugmeta za čuvanje (zadatak tačka 2)", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(bezPibaPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    await expect(page.getByText("Sve provere prošle")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ispravi iznose" })).toBeVisible();

    const upload = e2eDb("get-latest-tax-document-upload");
    expect(upload.status).toBe("procitano");
    expect(upload.parsedResult.pib).toBeNull();
  });

  test("osvežavanje stranice na Rez5 - ostaje prikazano dok korisnik ne izabere dugme", async ({ page }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pogresnaFirmaPath);
    await expect(page.getByRole("heading", { name: "Ovo rešenje nije za tvoju firmu" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Ovo rešenje nije za tvoju firmu" })).toBeVisible();
    await expect(page.getByText("999999999")).toBeVisible();
  });

  test("'Učitaj drugo rešenje' zatvara upload i vraća na Rez2 - ostaje zatvoren i posle osvežavanja", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pogresnaFirmaPath);
    await expect(page.getByRole("heading", { name: "Ovo rešenje nije za tvoju firmu" })).toBeVisible();

    await page.getByRole("button", { name: "Učitaj drugo rešenje" }).click();
    await expect(page.getByText("Prevuci rešenje ovde")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Prevuci rešenje ovde")).toBeVisible();

    const upload = e2eDb("get-latest-tax-document-upload");
    expect(upload.status).toBe("zatvoreno");
  });

  test("'Proveri podatke firme' vodi na ekran profila firme (PIB)", async ({ page }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pogresnaFirmaPath);
    await expect(page.getByRole("heading", { name: "Ovo rešenje nije za tvoju firmu" })).toBeVisible();

    await page.getByRole("link", { name: "Proveri podatke firme" }).click();
    await expect(page).toHaveURL(/\/podesavanja\/profil-i-firma$/);
    await expect(page.getByRole("textbox", { name: "PIB" })).toBeVisible();
  });
});

// Čišćenje napuštenih otpremanja (Korak 10e-7e) - bez izmene izgleda ekrana, samo potvrđuje da
// otpremanje i dalje radi uredno i da se usput tiho obriše stari napušten red (>7 dana).
test.describe("Korak 10e-7e: čišćenje napuštenih otpremanja", () => {
  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
  });

  test("stari napušten upload (>7 dana) se tiho obriše pri novom otpremanju - otpremanje i dalje radi uredno", async ({
    page,
  }) => {
    const osamDanaPre = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    // Status "ucitano" (ne "procitano") - ne postaje "najnoviji nepotvrđen" (ucitajStanjeDodajResenje
    // gleda samo procitano/pogresna_firma), pa ne blokira zonu za prevlačenje ispod.
    const stari = e2eDb("create-tax-document-upload", {
      fileName: "napusteno-stari.pdf",
      status: "ucitano",
      createdAt: osamDanaPre,
      parsedResult: null,
    }) as { id: string };

    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();

    const uploadi = e2eDb("list-tax-document-uploads") as { id: string }[];
    expect(uploadi.find((u) => u.id === stari.id)).toBeUndefined(); // stari je obrisan čišćenjem
    expect(uploadi).toHaveLength(1); // ostaje SAMO upravo otpremljeni
  });
});

// Čuvanje originala posle potvrde i kartica Rešenje sa dva dokumenta (Korak 10e-8). Originalni fajl se OD
// SADA ČUVA posle "Sve je tačno, sačuvaj" (ranije se brisao) - "Pogledaj" ga otvara u novom tabu preko
// zaštićene rute /api/porez/dokumenti/[id]. Potpunost (sva 4 iznosa) i dalje ide preko DB-override+reload
// trika (isti princip kao Korak 10e-7d) - lažni servis bez markera ne vraća potpun rezultat; poenta OVOG
// testa je čuvanje fajla i kartica na /porez, ne logika čitanja/spajanja (ta je već pokrivena gore).
test.describe("Korak 10e-8: čuvanje originala i kartica Rešenje sa dva dokumenta", () => {
  test.afterAll(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
  });

  test("otpremi oba rešenja i potvrdi - kartica Rešenje prikazuje DVA reda (porez pa doprinosi), tačan datum i radno dugme 'Pogledaj'", async ({
    page,
  }) => {
    await page.goto("/porez/dodaj-resenje");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
    e2eDb("set-latest-upload-parsed-result", { parsedResult: POREZ_KOMPLETAN });
    await page.reload();
    await expect(page.getByRole("button", { name: "Otpremi rešenje o doprinosima" })).toBeVisible();

    // Drugi fajl - ISTI (deljeni) input kao zona/dugme u levoj kartici (Korak 10e-7f).
    await page.locator('input[type="file"]').setInputFiles(pngPath);
    e2eDb("set-latest-upload-parsed-result", { parsedResult: DOPRINOSI_KOMPLETAN });
    await page.reload();
    await expect(page.getByRole("button", { name: "Sve je tačno, sačuvaj" })).toBeVisible();

    await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();
    // Korak 10e-11: PRVO rešenje firme u OVOM describe bloku (prethodni blok svoje briše u afterAll) -
    // vodi na "Sve je podešeno" umesto direktno na /porez. Poenta OVOG testa je kartica Rešenje na
    // /porez (ne redirekt sâm) - zato se ovde eksplicitno ide na /porez, da ostatak testa ostane isti.
    await expect(page).toHaveURL(/\/porez\/podeseno$/);
    await page.goto("/porez");

    // Redosled: porez (Resenje.pdf) PA doprinosi (slika-resenja.png) - zadatak tačka 3, bez obzira na to
    // koji je otpremljen/potvrđen posle (ovde je to doprinosi).
    const dokumentRedovi = page.locator('[class*="fajlRed"]');
    await expect(dokumentRedovi).toHaveCount(2);
    await expect(dokumentRedovi.nth(0)).toContainText("Resenje.pdf");
    await expect(dokumentRedovi.nth(1)).toContainText("slika-resenja.png");

    const danasTekst = `Dodato ${formatDatumDugiGenitiv(new Date())}.`;
    await expect(page.getByText(danasTekst)).toHaveCount(2);

    // Resenje.pdf (porez) je PDF, slika-resenja.png (doprinosi) je PNG (vidi test fajlove u beforeAll) -
    // Content-Type mora pratiti STVARAN mimeType svakog dokumenta, ne pretpostaviti "application/pdf" za
    // oba (zadatak tačka 2: "Content-Type iz mimeType").
    const OCEKIVAN_TIP = ["application/pdf", "image/png"];
    const dugmad = page.getByRole("link", { name: "Pogledaj" });
    await expect(dugmad).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const dugme = dugmad.nth(i);
      await expect(dugme).toHaveAttribute("target", "_blank");
      await expect(dugme).toHaveAttribute("rel", "noopener noreferrer");
      const href = await dugme.getAttribute("href");
      expect(href).toMatch(/^\/api\/porez\/dokumenti\//);
      const odgovor = await page.request.get(href!);
      expect(odgovor.status()).toBe(200);
      expect(OCEKIVAN_TIP).toContain(odgovor.headers()["content-type"]);
    }
  });

  test("korisnik ne može da otvori dokument TUĐE firme preko ID-a (ruta vraća 404)", async ({ page }) => {
    const drugaFirma = e2eDb("create-other-business") as { userId: string; businessId: string };
    try {
      const tudjiUpload = e2eDb("create-tax-document-upload", {
        businessId: drugaFirma.businessId,
        fileName: "tudje-resenje.pdf",
        status: "potvrdjeno",
        parsedResult: null,
      }) as { id: string };

      await page.goto("/porez");
      const odgovor = await page.request.get(`/api/porez/dokumenti/${tudjiUpload.id}`);
      expect(odgovor.status()).toBe(404);
    } finally {
      e2eDb("delete-other-business", { userId: drugaFirma.userId });
    }
  });
});
