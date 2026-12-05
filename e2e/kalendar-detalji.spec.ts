// Kalendar (Korak 10f-2, Kl2/Kl4/Kl5 i telefon PhKl2/PhKl4/PhKl5) - izbor dana, drawer/list detalja
// poreza i fakture. Isti obrazac kao e2e/kalendar.spec.ts (10f-1): "danas" je STVARNO danas, datumi se
// računaju iz pravih čistih funkcija (rokPoreza/rokFakture), ne nagađaju se.
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { rokPoreza } from "../src/lib/porez-rokovi";
import { rokFakture } from "../src/lib/invoice-status";
import { danKljuc } from "../src/lib/kalendar";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

// "kljucMeseca" ovde radi SAMO na "rok" (rokPoreza) - taj Date je LOKALNI kalendarski dan (isti princip
// kao kalendar.ts/kalendar-db.ts), zato čita lokalne getere, NE UTC (UTC bi u nekim vremenskim zonama
// pročitao pogrešan dan - videti izveštaj). "danKljuc" je STVARNA funkcija iz kalendar.ts, ne duplirana.
function kljucMeseca(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
// Fakture/ponavljajuće (isoDanasPlus niže) i dalje čuvaju datum kao UTC kalendarski dan (isti princip kao
// e2e/kalendar.spec.ts) - OVO ostaje UTC, nije isto kao rok iznad.
function isoDanasPlus(dani: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + dani);
  return d.toISOString();
}

function ociscenaBaza() {
  e2eDb("kalendar-cisti");
}

