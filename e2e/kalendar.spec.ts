// Kalendar (Korak 10f-1, spec 7.11, Kl1/Kl3/Kl9) - Mesec i Lista, bez klika na dan/detalja (zadatak:
// taj deo dolazi u 10f-2). Datumi faktura/ponavljajućih se računaju u odnosu na STVARNO "danas" (rok
// fakture/mesec ponavljajuće zavise od servera koji uvek čita pravo "sada", nema parametra za lažno
// "danas" kao kod zvonca/Koraka 10e-13) - isti princip kao e2e/porez-placanje.spec.ts
// (sledeciMesec()): uvozi se STVARNA čista funkcija (rokFakture) da se izračuna OČEKIVAN mesec, bez
// nagađanja/dupliranja logike.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { rokFakture } from "../src/lib/invoice-status";
import { naslovDana } from "../src/lib/kalendar";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

function kljucMeseca(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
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

test.describe("mesec sa događajima", () => {
  const issueDospeva = isoDanasPlus(0);
  const dueDaysDospeva = 10;
  const dospevaKljuc = kljucMeseca(rokFakture(new Date(issueDospeva), dueDaysDospeva));

  const issueKasni = isoDanasPlus(-40);
  const dueDaysKasni = 5;

  const issueRecurring = isoDanasPlus(5);
  const recurringKljuc = kljucMeseca(new Date(issueRecurring));

  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
    e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: issueDospeva,
      dueDays: dueDaysDospeva,
      cenaPara: 90_000,
    });
    e2eDb("create-invoice-poslata", {
      klijent: "Dinarska",
      valuta: "RSD",
      issueDateIso: issueKasni,
      dueDays: dueDaysKasni,
      cenaPara: 4_412_800,
    });
    e2eDb("create-recurring-aktivna", { klijent: "Acme", nextDateIso: issueRecurring, cenaPara: 90_000 });
  });
  test.afterAll(() => ociscenaBaza());

  test("faktura 'dospeva' se prikazuje u svom mesecu, kasna faktura u bočnoj kartici nezavisno od meseca", async ({
    page,
  }) => {
    await page.goto(`/kalendar?mesec=${dospevaKljuc}&pogled=mesec`);
    // Ćelije mreže od druge runde ("uskladi sa okvirima") više nemaju NIKAKAV tekst (samo tačkice,
    // Kal1/Kal2) - "faktura se prikazuje u svom mesecu" se sad proverava preko kartice "Sledeći rokovi"
    // (koja je i dalje tekstualna i ostaje skopirana na dogadjajiMeseca), umesto preko celijaTekst-a.
    await expect(page.getByText("Acme Inc. (E2E)").first()).toBeVisible();
    // Desktop i Telefon su OBA u DOM-u istovremeno (CSS bira koji se vidi - videti KalendarEkran.tsx),
    // pa deljeni tekst (naslov kartice "Kasne fakture") postoji dvaput - .first() bira vidljivu instancu
    // na podrazumevanom Playwright viewportu (1280px, tačno na granici desktop CSS-a). Naslov je sad
    // statičan ("Kasne fakture", uskladi sa okvirima Kal1/Kal2 - ranije "1 faktura kasni").
    await expect(page.getByText("Kasne fakture").first()).toBeVisible();
    await expect(page.getByText("Dinarska Firma (E2E)").first()).toBeVisible();
  });

  test("ponavljajuća faktura se prikazuje u mesecu sledećeg slanja, sa nazivom klijenta", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${recurringKljuc}&pogled=mesec`);
    // Ćelije mreže od druge runde više nemaju celijaTekst ("Acme Inc. (E2E) se šalje") - proverava se
    // preko kartice "Sledeći rokovi" (i dalje tekstualna, skopirana na dogadjajiMeseca), isto kao
    // iznad za "dospeva" fakturu.
    await expect(page.getByText("Acme Inc. (E2E)").first()).toBeVisible();
  });

  test("Lista: 'Kasni' grupa prva (nezavisno od meseca), čipovi Svi/Država/Fakture/Kasne", async ({ page }) => {
    await page.goto("/kalendar?pogled=lista");
    await expect(page.getByText("Kasni", { exact: true }).first()).toBeVisible();
    // Naslov grupe dana je PUN naziv dana (uskladi sa okvirima, Lista/Godina runda 2, Li1/PhLi1 -
    // "Ponedeljak, 29. decembar", ne kratko "29.12." kao ranije) - naslovDana je POSTOJEĆA, čista funkcija
    // (kalendar.test.ts je već pokriva jediničnim testovima), ovde se samo poziva da izračuna OČEKIVAN
    // tekst za stvarni "danas" na serveru, bez dupliranja njene logike (isti princip kao rokFakture iznad).
    const danas = new Date();
    danas.setHours(0, 0, 0, 0);
    const danRecurring = new Date(issueRecurring);
    await expect(page.getByText(naslovDana(danRecurring, danas), { exact: true }).first()).toBeVisible();

    // Čipovi (Svi/Država/Fakture/Kasne) postoje na OBA uređaja (uskladi sa okvirima, Lista/Godina runda,
    // PhLi1/PhLi2 - ranije SAMO na desktopu, telefon je uvek prikazivao sve bez filtriranja). Filter-efekat
    // se ovde proverava u okviru kalendar-desktop kontejnera (telefonska verzija ispod).
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("link", { name: "Kasne" }).click();
    await expect(page).toHaveURL(/filter=kasne/);
    await expect(desktop.getByText("Dinarska Firma (E2E)")).toBeVisible();
    await expect(desktop.getByText("Acme Inc. (E2E)")).toHaveCount(0);

    await desktop.getByRole("link", { name: "Fakture" }).click();
    await expect(page).toHaveURL(/filter=fakture/);
    await expect(desktop.getByText("Dinarska Firma (E2E)")).toBeVisible(); // kasna faktura JESTE i "Fakture"
    await expect(desktop.getByText("Acme Inc. (E2E)").first()).toBeVisible();
  });

  test("Lista na telefonu: čipovi filtriraju isto kao desktop (uskladi sa okvirima, PhLi1/PhLi2)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 365, height: 1200 });
    await page.goto("/kalendar?pogled=lista");
    const telefon = page.getByTestId("kalendar-telefon");
    await expect(telefon.getByText("Kasni", { exact: true }).first()).toBeVisible();

    await telefon.getByRole("link", { name: "Kasne" }).click();
    await expect(page).toHaveURL(/filter=kasne/);
    await expect(telefon.getByText("Dinarska Firma (E2E)")).toBeVisible();
    await expect(telefon.getByText("Acme Inc. (E2E)")).toHaveCount(0);

    await telefon.getByRole("link", { name: "Svi" }).click();
    await expect(page).toHaveURL(/filter=svi/);
    await expect(telefon.getByText("Acme Inc. (E2E)").first()).toBeVisible();
  });

  // "Podsetnici" je od Koraka 10f-4 PRAVA akcija (otvara panel - videti e2e/kalendar-podsetnici.spec.ts) -
  // uskladi sa okvirima (Kal1/Kal2) je dugme premestilo iz zaglavlja u karticu Podsetnici ("Dodaj").
  // "Dodaj događaj" je od Koraka 10f-6 TAKOĐE prava akcija (otvara PanelDogadjaj, videti
  // e2e/kalendar-dogadjaji.spec.ts) - druga runda ("uskladi sa okvirima") ga je TAKOĐE premestila iz
  // zaglavlja, u ISTU karticu Podsetnici (zadatak ga ne pominje za telefon ni traži uklanjanje sa
  // desktopa - videti izveštaj), isti id ("desktop-otvori-novi-dogadjaj").
  test("'Dodaj' i 'Dodaj događaj' (oba u kartici Podsetnici) su pravi linkovi (otvaraju panel)", async ({
    page,
  }) => {
    await page.goto(`/kalendar?mesec=${dospevaKljuc}&pogled=mesec`);
    const podsetnici = page.getByTestId("kalendar-desktop").getByRole("link", { name: "Dodaj", exact: true });
    const dodajDogadjaj = page.locator("#desktop-otvori-novi-dogadjaj");
    await expect(podsetnici).toBeVisible();
    await expect(podsetnici).toBeEnabled();
    await expect(dodajDogadjaj).toBeVisible();
    await expect(dodajDogadjaj).toBeEnabled();
  });

  test("legenda je prikazana ispod mreže, nije interaktivna (nema čipova iznad mreže)", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${dospevaKljuc}&pogled=mesec`);
    await expect(page.getByText("Država", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Ponavljajuća", { exact: true }).first()).toBeVisible();
    // "exact: true" (ispravka 10f-2) - BEZ toga, Playwright-ovo podrazumevano podstring/bez-velikih-slova
    // poređenje imena bi pogodio bilo koji drugi link čiji vidljiv tekst sadrži "dospeva" (npr. u kartici
    // izabranog dana) - ćelije mreže od druge runde ("uskladi sa okvirima") više nemaju NIKAKAV tekst
    // (samo tačkice, Kal1/Kal2), pa test proverava da čip filtera (koji bi imao TAČNO ovu labelu) ne
    // postoji u pogledu Mesec.
    await expect(page.getByRole("link", { name: "Dospeva", exact: true })).toHaveCount(0);
  });

  // Od Koraka 10f-5 je "Godina" prava akcija (videti e2e/kalendar-godina.spec.ts) - ranije je ovaj test
  // provaravao da je onemogućena (bez <Link>); sad proverava da ostaje PRISUTNA kao link i nakon prelaska na Lista.
  test("prebacivanje Mesec/Lista (Godina ostaje dostupna kao link)", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${dospevaKljuc}&pogled=mesec`);
    await page.getByRole("link", { name: "Lista", exact: true }).first().click();
    await expect(page).toHaveURL(/pogled=lista/);
    await expect(page.getByTestId("kalendar-desktop").getByRole("link", { name: "Godina" })).toBeVisible();
  });

  test("navigacija meseca i 'Danas'", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${dospevaKljuc}&pogled=mesec`);
    await page.getByRole("link", { name: "Danas" }).click();
    const danasKljuc = kljucMeseca(new Date());
    await expect(page).toHaveURL(new RegExp(`mesec=${danasKljuc}`));
  });
});

