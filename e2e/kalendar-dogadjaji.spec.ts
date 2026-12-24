// Kalendar (Korak 10f-6, Kl10/Kl11/PhKl10) - ručni događaji ("Moj događaj"). Isti obrazac kao ostali
// e2e/kalendar-*.spec.ts fajlovi (test.describe.configure serial, e2eDb helper, kalendar-cisti pre/posle).
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { formatDatumSrpski } from "../src/lib/datum";
import { nazivMesecaVelikoPocetno } from "../src/lib/kalendar";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("kalendar-cisti");
}

function danasPlus(dani: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dani);
  return d;
}

function kljucMeseca(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function danKljucLokalni(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function popuniIsacuvaj(
  panel: ReturnType<Page["getByRole"]>,
  podaci: { naslov?: string; datum?: Date; napomena?: string },
) {
  if (podaci.naslov !== undefined) await panel.getByLabel("Naslov").fill(podaci.naslov);
  if (podaci.datum !== undefined) await panel.getByLabel("Datum").fill(formatDatumSrpski(podaci.datum));
  if (podaci.napomena !== undefined) await panel.getByLabel("Napomena (neobavezno)").fill(podaci.napomena);
  await panel.getByRole("button", { name: "Sačuvaj" }).click();
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test.describe("dodavanje (desktop)", () => {
  test.afterEach(() => ociscenaBaza());

  test("iz kartice Podsetnici - otvara drawer 'Dodaj događaj', snimanje zatvara panel i prikazuje dan u kartici", async ({
    page,
  }) => {
    const mesec = kljucMeseca(new Date());
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    // Dugme iz kartice Podsetnici (premešteno iz zaglavlja, "uskladi sa okvirima" druga runda, isti
    // id) - lokator po id-u, pošto prazan mesec ISTOVREMENO prikazuje i dugme iz praznog stanja (ista
    // labela "Dodaj događaj").
    await desktop.locator("#desktop-otvori-novi-dogadjaj").click();

    const drawer = page.getByRole("dialog", { name: "Dodaj događaj" }).first();
    await expect(drawer).toBeVisible();
    const datum = danasPlus(5);
    await popuniIsacuvaj(drawer, { naslov: "Sastanak sa knjigovođom", datum, napomena: "Poneti dokumentaciju" });

    await expect(page.getByRole("dialog", { name: "Dodaj događaj" })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`dan=${danKljucLokalni(datum)}`));
    await expect(desktop.getByText("Sastanak sa knjigovođom").first()).toBeVisible();
    await expect(desktop.getByText("Moj događaj").first()).toBeVisible();

    const dogadjaji = e2eDb("get-calendar-events");
    expect(dogadjaji).toHaveLength(1);
    expect(dogadjaji[0].naslov).toBe("Sastanak sa knjigovođom");
    expect(dogadjaji[0].napomena).toBe("Poneti dokumentaciju");
  });

  test("iz praznog stanja meseca - dugme 'Dodaj događaj' u KarticaPrazno otvara isti panel", async ({ page }) => {
    // Mesec daleko u budućnosti, sigurno prazan.
    const buduciMesec = `${new Date().getFullYear() + 5}-06`;
    await page.goto(`/kalendar?mesec=${buduciMesec}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("Nema rokova u ovom mesecu")).toBeVisible();
    await desktop.locator("#desktop-otvori-novi-dogadjaj-prazno").click();

    const drawer = page.getByRole("dialog", { name: "Dodaj događaj" }).first();
    await expect(drawer).toBeVisible();
    // Podrazumevani datum (bez izabranog dana) je "danas" - provera da polje nije prazno.
    await expect(drawer.getByLabel("Datum")).toHaveValue(formatDatumSrpski(new Date()));
    await popuniIsacuvaj(drawer, { naslov: "Iz praznog stanja" });
    await expect(page.getByRole("dialog", { name: "Dodaj događaj" })).toHaveCount(0);

    expect(e2eDb("get-calendar-events")).toHaveLength(1);
  });
});

test.describe("validacija (zadatak B)", () => {
  test.afterEach(() => ociscenaBaza());

  test("prazan naslov - greška, ne snima", async ({ page }) => {
    await page.goto("/kalendar?pogled=mesec&noviDogadjaj=1");
    const drawer = page.getByRole("dialog", { name: "Dodaj događaj" }).first();
    await drawer.getByLabel("Datum").fill(formatDatumSrpski(new Date()));
    await drawer.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(drawer.getByText("Naslov je obavezan.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Dodaj događaj" })).toHaveCount(1);
    expect(e2eDb("get-calendar-events")).toHaveLength(0);
  });

  test("predugačak naslov (81 znakova) - greška, ne snima", async ({ page }) => {
    await page.goto("/kalendar?pogled=mesec&noviDogadjaj=1");
    const drawer = page.getByRole("dialog", { name: "Dodaj događaj" }).first();
    const naslovPolje = drawer.getByLabel("Naslov");
    // Polje ima HTML maxLength=80 (sprečava kucanje preko granice), pa se za ovaj test ta granica
    // uklanja pre fill-a - provera je za SERVERSKU validaciju (zadatak B), koja mora da važi i bez
    // klijentskog maxLength-a.
    await naslovPolje.evaluate((el: HTMLInputElement) => el.removeAttribute("maxlength"));
    await naslovPolje.fill("a".repeat(81));
    await drawer.getByLabel("Datum").fill(formatDatumSrpski(new Date()));
    await drawer.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(drawer.getByText("Naslov može imati najviše 80 znakova.")).toBeVisible();
    expect(e2eDb("get-calendar-events")).toHaveLength(0);
  });
});

test.describe("izmena (desktop)", () => {
  test.afterEach(() => ociscenaBaza());

  test("'Izmeni' u kartici dana prefil-uje polja, izmena naslova/datuma/napomene se snima i premešta na novi dan", async ({
    page,
  }) => {
    const stariDatum = danasPlus(3);
    e2eDb("create-calendar-event", { naslov: "Staro ime", datum: danKljucLokalni(stariDatum), napomena: "Stara napomena" });
    const mesec = kljucMeseca(stariDatum);
    const dan = danKljucLokalni(stariDatum);
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("Staro ime").first()).toBeVisible();
    await desktop.getByRole("link", { name: "Izmeni" }).click();

    const drawer = page.getByRole("dialog", { name: "Izmeni događaj" }).first();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByLabel("Naslov")).toHaveValue("Staro ime");
    await expect(drawer.getByLabel("Napomena (neobavezno)")).toHaveValue("Stara napomena");
    // Datum prefila MORA biti TAČNO sačuvani dan (uhvaćen pravi bag ovde - ucitajDetaljMog je vraćao
    // dan pomeren za 1 na serveru u vremenskoj zoni ispred UTC, videti kalendar-db.ts).
    await expect(drawer.getByLabel("Datum")).toHaveValue(formatDatumSrpski(stariDatum));

    const noviDatum = danasPlus(10);
    await popuniIsacuvaj(drawer, { naslov: "Novo ime", datum: noviDatum, napomena: "Nova napomena" });
    await expect(page.getByRole("dialog", { name: "Izmeni događaj" })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`dan=${danKljucLokalni(noviDatum)}`));
    await expect(desktop.getByText("Novo ime").first()).toBeVisible();

    const dogadjaji = e2eDb("get-calendar-events");
    expect(dogadjaji).toHaveLength(1);
    expect(dogadjaji[0].naslov).toBe("Novo ime");
    expect(dogadjaji[0].napomena).toBe("Nova napomena");
  });
});

test.describe("brisanje (desktop)", () => {
  test.afterEach(() => ociscenaBaza());

  test("'Obriši' u kartici dana - dijalog potvrde, 'Odustani' ne briše, 'Obriši' briše i ostaje na istom mesecu", async ({
    page,
  }) => {
    const datum = danasPlus(2);
    e2eDb("create-calendar-event", { naslov: "Za brisanje", datum: danKljucLokalni(datum) });
    const mesec = kljucMeseca(datum);
    const dan = danKljucLokalni(datum);
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("button", { name: "Obriši" }).click();

    const dijalog = page.getByRole("dialog", { name: "Obriši događaj" });
    await expect(dijalog).toBeVisible();
    await expect(dijalog.getByText('Događaj "Za brisanje" biće trajno obrisan.')).toBeVisible();
    await dijalog.getByRole("button", { name: "Odustani" }).click();
    await expect(dijalog).toHaveCount(0);
    expect(e2eDb("get-calendar-events")).toHaveLength(1);

    await desktop.getByRole("button", { name: "Obriši" }).click();
    await page.getByRole("dialog", { name: "Obriši događaj" }).getByRole("button", { name: "Obriši" }).click();
    await expect(page.getByRole("dialog", { name: "Obriši događaj" })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`mesec=${mesec}`));
    expect(e2eDb("get-calendar-events")).toHaveLength(0);
  });
});

test.describe("prikaz - Mesec/Lista/Godina", () => {
  test.afterEach(() => ociscenaBaza());

  test("Mesec: plava pilula sa naslovom u ćeliji; Lista: red sa naslovom/'Moj događaj'; Godina: tačka i broji se u 'N događaja'", async ({
    page,
  }) => {
    const datum = danasPlus(4);
    e2eDb("create-calendar-event", { naslov: "Vidljivi događaj", datum: danKljucLokalni(datum) });
    const mesec = kljucMeseca(datum);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("Vidljivi događaj").first()).toBeVisible();

    await page.goto(`/kalendar?mesec=${mesec}&pogled=lista`);
    await expect(desktop.getByText("Vidljivi događaj").first()).toBeVisible();
    await expect(desktop.getByText("Moj događaj").first()).toBeVisible();

    const godina = datum.getFullYear();
    await page.goto(`/kalendar?godina=${godina}&pogled=godina`);
    // Kartica meseca se traži po nazivu meseca (isto kao kalendar-godina.spec.ts), NE po href
    // podstringu "mesec=..." - zaglavlje ima i dugme "Danas" čiji href vodi na isti mesec/godinu kad je
    // test-mesec tekući, pa bi href-podstring pogodio POGREŠAN link.
    const karticaMeseca = desktop.getByRole("link", { name: new RegExp(`^${nazivMesecaVelikoPocetno(datum.getMonth())}`) });
    await expect(karticaMeseca).toBeVisible();
    await expect(karticaMeseca.getByText("1 događaj")).toBeVisible();
  });

  test("legenda ima petu stavku 'Moj događaj' (desktop i telefon)", async ({ page }) => {
    await page.goto("/kalendar?pogled=mesec");
    await expect(page.getByTestId("kalendar-desktop").getByText("Moj događaj")).toBeVisible();

    await page.setViewportSize({ width: 365, height: 1010 });
    await page.goto("/kalendar?pogled=mesec");
    await expect(page.getByTestId("kalendar-telefon").getByText("Moj događaj")).toBeVisible();
    const { skrol365, klijent365 } = await page.evaluate(() => ({
      skrol365: document.documentElement.scrollWidth,
      klijent365: document.documentElement.clientWidth,
    }));
    expect(skrol365).toBeLessThanOrEqual(klijent365 + 1);

    // Zadatak eksplicitno traži proveru na 365 I 320 (peta stavka "Moj događaj" ne staje u jedan red na
    // telefonu uz ostale četiri - legenda sad prelama u drugi red umesto horizontalnog skrola, videti
    // izveštaj). Provera je OGRANIČENA na samu legendu (ne na ceo document.scrollWidth): na 320px
    // POSTOJEĆI (nepovezan) TopBar mobilni avatar već prelazi za ~2px preko ivice EKRANA (pre-postojeći
    // problem van okvira ovog koraka - videti izveštaj), pa bi provera celog dokumenta lažno pala i na
    // stranicama koje ovaj korak uopšte ne dotiče.
    await page.setViewportSize({ width: 320, height: 1010 });
    await page.goto("/kalendar?pogled=mesec");
    const legenda = page.getByTestId("kalendar-telefon").locator('[class*="legenda"]').first();
    await expect(legenda.getByText("Moj događaj")).toBeVisible();
    const { legendaDesno, klijent320 } = await page.evaluate(() => ({
      legendaDesno: document.querySelector('[class*="KalendarTelefon"][class*="legenda"]')?.getBoundingClientRect().right ?? 0,
      klijent320: document.documentElement.clientWidth,
    }));
    expect(legendaDesno).toBeLessThanOrEqual(klijent320 + 1);
  });
});

test.describe("telefon - dodaj/izmeni/obriši", () => {
  test.afterEach(() => ociscenaBaza());

  test("dodavanje iz praznog stanja (telefon) - donji list, snimanje zatvara i prikazuje red u kartici dana", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 365, height: 1010 });
    const buduciMesec = `${new Date().getFullYear() + 5}-07`;
    await page.goto(`/kalendar?mesec=${buduciMesec}&pogled=mesec`);
    const telefon = page.getByTestId("kalendar-telefon");
    await expect(telefon.getByText("Nema rokova u ovom mesecu")).toBeVisible();
    await telefon.getByRole("link", { name: "Dodaj događaj" }).click();

    const list = page.getByRole("dialog", { name: "Dodaj događaj" }).last();
    await expect(list).toBeVisible();
    await popuniIsacuvaj(list, { naslov: "Telefon dodaj" });
    await expect(page.getByRole("dialog", { name: "Dodaj događaj" })).toHaveCount(0);
    await expect(telefon.getByText("Telefon dodaj")).toBeVisible();
  });

  test("klik na red dana otvara 'Izmeni događaj'; link 'Obriši događaj' u panelu briše i zatvara ga", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 365, height: 1010 });
    const datum = danasPlus(6);
    e2eDb("create-calendar-event", { naslov: "Telefon izmeni", datum: danKljucLokalni(datum) });
    const mesec = kljucMeseca(datum);
    const dan = danKljucLokalni(datum);
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const telefon = page.getByTestId("kalendar-telefon");
    await telefon.getByText("Telefon izmeni").click();

    const list = page.getByRole("dialog", { name: "Izmeni događaj" }).last();
    await expect(list).toBeVisible();
    await expect(list.getByLabel("Naslov")).toHaveValue("Telefon izmeni");

    await list.getByRole("button", { name: "Obriši događaj" }).click();
    const dijalog = page.getByRole("dialog", { name: "Obriši događaj" });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole("button", { name: "Obriši" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(e2eDb("get-calendar-events")).toHaveLength(0);
  });
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 1010 },
    { naziv: "telefon", width: 365, height: 1010 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: panel 'Dodaj događaj' otvoren, bez horizontalnog skrola`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      await page.goto("/kalendar?pogled=mesec&noviDogadjaj=1");
      await expect(page.getByRole("dialog", { name: "Dodaj događaj" }).first()).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
      ociscenaBaza();
    });
  }
}
