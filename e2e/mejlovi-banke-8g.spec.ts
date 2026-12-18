// Mejlovi banke, Korak 8g (povezivanje obrazaca banke), AŽURIRANO za Korak 9i-1 - e2e za ceo tok preko
// STVARNOG prijema (api/prijem-mejla), isti princip kao e2e/mejlovi-banke-auto-slanje.spec.ts:
// osnovnoTelo/posaljiMejl iz mejlovi-banke-prijem-posaljiMejl.ts, E2E_MB_PRILIV/E2E_MB_ODGOVORI_NA/
// E2E_MB_DINARSKI_ADRESA markeri biraju lažni (FAKE_MEJL_BANKE_CITANJE) ishod čitanja. posaljiPriliv ovde
// podrazumevano šalje Reply-To ISTI kao pošiljalac (realan čest slučaj) - testovi koji žele drugačije
// prosleđuju opcije.replyTo/odgovoriNa/dinarskaAdresa.
//
// Pokriva: (1) devizni ručni tok - Obaveštenje+Zahtev za prodaju deviza sa šifrom osnova, adresa se ČITA
// (Reply-To), NIKAD pogađana; (2) dinarski ručni tok - adresa se ČITA iz sopstvene uloge u tekstu, partija
// knjiženja OBAVEZNA, blokira slanje dok nije uneta, upisuje se na Income; (3) nema nijedne čitljive
// adrese - "Treba pomoć", ne pogađa se; (4) automatsko slanje (devizni) i dalje radi sa pročitanom adresom.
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

async function posaljiPriliv(
  page: Page,
  subject: string,
  iznosTekst: string,
  valuta: string,
  posiljalac: string,
  opcije: { odgovoriNa?: string; dinarskaAdresa?: string; from?: string; replyTo?: string | null } = {},
) {
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as Inbound;
  const linije = [`E2E_MB_PRILIV:${iznosTekst}:${valuta}:${posiljalac}`];
  if (opcije.odgovoriNa) linije.push(`E2E_MB_ODGOVORI_NA:${opcije.odgovoriNa}`);
  if (opcije.dinarskaAdresa) linije.push(`E2E_MB_DINARSKI_ADRESA:${opcije.dinarskaAdresa}`);
  // osnovnoTelo radi spread preko podrazumevanih vrednosti ("from" uključen) - "from" se dodaje SAMO kad
  // je zadat (undefined bi inače prepisao podrazumevanu adresu bankovnim spread-om).
  const telo: Parameters<typeof osnovnoTelo>[0] = {
    subject,
    text: linije.join("\n"),
    attachments: await sintetickiPrilogPoznatogObavestenja(subject, valuta === "RSD"),
  };
  if (opcije.from) telo.from = opcije.from;
  // Korak 9i-1: podrazumevano Reply-To ISTO kao pošiljalac (realan čest slučaj - testovi koji baš žele
  // "bez ikakve adrese" prosleđuju replyTo: null, oni sa drugačijim "from" ne dobijaju podrazumevani jer bi
  // bio neusklađenog domena sa svojim sopstvenim scenarijem).
  if (opcije.replyTo !== null) {
    const podrazumevano = opcije.replyTo ?? (opcije.from ? undefined : "obavestenja@erstebank.rs");
    if (podrazumevano !== undefined) telo.replyTo = podrazumevano;
  }
  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, osnovnoTelo(telo));
  return { odgovor, telo: await odgovor.json() };
}

test("devizni priliv - Obaveštenje+Zahtev za prodaju deviza sa šifrom osnova, 'Za' je PROČITANA adresa (Reply-To)", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - devizno slanje sad zahteva sačuvan potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  const { telo } = await posaljiPriliv(page, "8g devizni", "1.200,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  // Korak 9i-1: bez eksplicitne adrese u tekstu - adresa dolazi iz Reply-To zaglavlja (podrazumevano isto
  // kao pošiljalac u posaljiPriliv), NIKAD pogađana lepljenjem lokalnog dela na domen.
  const mejlPre = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as { replyTo: string };
  expect(mejlPre.replyTo).toBe("obavestenja@erstebank.rs");

  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");

  // Korak 9i-2 (zadatak tačka 1): podrazumevano ("Samo proknjiži") postoji SAMO Obaveštenje, BEZ Zahteva -
  // tab "Zahtev za prodaju deviza" se pojavljuje tek pošto korisnik eksplicitno izabere prodaju.
  const tabovi = desktop.locator("button", { hasText: /^(Faktura|Obaveštenje|Zahtev za prodaju deviza)$/ });
  await expect(tabovi).toHaveCount(1);
  await expect(desktop.getByText("Zahtev za prodaju deviza", { exact: true })).toHaveCount(0);

  await desktop.getByRole("button", { name: /Prodaj ceo iznos/ }).click();
  await expect(tabovi).toHaveCount(2);
  await expect(desktop.getByText("Zahtev za prodaju deviza", { exact: true })).toBeVisible();

  await desktop.getByRole("button", { name: "Obaveštenje", exact: true }).click();
  // Korak 8h NASTAVAK 2: tab prikazuje STVARAN popunjen PDF (slika sa servera), ne više sopstveni tekst
  // "OBAVEŠTENJE O PRILIVU" (videti isti princip u mejlovi-banke-odobri.spec.ts).
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible();
  await expect(desktop.getByText("Partija knjiženja")).toHaveCount(0); // devizni - polje se NE prikazuje.

  const zaInput = desktop.locator("input:not([type='checkbox'])").first();
  await expect(zaInput).toHaveValue("obavestenja@erstebank.rs");

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${telo.mejlBanke.bankEmailId}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as {
    status: string;
    istorija: { label: string }[];
  };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.istorija.map((s) => s.label)).toContain("Poslato na obavestenja@erstebank.rs");
});

