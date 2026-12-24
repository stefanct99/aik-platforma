// Kalendar (Korak 10f-3) - "Označi kao plaćeno" postaje PRAVA radnja na svih 5 lokacija za državu
// (kartica dana desktop, drawer desktop, Lista desktop, donji list telefon, dugme ispod kartice dana
// telefon) i na obe lokacije za fakturu (drawer desktop, donji list telefon). Isti obrazac kao
// e2e/kalendar-detalji.spec.ts: "danas" je STVARNO danas, datumi se računaju iz pravih čistih funkcija
// (rokPoreza/rokFakture/sledeciMeseciZaPlacanje), ne nagađaju se.
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { rokPoreza, sledeciMeseciZaPlacanje, nazivMesecaUsluge } from "../src/lib/porez-rokovi";
import { rokFakture } from "../src/lib/invoice-status";
import { danKljuc } from "../src/lib/kalendar";
import { formatDatumSrpski } from "../src/lib/datum";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

function kljucMeseca(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function isoDanasPlus(dani: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + dani);
  return d.toISOString();
}

function ociscenaBaza() {
  e2eDb("kalendar-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

async function otvoriZvoncePanel(page: Page) {
  await page.getByRole("button", { name: "Obaveštenja" }).click();
  const dialog = page.getByRole("dialog", { name: "Obaveštenja" });
  await expect(dialog).toBeVisible();
  return dialog;
}

// Dijalog "Označi kao plaćeno" (ispravka 10f-3b) - MEĐUKORAK pre same akcije na svih 5 lokacija. Dugme
// koje otvara dijalog i dugme UNUTAR dijaloga imaju ISTI tekst ("Označi kao plaćeno", po frejmu) - zato
// se dijalog traži preko role=dialog (jedinstven naziv), nikad preko "button" samog po sebi dok je otvoren.
async function potvrdiPlacanjeUDijalogu(page: Page) {
  const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
  await expect(dijalog).toBeVisible();
  await dijalog.getByRole("button", { name: "Označi kao plaćeno" }).click();
  await expect(dijalog).toHaveCount(0);
}

test.describe("drzava - 'Označi kao plaćeno' plaća CEO mesec (10f-3)", () => {
  test.beforeEach(() => {
    ociscenaBaza();
    e2eDb("create-tax-decision", { godina: GODINA });
  });
  test.afterEach(() => ociscenaBaza());

  test("kartica dana (desktop) - plaća, red i dugme nestaju, kartica prelazi na '0 događaja'", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    // .first() - zadržano kao bezbedna navika za getByText (ćelija mreže OD DRUGE RUNDE "uskladi sa
    // okvirima" više nema tekst, samo tačkice - ranije je isti tekst bio i tamo i u kartici dana).
    await expect(desktop.getByText("Porez i doprinosi", { exact: true }).first()).toBeVisible();

    await desktop.getByRole("button", { name: "Označi kao plaćeno" }).click();
    await potvrdiPlacanjeUDijalogu(page);

    await expect(desktop.getByText("Porez i doprinosi", { exact: true })).toHaveCount(0);
    await expect(desktop.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);
    await expect(desktop.getByText("0 događaja")).toBeVisible();
    // URL ostaje na istom danu/pogledu (zadatak - "C"), ništa se ne otvara.
    await expect(page).toHaveURL(new RegExp(`dan=${dan}`));
    await expect(page).toHaveURL(/pogled=mesec/);
    await expect(page).not.toHaveURL(/detalj=/);
  });

  test("drawer (desktop) - plaća i zatvara drawer", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`);
    const drawer = page.getByRole("dialog", { name: "Porez i doprinosi" }).first();
    await expect(drawer.getByText("Čeka plaćanje")).toBeVisible();

    await drawer.getByRole("button", { name: "Označi kao plaćeno" }).click();
    await potvrdiPlacanjeUDijalogu(page);

    // Mesec je sad u celosti plaćen - drawer se zatvara I "drzava" red/"Detalji" link nestaju iz kartice
    // dana (sastaviDogadjajeMeseca ga ne pravi za plaćen mesec), zato se fokus ovde NE vraća na "Detalji"
    // (ne postoji više) - za fokus-vraćanje PRI ZATVARANJU BEZ sporedne radnje videti kalendar-detalji.spec.ts.
    await expect(page).not.toHaveURL(/detalj=/);
    await expect(page).toHaveURL(new RegExp(`dan=${dan}`));
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("Porez i doprinosi", { exact: true })).toHaveCount(0);
    await expect(desktop.getByRole("link", { name: "Detalji" })).toHaveCount(0);
  });

  test("Lista (desktop) - plaća, taj red nestaje (ostaje na Listi)", async ({ page }) => {
    await page.goto("/kalendar?pogled=lista");
    const desktop = page.getByTestId("kalendar-desktop");
    const dugmad = desktop.getByRole("button", { name: "Označi kao plaćeno" });
    const brojPre = await dugmad.count();
    expect(brojPre).toBeGreaterThan(0);

    await dugmad.first().click();
    await potvrdiPlacanjeUDijalogu(page);
    await expect(dugmad).toHaveCount(brojPre - 1);
    await expect(page).toHaveURL(/pogled=lista/);
  });

  test("donji list (telefon) - plaća i zatvara list", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.setViewportSize({ width: 365, height: 900 });
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`);
    const sheet = page.getByRole("dialog", { name: "Porez i doprinosi" }).last();
    await expect(sheet).toBeVisible();

    await sheet.getByRole("button", { name: "Označi kao plaćeno" }).click();
    await potvrdiPlacanjeUDijalogu(page);

    await expect(page).not.toHaveURL(/detalj=/);
    const telefon = page.getByTestId("kalendar-telefon");
    await expect(telefon.getByText("Porez i doprinosi", { exact: true })).toHaveCount(0);
  });

  test("dugme ispod kartice dana (telefon) - plaća, dugme i red nestaju", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.setViewportSize({ width: 365, height: 900 });
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const telefon = page.getByTestId("kalendar-telefon");
    const dugme = telefon.getByRole("button", { name: "Označi kao plaćeno" });
    await expect(dugme).toBeVisible();

    await dugme.click();
    await potvrdiPlacanjeUDijalogu(page);

    await expect(telefon.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);
    await expect(telefon.getByText("Porez i doprinosi", { exact: true })).toHaveCount(0);
  });

  test("dugme UNUTAR dijaloga je onemogućeno dok akcija traje (zaštita od duplog klika)", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    // Veštački uspori server akciju (POST na istu rutu, Next.js Server Action) da se stigne uhvatiti
    // "Označavam..."/disabled stanje - bez ovoga je zahtev u testnom okruženju obično previše brz.
    await page.route(`**/kalendar*`, async (route) => {
      if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 500));
      await route.continue();
    });

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    const dugme = desktop.getByRole("button", { name: "Označi kao plaćeno" });
    await dugme.click();

    const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole("button", { name: "Označi kao plaćeno" }).click();

    await expect(dijalog.getByRole("button", { name: "Označavam..." })).toBeDisabled();

    // Nakon što akcija završi - uspešno plaćeno, bez greške, bez duplikata (jedan klik, ne dva).
    await expect(desktop.getByText("Porez i doprinosi", { exact: true })).toHaveCount(0, { timeout: 5000 });
  });

  test("otvaranje dijaloga: sadržaj (tekst, datum podrazumevano danas, iznos meseca), Odustani/Esc/scrim zatvaraju BEZ snimanja", async ({
    page,
  }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    const dugme = desktop.getByRole("button", { name: "Označi kao plaćeno" });

    // Sadržaj: tekst sa nazivom meseca USLUGE (ne mesecom roka) i ukupnim iznosom, datum podrazumevano danas.
    await dugme.click();
    let dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
    await expect(dijalog).toBeVisible();
    await expect(dijalog.getByText(new RegExp(`Porez i doprinosi za ${nazivMesecaUsluge(mesec)}, [\\d.,]+ din`))).toBeVisible();
    const danasFormatiran = formatDatumSrpski(new Date());
    await expect(dijalog.getByLabel("Datum plaćanja")).toHaveValue(danasFormatiran);

    // Ispravka (runda 2): "Plaćeni iznos" je samo za čitanje - ne može da se fokusira/menja.
    const poljeIznos = dijalog.getByLabel("Plaćeni iznos");
    await expect(poljeIznos).toHaveValue(/^[\d.,]+ din$/);
    await expect(poljeIznos).toHaveAttribute("readonly", "");
    await expect(poljeIznos).toHaveAttribute("aria-readonly", "true");
    await expect(poljeIznos).toBeDisabled();
    await expect(poljeIznos.fill("123", { timeout: 1000 })).rejects.toThrow();
    await expect(poljeIznos).toHaveValue(/^[\d.,]+ din$/);

    // Odustani
    await dijalog.getByRole("button", { name: "Odustani" }).click();
    await expect(dijalog).toHaveCount(0);
    await expect(dugme).toBeVisible();

    // Escape
    await dugme.click();
    dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
    await expect(dijalog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dijalog).toHaveCount(0);
    await expect(dugme).toBeVisible();

    // Klik na zatamnjenje (scrim) - van kartice dijaloga.
    await dugme.click();
    dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
    await expect(dijalog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dijalog).toHaveCount(0);
    await expect(dugme).toBeVisible();

    // Ništa od ovoga nije platilo mesec - dugme/red i dalje postoje, baza prazna.
    await expect(desktop.getByText("Porez i doprinosi", { exact: true }).first()).toBeVisible();
    const uplate = e2eDb("get-tax-payments", { godina: rok.getFullYear(), mesec: rok.getMonth() + 1 });
    expect(uplate).toHaveLength(0);
  });

  test("ispravan datum iz dijaloga se upisuje kao paidDate (ne 'sada')", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);
    const godinaRoka = rok.getFullYear();
    const unetiDatum = new Date(Date.UTC(godinaRoka, 0, 10)); // 10. januar te godine - sigurno u prošlosti

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("button", { name: "Označi kao plaćeno" }).click();
    const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
    await dijalog.getByLabel("Datum plaćanja").fill(formatDatumSrpski(unetiDatum));
    await dijalog.getByRole("button", { name: "Označi kao plaćeno" }).click();
    await expect(dijalog).toHaveCount(0);

    const uplate = e2eDb("get-tax-payments", { godina: godinaRoka, mesec: rok.getMonth() + 1 });
    expect(uplate).toHaveLength(4);
    for (const u of uplate) {
      expect(u.status).toBe("placeno");
      expect(new Date(u.paidDate).getTime()).toBe(unetiDatum.getTime());
    }
  });

  test("validacija: neispravan format datuma i datum u budućnosti - greška u polju, ništa se ne snima", async ({
    page,
  }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("button", { name: "Označi kao plaćeno" }).click();
    const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });

    // Neispravan format.
    await dijalog.getByLabel("Datum plaćanja").fill("31.02.2026.");
    await dijalog.getByRole("button", { name: "Označi kao plaćeno" }).click();
    await expect(dijalog.getByText("Unesi ispravan datum u formatu dd.mm.gggg.")).toBeVisible();
    await expect(dijalog).toBeVisible(); // dijalog ostaje otvoren

    // Datum u budućnosti.
    const sutra = new Date();
    sutra.setDate(sutra.getDate() + 1);
    await dijalog.getByLabel("Datum plaćanja").fill(formatDatumSrpski(sutra));
    await dijalog.getByRole("button", { name: "Označi kao plaćeno" }).click();
    await expect(dijalog.getByText("Datum plaćanja ne može biti u budućnosti.")).toBeVisible();
    await expect(dijalog).toBeVisible();

    // Ništa od ovoga nije platilo mesec.
    await expect(desktop.getByText("Porez i doprinosi", { exact: true }).first()).toBeVisible();
    const uplate = e2eDb("get-tax-payments", { godina: rok.getFullYear(), mesec: rok.getMonth() + 1 });
    expect(uplate).toHaveLength(0);
  });
});

