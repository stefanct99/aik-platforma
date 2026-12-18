// Mejlovi banke, Korak 6d ("detalj mejla u statusu 'Poslato automatski'", Mb10/Mb11/PhMb10/PhMb11) - e2e za
// KOMPOZICIJU detalja (uzrok slanja, kartica "Slanje"/"Poslato banci"/"Prodaja deviza"/"Istorija", stanje
// kursa, navigacija). Isti princip kao mejlovi-banke-auto-slanje.spec.ts (STVARAN prijem preko
// api/prijem-mejla za scenarije koji prolaze kroz pravi tok), ali ovde je fokus na DETALJ EKRANU, ne na
// uslovima automatskog slanja (ti su već pokriveni tamo).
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
      // Korak 8h NASTAVAK 3 (zadatak tačka 1/2): bez STVARNOG, prepoznatog priloga obrasca banke ovi
      // testovi ne stižu dalje od "Treba pomoć" (mejl-banke-obrada-db.ts, obavezna provera) - svi testovi
      // u ovom fajlu koji očekuju uspešno slanje/prikaz kompozicije trebaju ovaj prilog.
      attachments: await sintetickiPrilogPoznatogObavestenja(subject, valuta === "RSD"),
      // Korak 9i-1: podrazumevano Reply-To ISTO kao pošiljalac (ovaj fajl ne menja "from") - adresa se čita
      // odatle kad tekst ne navodi ulogu eksplicitno.
      replyTo: "obavestenja@erstebank.rs",
    }),
  );
  return (await odgovor.json()) as { mejlBanke: { status: string; bankEmailId: string } };
}

// Korak 8g (zadatak tačka 4): dinarski priliv NIKAD ne kvalifikuje se za automatsko slanje (partija
// knjiženja zahteva ručni unos) - ranije je ovaj scenario koristio dinarski priliv da pokaže "Poslato
// automatski" kompoziciju, sad je prebačen na devizni/proknjizi (dinarski-nikad-automatski je već
// pokriven u e2e/mejlovi-banke-auto-slanje.spec.ts test "a"). Korak 9i-2: automatsko slanje NIKAD ne šalje
// Zahtev za prodaju deviza (ni kad je fxMode "proknjizi", ni inače) - prilog je uvek SAMO Faktura+
// Obaveštenje, zato su dole samo DVA priloga (ranije tri).
test("opšti uzrok, devizni (proknjizi) - 'Otvori fakturu' (stvaran link), kartica 'Slanje', 'Poslato banci' sa DVA priloga (bez Zahteva), Šta sam uradio", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 180_000,
  }) as { id: string; broj: string };

  const { mejlBanke } = await posaljiPriliv(page, "6d a) opšti uzrok devizni", "1.800,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("poslato_automatski");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  const dugmeFaktura = desktop.getByRole("link", { name: `Otvori fakturu ${broj}` });
  await expect(dugmeFaktura).toBeVisible();
  expect(await dugmeFaktura.getAttribute("href")).toBe(`/fakture/${fakturaId}`);
  await expect(desktop.getByRole("link", { name: "Promeni podešavanje" })).toHaveCount(0);

  await expect(desktop.getByText("Slanje", { exact: true })).toBeVisible();
  await expect(desktop.getByText("Za Acme Inc. (E2E) šaljem automatski, bez pitanja.")).toBeVisible();

  await expect(desktop.getByText(`Faktura ${broj.replace(/\//g, "-")}.pdf`)).toBeVisible();
  await expect(desktop.getByText("Obaveštenje o prilivu.pdf")).toBeVisible();
  await expect(desktop.getByText("Zahtev za prodaju deviza.pdf")).toHaveCount(0);

  await expect(
    desktop.getByText("Priliv ostaje na deviznom računu, prodaju ne radim automatski - to je uvek tvoj izbor pri odobravanju."),
  ).toBeVisible();
  await expect(desktop.getByText(`Faktura ${broj} je označena kao plaćena.`)).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});