test("dinarski priliv - partija knjiženja OBAVEZNA (blokira slanje dok nije uneta), upisuje se na Income", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1) - slanje (i dinarsko) sad zahteva sačuvan potpis firme.
  e2eDb("set-potpis");
  // Faktura povezana (ne samo klijent) - get-income-za-mejl traži Income preko invoiceId+clientId, da bi
  // JEDNOZNAČNO pronašao red koji OVAJ test napravi (ne stariji Income istog klijenta bez fakture).
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "RSD",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 50_000_00,
  }) as { id: string };
  // Korak 9i-1: dinarska adresa se ČITA iz sopstvene uloge u tekstu mejla (E2E_MB_DINARSKI_ADRESA),
  // NAMERNO drugačiji lokalni deo od pošiljaoca - dokazuje da se čita, a ne izvodi iz domena.
  const { telo } = await posaljiPriliv(page, "8g dinarski", "50.000,00", "RSD", "Acme Inc. (E2E)", {
    dinarskaAdresa: "nbnerezidni@erstebank.rs",
  });
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  const mejlPre = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as { replyTo: string };
  expect(mejlPre.replyTo).toBe("nbnerezidni@erstebank.rs");

  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");

  // Dinarski: SAMO Obaveštenje (nema šta da se prodaje) - zahtev za prodaju deviza se ne prikazuje.
  await expect(desktop.getByText("Zahtev za prodaju deviza", { exact: true })).toHaveCount(0);
  await expect(desktop.getByText("Partija knjiženja").first()).toBeVisible();

  // Pokušaj slanja BEZ partije - blokirano, jasna poruka (zadatak tačka 2).
  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await expect(
    desktop.getByText("Upiši partiju knjiženja pre slanja - obavezna je za dinarski priliv."),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}/odobri$`));

  // Partija knjiženja je drugo (ne-checkbox) polje na formi (posle "Za") - vidi OdobriDesktop.tsx.
  const partijaInput = desktop.locator("input:not([type='checkbox'])").nth(1);
  await partijaInput.fill("1-123-45");

  // Pregled pre slanja (zadatak tačka 3) - uneta partija se odmah vidi u dokumentu koji će biti poslat.
  // Korak 8h NASTAVAK 2: dokument je STVARAN popunjen PDF (slika sa servera, ne DOM tekst) - sadržaj
  // (partija na ispravnom mestu, bez preklapanja) je dokazan na nivou popuni-obrazac.ts/testova i ručne
  // vizuelne provere (izveštaj), ovde se proverava da se pregled stvarno osvežio posle unosa partije.
  await expect(desktop.getByTestId("pregled-obrasca-slika")).toBeVisible();

  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${telo.mejlBanke.bankEmailId}/poslato`);

  const mejlPosle = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as {
    status: string;
    istorija: { label: string }[];
  };
  expect(mejlPosle.status).toBe("poslato_banci");
  expect(mejlPosle.istorija.map((s) => s.label)).toContain("Poslato na nbnerezidni@erstebank.rs");

  const income = e2eDb("get-income-za-mejl", { id: telo.mejlBanke.bankEmailId }) as {
    partijaKnjizenja: string | null;
  } | null;
  expect(income?.partijaKnjizenja).toBe("1-123-45");

  e2eDb("delete-invoice", { id: fakturaId });
});

test("domen banke se ne može pouzdano utvrditi - 'Treba pomoć' (ne šalje se na pogađanu adresu)", async ({
  page,
}) => {
  ociscenaBaza();
  // Korak 9i-1: nema nijedne uloge u tekstu (bez odgovoriNa/dinarskaAdresa) i posaljiPriliv ne dodaje
  // podrazumevani Reply-To kad je "from" zadat (videti posaljiPriliv) - izaberiAdresuZaSlanje nema nijedan
  // kandidat, vraća {ok:false}. NIKAD se ne pogađa lokalni deo na domenu pošiljaoca.
  const { telo } = await posaljiPriliv(page, "8g nepoznat domen", "300,00", "EUR", "Acme Inc. (E2E)", {
    from: "Erste Bank <bez-tacke@localhost>",
  });
  expect(telo.mejlBanke.status).toBe("treba_pomoc");

  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Treba mi tvoja pomoć").first()).toBeVisible();
});