// Korak 10f-3b: dugme sad SAMO otvara dijalog potvrde (isti helper kao kalendar-placanje.spec.ts, svaki
// fajl svoju kopiju - ustaljeno u ovom projektu, videti ostale lokalne helpere u ovom fajlu).
async function potvrdiPlacanjeUDijalogu(page: Page) {
  const dijalog = page.getByRole("dialog", { name: "Označi kao plaćeno" });
  await expect(dijalog).toBeVisible();
  await dijalog.getByRole("button", { name: "Označi kao plaćeno" }).click();
  await expect(dijalog).toHaveCount(0);
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

test.describe("izbor dana (Kl2/PhKl2)", () => {
  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
  });
  test.afterAll(() => ociscenaBaza());

  test("klik na dan bira (URL nosi dan), ponovni klik uklanja", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    // Ćelija dana je <Link> čiji "accessible name" obuhvata CEO sadržaj (broj + tekst događaja), zato se
    // bira preko href-a (jedinstven po danu), ne preko broja dana (koji bi se poklopio i sa van-meseca
    // ćelijama, ili bio deo duže pristupačne oznake).
    await desktop.locator(`a[href*="dan=${dan}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`dan=${dan}`));
    await expect(desktop.getByText("Porez i doprinosi", { exact: true }).first()).toBeVisible();

    // Ponovni klik na ISTI dan ga uklanja (zadatak: "ponovni klik... zatvara"). Sad je href BEZ "dan="
    // (uklanja ga), zato se ćelija bira preko CSS klase za izabrano stanje (CSS Modules dodaje heš sufiks
    // na originalno ime klase, ali ono ostaje kao podniz generisanog imena - "[class*=...]" ga pronalazi
    // bez obzira na tačan heš).
    await desktop.locator('[class*="celijaIzabrana"]').first().click();
    await expect(page).not.toHaveURL(/dan=/);
  });

  test("prazan dan - '0 događaja', 'Nema događaja ovog dana.'", async ({ page }) => {
    await page.goto("/kalendar?mesec=2019-01&pogled=mesec&dan=2019-01-05");
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("0 događaja")).toBeVisible();
    await expect(desktop.getByText("Nema događaja ovog dana.")).toBeVisible();
  });
});

test.describe("drawer/list: detalj poreza (Kl4/PhKl4)", () => {
  test.beforeAll(() => {
    e2eDb("create-tax-decision-sa-kontaktom", { godina: GODINA });
  });
  test.afterAll(() => ociscenaBaza());

  test("4 stavke -> 2 sa QR-om (porez, zdravstveno), 2 bez (pio, nezaposlenost); kopiranje računa", async ({
    page,
  }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`);
    const drawer = page.getByRole("dialog", { name: "Porez i doprinosi" }).first();
    await expect(drawer.getByText("Poreska uprava Republike Srbije").first()).toBeVisible();
    await expect(drawer.getByText("840-711122843-47")).toBeVisible();
    await expect(drawer.getByText("97 11-2026-0481")).toBeVisible();
    await expect(drawer.getByText("840-721311843-19")).toBeVisible();
    // PIO/nezaposlenost nemaju račun/poziv - njihov naziv se NE prikazuje (grupa se preskače, zadatak: ne
    // izmišljam zajednički račun koji ne postoji).
    await expect(drawer.getByText("PIO za radni staž")).toHaveCount(0);
    await expect(drawer.getByText("Osiguranje za slučaj nezaposlenosti")).toHaveCount(0);

    await drawer.getByRole("button", { name: "Kopiraj" }).first().click();
    await expect(drawer.getByRole("button", { name: "Kopirano" }).first()).toBeVisible();
  });

  test("Esc zatvara drawer, fokus se vraća na dugme 'Detalji'", async ({ page }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    const dugmeDetalji = desktop.getByRole("link", { name: "Detalji" });
    await dugmeDetalji.click();
    await expect(page).toHaveURL(/detalj=drzava/);
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/detalj=/);
    await expect(dugmeDetalji).toBeFocused();
  });

  // Ispravka (Korak 10f-4, tačka 3) - "Detalji"/"Otvori"/"Otvori fakturu" su <Link> stilizovani kao
  // sekundarno dugme, isti propust kao "Odustani" u panelu Podsetnici (nasleđen stil linka).
  test("ispravka: 'Detalji' NIJE podvučeno ni podebljano (isti propust kao 'Odustani' u panelu Podsetnici)", async ({
    page,
  }) => {
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const dugmeDetalji = page.getByTestId("kalendar-desktop").getByRole("link", { name: "Detalji" });
    await expect(dugmeDetalji).toHaveCSS("text-decoration-line", "none");
    await expect(dugmeDetalji).toHaveCSS("font-weight", "400");
  });

  test("trajni nalog: bez QR kartice i 'Označi kao plaćeno', sa napomenom", async ({ page }) => {
    e2eDb("postavi-nacin-placanja", { godina: GODINA, nacin: "trajni_nalog" });
    const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}&detalj=drzava`);
    const drawer = page.getByRole("dialog", { name: "Porez i doprinosi" }).first();
    await expect(drawer.getByText(/trajnim nalogom/)).toBeVisible();
    await expect(drawer.getByAltText(/IPS QR kod/)).toHaveCount(0);
    await expect(drawer.getByRole("button", { name: "Označi kao plaćeno" })).toHaveCount(0);

    e2eDb("postavi-nacin-placanja", { godina: GODINA, nacin: "manual" });
  });
});

test.describe("drawer/list: detalj kasne fakture (Kl5/PhKl5)", () => {
  const mesecTekuci = kljucMeseca(new Date());

  test.beforeAll(() => {
    // "create-tax-decision" (događaj u TEKUĆEM mesecu) je ovde SAMO da dogadjajiMeseca ne bude prazan -
    // inače bočna kolona prikazuje KarticaPrazno umesto KarticaKasneFakture (isto pravilo kao Kl9,
    // potvrđeno u 10f-1), što bi sakrilo karticu kasne fakture koju ovaj blok testira.
    e2eDb("create-tax-decision", { godina: GODINA });
    e2eDb("create-invoice-poslata", {
      klijent: "Dinarska",
      valuta: "RSD",
      issueDateIso: isoDanasPlus(-40),
      dueDays: 5,
      cenaPara: 4_412_800,
    });
  });
  test.afterAll(() => ociscenaBaza());

  test("'Otvori' na kartici kasne fakture otvara drawer sa tačnim podacima", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${mesecTekuci}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    const dugmeOtvori = desktop.getByRole("link", { name: "Otvori" });
    // Ispravka (Korak 10f-4, tačka 3) - isti propust kao "Odustani"/"Detalji" (nasleđen stil linka).
    await expect(dugmeOtvori).toHaveCSS("text-decoration-line", "none");
    await expect(dugmeOtvori).toHaveCSS("font-weight", "400");
    await dugmeOtvori.click();
    const drawer = page.getByRole("dialog", { name: "Kasna faktura" }).first();
    await expect(drawer.getByText("Dinarska Firma (E2E)")).toBeVisible();
    await expect(drawer.getByText(/^Kasni \d+ dana?$/)).toBeVisible();
    await expect(drawer.getByText("Nije poslat")).toBeVisible();
    await expect(drawer.getByText(/Pripremio sam uljudan podsetnik na srpskom/)).toBeVisible();
  });

  test("'Pregledaj podsetnik' otvara POSTOJEĆI dijalog, slanje upisuje 'Poslednji podsetnik'", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${mesecTekuci}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("link", { name: "Otvori" }).click();
    const drawer = page.getByRole("dialog", { name: "Kasna faktura" }).first();
    await drawer.getByRole("button", { name: "Pregledaj podsetnik" }).click();
    const dijalog = page.getByRole("dialog", { name: "Pošalji podsetnik" });
    await expect(dijalog).toBeVisible();
    // Dugme unutar dijaloga ima ISTI tekst kao dugme-okidač na kartici kasne fakture (koja je i dalje u
    // DOM-u iza dijaloga) - scope-ovano na dijalog da se izbegne "strict mode violation".
    await dijalog.getByRole("button", { name: "Pošalji podsetnik" }).click();
    await expect(dijalog).toHaveCount(0);
    await expect(drawer.getByText("Nije poslat")).toHaveCount(0);
  });

  test("'Otpiši fakturu' otvara POSTOJEĆI dijalog storna i uspešno stornira", async ({ page }) => {
    await page.goto(`/kalendar?mesec=${mesecTekuci}&pogled=mesec`);
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("link", { name: "Otvori" }).click();
    const drawer = page.getByRole("dialog", { name: "Kasna faktura" }).first();
    await drawer.getByRole("button", { name: "Otpiši fakturu" }).click();
    await expect(page.getByRole("dialog", { name: /Stornirati fakturu/ })).toBeVisible();
    await page.getByRole("button", { name: "Storniraj fakturu" }).click();
    // Posle storna faktura više nije "kasni" - drawer se zatvara, kartica "1 faktura kasni" nestaje.
    await expect(page.getByRole("dialog", { name: "Kasna faktura" })).toHaveCount(0);
    await expect(desktop.getByText("faktura kasni")).toHaveCount(0);
  });
});

test("napomena o pomerenom roku (Kl2) - prikazana SAMO kad 15. pada u neradni dan", async ({ page }) => {
  e2eDb("create-tax-decision", { godina: GODINA });

  // Nađi sledeći mesec (od danas) čiji je rok POMEREN (15. pada u neradni dan) - isti princip kao
  // e2e/porez-placanje.spec.ts (nikad ne nagađa/duplira rokPoreza, samo je poziva).
  let mesecPomeren: string | null = null;
  let rokPomeren: Date | null = null;
  const danas = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(danas.getFullYear(), danas.getMonth() + i, 1);
    const kljuc = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const rok = rokPoreza(kljuc);
    if (rok.getDate() !== 15) {
      mesecPomeren = kljuc;
      rokPomeren = rok;
      break;
    }
  }
  expect(mesecPomeren).not.toBeNull();
  const dan = danKljuc(rokPomeren!);

  await page.goto(`/kalendar?mesec=${mesecPomeren}&pogled=mesec&dan=${dan}`);
  const desktop = page.getByTestId("kalendar-desktop");
  await expect(desktop.getByText(/^Rok \d{2}\.\d{2}\. pada u .+, zato je plaćanje do .+ \d{2}\.\d{2}\.$/)).toBeVisible();

  ociscenaBaza();
});

test("telefon: klik na red izabranog dana otvara donji list", async ({ page }) => {
  e2eDb("create-tax-decision", { godina: GODINA });
  const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
  const mesec = kljucMeseca(rok);
  const dan = danKljuc(rok);

  await page.setViewportSize({ width: 365, height: 900 });
  await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
  const telefon = page.getByTestId("kalendar-telefon");
  await telefon.getByText("Porez i doprinosi", { exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Porez i doprinosi" }).last()).toBeVisible();
  await expect(page.getByRole("button", { name: "Označi kao plaćeno" }).last()).toBeVisible();

  ociscenaBaza();
});

// Ispravka (nakon odobrenja izgleda) - format iznosa: formatNovacKompaktno je sekao krajnju nulu
// ("22.929,6 din" umesto "22.929,60 din"). cenaPara=2_292_960 (-> 22.929,60) je biran BAŠ zato što ima
// tačno jednu cifru u drugoj deciminoj poziciji - formatNovacKompaktno bi je obrisala, formatNovacPuno ne.
test.describe("format iznosa (ispravka) - uvek dve decimale, nikad '22.929,6'", () => {
  test.afterAll(() => ociscenaBaza());

  test("kartica dana i Lista (desktop i telefon) prikazuju '22.929,60 din'", async ({ page }) => {
    const issueDospeva = isoDanasPlus(0);
    const dueDays = 10;
    e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "RSD",
      issueDateIso: issueDospeva,
      dueDays,
      cenaPara: 2_292_960,
    });
    const rok = rokFakture(new Date(issueDospeva), dueDays);
    const mesec = kljucMeseca(rok);
    const dan = danKljuc(rok);

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    const desktop = page.getByTestId("kalendar-desktop");
    await expect(desktop.getByText("22.929,60 din", { exact: true })).toBeVisible();
    await expect(desktop.getByText("22.929,6 din", { exact: true })).toHaveCount(0);

    await page.goto("/kalendar?pogled=lista");
    await expect(desktop.getByText("22.929,60 din", { exact: true }).first()).toBeVisible();

    await page.setViewportSize({ width: 365, height: 900 });
    const telefon = page.getByTestId("kalendar-telefon");
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&dan=${dan}`);
    await expect(telefon.getByText("22.929,60 din", { exact: true })).toBeVisible();

    await page.goto("/kalendar?pogled=lista");
    await expect(telefon.getByText("22.929,60 din", { exact: true }).first()).toBeVisible();

    ociscenaBaza();
  });
});