// Korak 9i-2: automatsko slanje NIKAD ne prodaje devize (fxProdatoAmount ostaje null - vidi
// e2e/mejlovi-banke-auto-slanje.spec.ts, testovi b/c) - zato se "poslato_automatski SA prodajom, kurs još
// nepoznat" kompozicija ovde više ne može proizvesti kroz STVARAN prijem. Testira se preko fixture-a
// (create-bank-email, isti princip kao test "stanje sa POZNATIM kursom" ispod) - fokus testa je kompozicija
// DETALJ EKRANA za to stanje, ne sâm tok prijema (koji je pokriven gore).
test("devizni, poslato_automatski SA prodajom (proxy fixture), kurs NEPOZNAT - BEZ kartice 'Slanje', 'Čeka banku'/'Čekam kurs od banke'", async ({
  page,
}) => {
  ociscenaBaza();
  const sentAt = new Date();
  const mejl = e2eDb("create-bank-email", {
    subject: "6d b) devizni prodaja nepoznat kurs",
    body: "Nebitno.",
    receivedAt: sentAt.toISOString(),
    amount: 240_000,
    currency: "EUR",
    clientName: "Acme",
    status: "poslato_automatski",
    sentAt: sentAt.toISOString(),
    staSamUradio: ["Pročitao sam mejl.", "Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs."],
    istorija: [
      { label: "Mejl banke je stigao", at: sentAt.toISOString() },
      { label: "Pripremio sam dokumenta", at: sentAt.toISOString() },
      { label: "Poslato automatski", at: sentAt.toISOString(), uzrok: "izuzetak" },
    ],
    fxProdatoAmount: 240_000,
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${mejl.id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Slanje", { exact: true })).toHaveCount(0);

  await expect(desktop.getByText("Čeka banku")).toHaveCount(2); // Kurs + Dobijeno u dinarima
  await expect(desktop.getByText("Poslato banci", { exact: true })).toBeVisible();
  await expect(desktop.getByText("Čekam kurs od banke")).toBeVisible();
  await expect(desktop.getByText("Devize prodate")).toHaveCount(0);

  await expect(
    desktop.getByText("Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs."),
  ).toBeVisible();
  // NE tvrdi da je prodaja izvršena, NE prikazuje kurs (zadatak) - "117" je nasumičan string koji se NE
  // sme pojaviti ovde (nijedan kurs nije upisan).
  await expect(desktop.getByText(/Prodao sam/)).toHaveCount(0);
});

test("devizni, fxMode 'proknjizi' (bez prodaje) - kartica 'Poslato banci', BEZ 'Prodaja deviza'/'Istorija', faktura plaćena", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 80_000,
  }) as { id: string; broj: string };

  const { mejlBanke } = await posaljiPriliv(page, "6d c) devizni proknjizi", "800,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("poslato_automatski");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Poslato banci", { exact: true })).toBeVisible();
  await expect(desktop.getByText("Prodaja deviza", { exact: true })).toHaveCount(0);
  await expect(desktop.getByText("Istorija", { exact: true })).toHaveCount(0);
  await expect(
    desktop.getByText("Priliv ostaje na deviznom računu, prodaju ne radim automatski - to je uvek tvoj izbor pri odobravanju."),
  ).toBeVisible();
  await expect(desktop.getByText(`Faktura ${broj} je označena kao plaćena.`)).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("stanje sa POZNATIM kursom - 'Kurs upisan' u Istoriji, stvaran kurs/iznos u 'Prodaja deviza'", async ({
  page,
}) => {
  ociscenaBaza();
  const sentAt = new Date();
  const mejl = e2eDb("create-bank-email", {
    subject: "6d d) poznat kurs",
    body: "Nebitno.",
    receivedAt: sentAt.toISOString(),
    amount: 240_000,
    currency: "EUR",
    clientName: "Acme",
    status: "poslato_automatski",
    sentAt: sentAt.toISOString(),
    staSamUradio: ["Pročitao sam mejl.", "Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs."],
    istorija: [
      { label: "Mejl banke je stigao", at: sentAt.toISOString() },
      { label: "Pripremio sam dokumenta", at: sentAt.toISOString() },
      { label: "Poslato automatski", at: sentAt.toISOString(), uzrok: "opste" },
    ],
    fxProdatoAmount: 240_000,
    fxKurs: 117.2,
    fxDobijenoRsd: 28_128_000,
  }) as { id: string };

  await page.goto(`/mejlovi-banke/${mejl.id}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Čeka banku")).toHaveCount(0);
  await expect(desktop.getByText("117,20")).toBeVisible();
  await expect(desktop.getByText("281.280,00 RSD")).toBeVisible();
  await expect(desktop.getByText("Čekam kurs od banke")).toHaveCount(0);
  await expect(desktop.getByText("Kurs upisan")).toBeVisible();
});

// Korak 8g: dinarski ne može više da stigne do poslato_automatski (vidi napomenu iznad) - devizni
// (proknjizi) ovde daje identičnu kompoziciju za uzrok "opste" (klijent/faktura/link su jedino bitno).
// "Dinarska Firma (E2E)" ostaje korišćena kao klijent (RAZLIČIT od "Acme" dole), samo je FAKTURA/PRILIV
// sad u EUR (klijentova podrazumevana valuta ne ograničava valutu konkretne fakture/priliva).
test("sva tri linka vode gde treba (faktura, podešavanja, #klijent-{id} sa isticanjem)", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: clientId } = e2eDb("find-client-by-name", { clientName: "Dinarska" }) as { id: string };
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Dinarska",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 90_000,
  }) as { id: string; broj: string };
  const { mejlBanke } = await posaljiPriliv(page, "6d e) linkovi opšti uzrok", "900,00", "EUR", "Dinarska Firma (E2E)");

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await desktop.getByRole("link", { name: `Otvori fakturu ${broj}` }).click();
  await expect(page).toHaveURL(`/fakture/${fakturaId}`);

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  await desktop.getByRole("link", { name: "Promeni za ovog klijenta" }).click();
  await expect(page).toHaveURL(`/mejlovi-banke/podesavanja#klijent-${clientId}`);
  await expect(page.getByTestId("podesavanja-slanja-desktop").getByTestId(`izuzetak-${clientId}`)).toBeInViewport();

  // "Promeni podešavanje" - drugačiji mejl (izuzetak klijenta), da dugme uopšte postoji.
  const { id: clientId2 } = e2eDb("find-client-by-name", { clientName: "Acme" }) as { id: string };
  e2eDb("set-client-autosend", { clientId: clientId2, autoSendMode: "auto" });
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  const { id: fakturaId2 } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 50_000,
  }) as { id: string };
  const { mejlBanke: mejlBanke2 } = await posaljiPriliv(page, "6d e) link podešavanja izuzetak", "500,00", "EUR", "Acme Inc. (E2E)");
  await page.goto(`/mejlovi-banke/${mejlBanke2.bankEmailId}`);
  await desktop.getByRole("link", { name: "Promeni podešavanje" }).click();
  await expect(page).toHaveURL("/mejlovi-banke/podesavanja");

  e2eDb("delete-invoice", { id: fakturaId });
  e2eDb("delete-invoice", { id: fakturaId2 });
  e2eDb("set-client-autosend", { clientId: clientId2, autoSendMode: "nasledi" });
});