test.describe("drzava - trajni nalog NEMA dugme na nijednoj od 5 lokacija (isto kao 10f-2)", () => {
  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
    e2eDb("postavi-nacin-placanja", { godina: GODINA, nacin: "trajni_nalog" });
  });
  test.afterAll(() => ociscenaBaza());

  test("kartica dana + drawer (desktop), donji list + dugme ispod kartice (telefon) - bez dugmeta, 'Detalji' i dalje radi", async ({
    page,
  }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);
    await expect(desktop.getByRole("link", { name: "Detalji" })).toBeVisible();

    await desktop.getByRole("link", { name: "Detalji" }).click();
    const drawer = page.getByRole("dialog", { name: "Porez i doprinosi" }).first();
    await expect(drawer.getByText(/trajnim nalogom/)).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);

    await page.setViewportSize({ width: 365, height: 900 });
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const telefon = page.getByTestId("kalendar-telefon");
    await expect(telefon.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`);
    const sheet = page.getByRole("dialog", { name: "Porez i doprinosi" }).last();
    await expect(sheet.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);
  });

  test("Lista (desktop) - bez dugmeta", async ({ page }) => {
    await page.goto("/kalendar?pogled=lista");
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);
    await expect(desktop.getByRole("link", { name: "Detalji" }).first()).toBeVisible();
  });
});

// Mesec koji je VEĆ u celosti plaćen pre otvaranja drawer-a - dostupno samo preko direktnog URL-a (dugme
// se tada ni ne prikazuje kroz normalnu navigaciju, videti izveštaj) - isti princip kao
// /porez/placanje/[mesec] ("ekran mora da radi i tada").
test.describe("drzava - drawer direktno otvoren za VEĆ plaćen mesec - značka 'Plaćeno', bez dugmeta", () => {
  test.afterAll(() => ociscenaBaza());

  test("drawer (desktop)", async ({ page }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);
    e2eDb("mark-tax-month-paid", { godina: rok.getFullYear(), mesec: rok.getMonth() + 1 });

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`);
    const drawer = page.getByRole("dialog", { name: "Porez i doprinosi" }).first();
    await expect(drawer.getByText("Plaćeno", { exact: true })).toBeVisible();
    await expect(drawer.getByText("Čeka plaćanje")).toHaveCount(0);
    await expect(drawer.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);
  });
});