test.describe("povezivanje dugmadi u Listi (Kl3, ispravka) - ista akcija kao u kartici dana", () => {
  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
    e2eDb("create-invoice-poslata", {
      klijent: "Dinarska",
      valuta: "RSD",
      issueDateIso: isoDanasPlus(-40),
      dueDays: 5,
      cenaPara: 4_412_800,
    });
  });
  test.afterAll(() => ociscenaBaza());

  test("'Detalji' (država) otvara ISTI drawer kao kartica dana; zatvaranje ostaje na Listi (ne vraća na Mesec)", async ({
    page,
  }) => {
    await page.goto("/kalendar?pogled=lista");
    const desktop = page.getByTestId("kalendar-desktop");
    // "Detalji" se javlja za SVAKI mesec u 60-dnevnom prozoru koji ima rok države (ovde 2 - decembar i
    // januar) - .first() isto kao druga strict-mode mesta u ovoj datoteci, biramo bilo koju instancu, obe
    // vode na isti mehanizam (sopstveni mesec/dan u href-u).
    const dugmeDetalji = desktop.getByRole("link", { name: "Detalji" }).first();
    await dugmeDetalji.click();
    await expect(page).toHaveURL(/detalj=drzava/);
    await expect(page).toHaveURL(/pogled=lista/);
    const drawer = page.getByRole("dialog", { name: "Porez i doprinosi" }).first();
    await expect(drawer.getByText("Čeka plaćanje")).toBeVisible();

    // Regresija koju je ova ispravka otkrila: href za zatvaranje je bio hardkodovan na "pogled=mesec" -
    // zatvaranje drawer-a otvorenog iz Liste je prebacivalo na Mesec prikaz. Sad ostaje na Listi.
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/detalj=/);
    await expect(page).toHaveURL(/pogled=lista/);
    await expect(dugmeDetalji).toBeFocused();
  });

  test("'Pošalji podsetnik' otvara POSTOJEĆI dijalog, 'Otvori fakturu' vodi direktno na fakturu", async ({ page }) => {
    await page.goto("/kalendar?pogled=lista");
    const desktop = page.getByTestId("kalendar-desktop");
    await desktop.getByRole("button", { name: "Pošalji podsetnik" }).first().click();
    const dijalog = page.getByRole("dialog", { name: "Pošalji podsetnik" });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole("button", { name: "Odustani" }).click();
    await expect(dijalog).toHaveCount(0);

    await desktop.getByRole("link", { name: "Otvori fakturu" }).first().click();
    await expect(page).toHaveURL(/\/fakture\//);
  });

  // Korak 10f-3: dugme je sad PRAVA radnja (plaća CEO mesec), ispravka 10f-3b dodala je MEĐUKORAK
  // (dijalog potvrde) - test detaljno u e2e/kalendar-placanje.spec.ts, ovde samo potvrda da red iz Liste
  // nestaje nakon potvrde u dijalogu (isto obrazloženje za .first()/brojanje kao "Detalji" iznad -
  // 60-dnevni prozor Liste može imati 2 drzava kandidata).
  test("'Označi kao plaćeno' (država, Korak 10f-3) - plaća ceo mesec, taj red nestaje iz Liste", async ({ page }) => {
    await page.goto("/kalendar?pogled=lista");
    const desktop = page.getByTestId("kalendar-desktop");
    const dugmad = desktop.getByRole("button", { name: "Označi kao plaćeno" });
    const brojPre = await dugmad.count();
    expect(brojPre).toBeGreaterThan(0);

    await dugmad.first().click();
    await potvrdiPlacanjeUDijalogu(page);
    // Nema drawer-a ovde (dugme je u redu Liste, ne u panelu) - URL ostaje na Listi, ništa se ne otvara.
    await expect(page).toHaveURL(/pogled=lista/);
    await expect(page).not.toHaveURL(/detalj=/);
    await expect(dugmad).toHaveCount(brojPre - 1);
  });
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 1010 },
    { naziv: "telefon", width: 365, height: 1010 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: dan izabran i drawer poreza bez horizontalnog skrola`, async ({ page }) => {
      e2eDb("create-tax-decision-sa-kontaktom", { godina: GODINA });
      const rok = rokPoreza(kljucMeseca(new Date(isoDanasPlus(0))));
      const mesec = kljucMeseca(rok);
      const dan = danKljuc(rok);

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