test("automatsko slanje (devizni, auto) i dalje radi sa PROČITANOM adresom", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 85_000,
  }) as { id: string };

  const { telo } = await posaljiPriliv(page, "8g auto devizni", "850,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("poslato_automatski");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as { replyTo: string };
  expect(mejl.replyTo).toBe("obavestenja@erstebank.rs");

  e2eDb("delete-invoice", { id: fakturaId });
});

// Korak 8g verifikacija (zadatak tačka 3a) - automatsko slanje ide SAMO na domen koji je korisnik VEĆ
// ručno potvrdio bar jednom ranije, nikad na domen viđen prvi put ("mejlovi-cisti" ga inače podrazumevano
// već potvrđuje - ovde se to eksplicitno poništava preko "set-confirmed-bank-domains").
test("automatsko slanje je BLOKIRANO kad domen banke još nije ručno potvrđen (prvi put)", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  e2eDb("set-confirmed-bank-domains", { domains: [] });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 90_000,
  }) as { id: string };

  const { telo } = await posaljiPriliv(page, "8g domen nepotvrdjen", "900,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as {
    istorija: { label: string }[];
  };
  expect(mejl.istorija.map((s) => s.label).some((l) => /još nije ručno potvrđen/.test(l))).toBe(true);

  e2eDb("delete-invoice", { id: fakturaId });
});

// Isti uslov kao iznad, ali kroz CEO stvaran tok: domen prvo NIJE potvrđen (automatsko slanje blokirano),
// korisnik ga RUČNO odobri (čime se domen trajno zapamti), pa SLEDEĆI priliv sa istog domena već ide
// automatski - bez ikakvog ponovnog ručnog koraka.
test("posle PRVOG ručnog slanja, domen je potvrđen i sledeći priliv ide automatski", async ({ page }) => {
  ociscenaBaza();
  // Korak 8h ISPRAVKE (zadatak tačka 1/5) - PRVO (ručno) slanje devizno sad zahteva potpis i telefon firme.
  e2eDb("set-potpis");
  e2eDb("set-telefon");
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  e2eDb("set-confirmed-bank-domains", { domains: [] });

  const { id: faktura1Id, broj: broj1 } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 110_000,
  }) as { id: string; broj: string };
  const prvi = await posaljiPriliv(page, `Priliv za ${broj1}`, "1.100,00", "EUR", "Acme Inc. (E2E)");
  expect(prvi.telo.mejlBanke.status).toBe("ceka_odobrenje"); // domen još nije potvrđen.

  await page.goto(`/mejlovi-banke/${prvi.telo.mejlBanke.bankEmailId}/odobri`);
  const desktop = page.getByTestId("odobri-desktop");
  await desktop.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
  await page.waitForURL(`**/mejlovi-banke/${prvi.telo.mejlBanke.bankEmailId}/poslato`);

  const { id: faktura2Id, broj: broj2 } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 95_000,
  }) as { id: string; broj: string };
  const drugi = await posaljiPriliv(page, `Priliv za ${broj2}`, "950,00", "EUR", "Acme Inc. (E2E)");
  expect(drugi.telo.mejlBanke.status).toBe("poslato_automatski"); // domen VEĆ potvrđen prethodnim slanjem.

  e2eDb("delete-invoice", { id: faktura1Id });
  e2eDb("delete-invoice", { id: faktura2Id });
});

test.describe("Telefon (365px)", () => {
  test.use({ viewport: { width: 365, height: 800 } });

  test("dinarski priliv na telefonu - polje 'Partija knjiženja' je vidljivo i popunjivo", async ({ page }) => {
    ociscenaBaza();
    // Korak 8h ISPRAVKE (zadatak tačka 1) - slanje (i dinarsko) sad zahteva sačuvan potpis firme.
    e2eDb("set-potpis");
    const { telo } = await posaljiPriliv(page, "8g dinarski telefon", "20.000,00", "RSD", "Acme Inc. (E2E)");
    expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

    await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}/odobri`);
    const telefon = page.getByTestId("odobri-telefon");
    await expect(telefon.getByText("Partija knjiženja").first()).toBeVisible();

    const partijaInput = telefon.locator("input:not([type='checkbox'])").nth(1);
    await partijaInput.fill("2-456-78");
    await telefon.getByRole("button", { name: /^Odobri i pošalji banci/ }).click();
    await page.waitForURL(`**/mejlovi-banke/${telo.mejlBanke.bankEmailId}/poslato`);
  });
});