test.describe("faktura - 'Označi kao plaćeno' (10f-3)", () => {
  test.afterEach(() => ociscenaBaza());

  test("drawer (desktop, kasna faktura) - otvara POSTOJEĆI dijalog, uspešno plaća, drawer se zatvara", async ({
    page,
  }) => {
    const mesecTekuci = kljucMeseca(new Date());
    e2eDb("create-tax-decision", { godina: GODINA }); // da bočna kolona ne prikaže KarticaPrazno, isto kao 10f-2
    e2eDb("create-invoice-poslata", {
      klijent: "Dinarska",
      valuta: "RSD",
      issueDateIso: isoDanasPlus(-40),
      dueDays: 5,
      cenaPara: 4_412_800,
    });

    await page.goto(`/kalendar?mesec=${mesecTekuci}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    // Uskladi sa okvirima (Kal1/Kal2) - ceo red je sad <Link> (ranije odvojeno dugme "Otvori").
    await desktop.locator('[id^="desktop-otvori-faktura-"]').click();
    const drawer = page.getByRole("dialog", { name: "Kasna faktura" }).first();
    await drawer.getByRole("button", { name: "Označi kao plaćeno" }).click();

    const dijalog = page.getByRole("dialog", { name: /Označi fakturu .* kao plaćenu\?/ });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole("button", { name: "Označi kao plaćenu" }).click();

    await expect(dijalog).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Kasna faktura" })).toHaveCount(0);
    // Naslov kartice je sad statičan ("Kasne fakture", uskladi sa okvirima) - nestaje kad nema kasnih.
    await expect(desktop.getByText("Kasne fakture")).toHaveCount(0);
  });

  test("donji list (telefon, faktura koja dospeva) - otvara POSTOJEĆI dijalog, uspešno plaća, list se zatvara", async ({
    page,
  }) => {
    const issueDospeva = isoDanasPlus(0);
    const dueDays = 10;
    e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "RSD",
      issueDateIso: issueDospeva,
      dueDays,
      cenaPara: 1_000_00,
    });
    const rok = rokFakture(new Date(issueDospeva), dueDays);
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.setViewportSize({ width: 365, height: 900 });
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const telefon = page.getByTestId("kalendar-telefon");
    await telefon.getByText(/dospeva$/).first().click();
    const sheet = page.getByRole("dialog", { name: "Faktura" }).last();
    await sheet.getByRole("button", { name: "Označi kao plaćeno" }).click();

    const dijalog = page.getByRole("dialog", { name: /Označi fakturu .* kao plaćenu\?/ });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole("button", { name: "Označi kao plaćenu" }).click();

    await expect(dijalog).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Faktura" })).toHaveCount(0);
  });
});

// Zvonce (Korak 10e-13) - "Plati" nestaje nakon plaćanja NAKON što je obaveštenje napravljeno (jedinično
// pokriveno detaljno u src/lib/obavestenja-db.test.ts) - ovde samo uživo kroz STVARNU akciju dugmeta na
// kartici dana, isti obrazac kao e2e/zvonce.spec.ts (sledeciMeseciZaPlacanje, ne nagađa mesec).
test("zvonce: 'Plati' nestaje nakon plaćanja celog meseca iz kartice dana, obaveštenje ostaje u istoriji", async ({
  page,
}) => {
  e2eDb("create-tax-decision", { godina: GODINA });
  const mesec = sledeciMeseciZaPlacanje(new Date(), () => false, 1)[0];
  const godina = Number(mesec.slice(0, 4));
  const mesecBroj = Number(mesec.slice(5, 7));
  const rok = rokPoreza(mesec);
  e2eDb("create-notification-rok-poreza", { godina, mesec: mesecBroj });

  await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec`);
  let panel = await otvoriZvoncePanel(page);
  await expect(panel.getByText(`Akontacija za ${nazivMesecaUsluge(mesec)}`, { exact: false })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Plati" })).toBeVisible();
  await page.keyboard.press("Escape");

  const dan = danKljuc(rok);
  await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
  await page.getByTestId("kalendar-desktop").getByRole("button", { name: "Označi kao plaćeno" }).click();
  await potvrdiPlacanjeUDijalogu(page);
  await expect(page.getByTestId("kalendar-desktop").getByText("Nema događaja ovog dana.")).toBeVisible();

  // Zvonce NAMERNO ne prati server re-render u istoj sesiji (Zvonce.tsx: stanje liste je lokalni snimak
  // uzet pri učitavanju, osvežava se samo preko sopstvene akcije "označi kao pročitano" - isti princip kao
  // Korak 10e-12, "Server Action auto-refresh erasing error state") - zato ponovno učitavanje stranice
  // (kao kad korisnik otvori aplikaciju iznova), ne router.refresh() unutar iste sesije.
  await page.reload();
  panel = await otvoriZvoncePanel(page);
  await expect(panel.getByText(`Akontacija za ${nazivMesecaUsluge(mesec)}`, { exact: false })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Plati" })).toHaveCount(0);

  ociscenaBaza();
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 1010 },
    { naziv: "telefon", width: 365, height: 1010 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: dan izabran posle plaćanja, drawer plaćenog meseca - bez horizontalnog skrola`, async ({
      page,
    }) => {
      e2eDb("create-tax-decision-sa-kontaktom", { godina: GODINA });
      const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
      const mesec = kljucMeseca(rok);
      const dan = danKljuc(rok);
      e2eDb("mark-tax-month-paid", { godina: rok.getFullYear(), mesec: rok.getMonth() + 1 });

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });

      for (const url of [
        `/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`,
        `/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`,
      ]) {
        await page.goto(url);
        await expect(page.getByRole("heading", { name: "Kalendar" })).toBeVisible();
        const { skrol, klijent } = await page.evaluate(() => ({
          skrol: document.documentElement.scrollWidth,
          klijent: document.documentElement.clientWidth,
        }));
        expect(skrol).toBeLessThanOrEqual(klijent + 1);
      }

      ociscenaBaza();
    });
  }
}

// Dijalog "Označi kao plaćeno" (ispravka 10f-3b) - OTVOREN, desktop (Modal) i telefon (donji list),
// svetla i tamna tema - bez horizontalnog skrola (zadatak).
for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 1010 },
    { naziv: "telefon", width: 365, height: 1010 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: dijalog 'Označi kao plaćeno' otvoren - bez horizontalnog skrola`, async ({
      page,
    }) => {
      e2eDb("create-tax-decision", { godina: GODINA });
      const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
      const mesec = kljucMeseca(rok);
      const dan = danKljuc(rok);

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);

      const kontejner = page.getByTestId(sirina.naziv === "desktop" ? "kalendar-desktop" : "kalendar-telefon");
      await kontejner.getByRole("button", { name: "Označi kao plaćeno" }).click();
      const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
      await expect(dijalog).toBeVisible();
      await expect(dijalog.getByRole("button", { name: "Odustani" })).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);

      ociscenaBaza();
    });
  }
}

// Ispravka 10f-3b (runda 4): kontejner dijaloga (Modal.tsx ".kartica" desktop, DonjiList ".list" telefon)
// se fokusira PROGRAMSKI pri otvaranju (zamka/povratak fokusa) - obrisni prsten browsera na kontejneru
// je zato nepotreban šum i ne sme da se vidi. Dugme UNUTAR dijaloga mora i dalje da pokaže prsten kad se
// do njega dođe tasterom (Tab) - prsten se ne gasi globalno, samo na kontejneru.
for (const sirina of [
  { naziv: "desktop", width: 1440, height: 1010 },
  { naziv: "telefon", width: 365, height: 1010 },
] as const) {
  test(`${sirina.naziv}: kontejner dijaloga 'Označi kao plaćeno' bez obrisnog prstena, dugme sa Tab fokusom ga ima`, async ({
    page,
  }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.setViewportSize({ width: sirina.width, height: sirina.height });
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);

    const kontejner = page.getByTestId(sirina.naziv === "desktop" ? "kalendar-desktop" : "kalendar-telefon");
    await kontejner.getByRole("button", { name: "Označi kao plaćeno" }).click();
    const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
    await expect(dijalog).toBeVisible();

    // Kontejner je upravo fokusiran (focus() u useEffect-u) - prsten mora biti "none".
    const obrisKontejnera = await dijalog.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(obrisKontejnera).toBe("none");

    // Tab sa kontejnera: prvo polje ("Datum plaćanja"), zatim (polje "Plaćeni iznos" je disabled, Tab ga
    // preskače) dugme "Označi kao plaćeno" - mora da ZADRŽI svoj prsten za tastaturu.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const aktivni = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      tekst: document.activeElement?.textContent,
      outlineStyle: getComputedStyle(document.activeElement as Element).outlineStyle,
      outlineWidth: getComputedStyle(document.activeElement as Element).outlineWidth,
    }));
    expect(aktivni.tag).toBe("BUTTON");
    expect(aktivni.tekst).toContain("Označi kao plaćeno");
    expect(aktivni.outlineStyle !== "none" || aktivni.outlineWidth !== "0px").toBe(true);

    ociscenaBaza();
  });
}