// Korak 8g: isto obrazloženje kao test iznad - devizni (EUR) umesto dinarskog priliva, isti klijent.
test("promena podešavanja klijenta POSLE slanja NE menja prikaz uzroka starog slanja", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: clientId } = e2eDb("find-client-by-name", { clientName: "Dinarska" }) as { id: string };
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Dinarska",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 70_000,
  }) as { id: string; broj: string };
  const { mejlBanke } = await posaljiPriliv(page, "6d f) uzrok se ne menja retroaktivno", "700,00", "EUR", "Dinarska Firma (E2E)");

  // Podešavanje klijenta se menja NA "auto" (bio bi "izuzetak" da je mejl poslat SADA) - stari mejl i dalje
  // mora da prikazuje "opšte" (zabeleženo u trenutku slanja).
  e2eDb("set-client-autosend", { clientId, autoSendMode: "auto" });

  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByRole("link", { name: `Otvori fakturu ${broj}` })).toBeVisible();
  await expect(desktop.getByRole("link", { name: "Promeni podešavanje" })).toHaveCount(0);
  await expect(desktop.getByText("Slanje", { exact: true })).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
  e2eDb("set-client-autosend", { clientId, autoSendMode: "nasledi" });
});

test("telefon i tamna tema - detalj se prikazuje ispravno (izuzetak, devizni, bez prodaje - Korak 9i-2)", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  const { id: clientId } = e2eDb("find-client-by-name", { clientName: "Acme" }) as { id: string };
  e2eDb("set-client-autosend", { clientId, autoSendMode: "auto" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 100_000,
  }) as { id: string };
  const { mejlBanke } = await posaljiPriliv(page, "6d g) telefon tamna tema", "1.000,00", "EUR", "Acme Inc. (E2E)");
  expect(mejlBanke.status).toBe("poslato_automatski");

  await page.setViewportSize({ width: 365, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`/mejlovi-banke/${mejlBanke.bankEmailId}`);
  const telefon = page.getByTestId("mejl-detalj-telefon");
  await expect(telefon.getByRole("link", { name: "Promeni podešavanje" })).toBeVisible();
  await expect(telefon.getByText("Poslato automatski")).toBeVisible();
  // Korak 9i-2: automatsko slanje nikad ne prodaje, zato nema "Čeka banku"/"Čekam kurs od banke" (to
  // stanje pokriva prethodni test preko fixture-a) - ovde samo proveravamo da se telefon/tamna tema
  // prikazuju bez greške za ovu (realnu, bez prodaje) kompoziciju.
  await expect(telefon.getByText("Priliv ostaje na deviznom računu, prodaju ne radim automatski - to je uvek tvoj izbor pri odobravanju.")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
  e2eDb("set-client-autosend", { clientId, autoSendMode: "nasledi" });
});