test("prazan mesec (Kl9) - daleko u prošlosti, sigurno bez podataka - mreža ostaje, samo kartica u bočnoj traci", async ({
  page,
}) => {
  ociscenaBaza();
  await page.goto("/kalendar?mesec=2019-01&pogled=mesec");
  // Ispravka 10f-1: mreža OSTAJE vidljiva i prazna (bez tačaka), samo bočna kartica postaje "Nema rokova"
  // (KarticaPrazno.tsx - naslov i tekst su odvojeni elementi, .first() zbog Desktop+Telefon dupliranja).
  await expect(page.getByTestId("kalendar-desktop").getByText("Pon", { exact: true })).toBeVisible();
  await expect(page.getByText("Nema rokova u ovom mesecu", { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText("Rokovi se pojave čim izdaš fakturu ili povežeš uplatu. Možeš i sam da dodaš događaj.").first(),
  ).toBeVisible();
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 900 },
    // 365 - ista širina koju je korisnik zadao za telefon-screenshotove u ispravci (ne 390), radi doslednosti
    // sa stvarnim ciljnim uređajem iz frejmova.
    { naziv: "telefon", width: 365, height: 900 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: Mesec i Lista bez horizontalnog skrola`, async ({ page }) => {
      ociscenaBaza();
      const issueDospeva = isoDanasPlus(0);
      const dospevaKljuc = kljucMeseca(rokFakture(new Date(issueDospeva), 10));
      e2eDb("create-tax-decision", { godina: GODINA });
      e2eDb("create-invoice-poslata", {
        klijent: "Acme",
        valuta: "EUR",
        issueDateIso: issueDospeva,
        dueDays: 10,
        cenaPara: 90_000,
      });
      e2eDb("create-invoice-poslata", {
        klijent: "Dinarska",
        valuta: "RSD",
        issueDateIso: isoDanasPlus(-40),
        dueDays: 5,
        cenaPara: 4_412_800,
      });
      e2eDb("create-recurring-aktivna", { klijent: "Acme", nextDateIso: isoDanasPlus(5), cenaPara: 90_000 });

      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });

      for (const pogled of ["mesec", "lista"] as const) {
        await page.goto(`/kalendar?mesec=${dospevaKljuc}&pogled=${pogled}`);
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
