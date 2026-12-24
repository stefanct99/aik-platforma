// Kalendar (Korak 10f-4) - panel "Podsetnici" (Kl7 drawer desktop / PhKl7 donji list telefon), ispravka:
// sva 4 prekidača ("Obaveštenje u aplikaciji" + "7 dana ranije"/"3 dana ranije"/"Na dan roka") sad stvarno
// rade (NotificationSettings.rokoviPush + rokoviSedamDana/rokoviTriDana/rokoviNaDan, migracija
// korak_10f4_rokovi_po_ponudi). Isti obrazac kao ostali e2e/kalendar-*.spec.ts fajlovi.
import { test, expect } from "@playwright/test";
import { e2eDb } from "./db";
import { rokPoreza, sledeciMeseciZaPlacanje } from "../src/lib/porez-rokovi";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

type PodsetniciSettings = {
  rokoviPush: boolean | null;
  rokoviSedamDana: boolean | null;
  rokoviTriDana: boolean | null;
  rokoviNaDan: boolean | null;
};

function postaviPodsetnike(vrednost: {
  vrednost: boolean;
  sedamDana?: boolean;
  triDana?: boolean;
  naDan?: boolean;
}) {
  e2eDb("set-notification-rokovi-push", vrednost);
}
function procitajPodsetnike(): PodsetniciSettings {
  return e2eDb("get-notification-rokovi-push");
}

test.afterAll(() => {
  // Vrati na podrazumevane vrednosti (sve true) - ne zagađuje druge e2e fajlove u istom punom pokretanju.
  postaviPodsetnike({ vrednost: true, sedamDana: true, triDana: true, naDan: true });
});

test.describe("otvaranje panela", () => {
  test("desktop: dugme 'Dodaj' u kartici Podsetnici otvara drawer, X zatvara, fokus se vraća", async ({ page }) => {
    // Uskladi sa okvirima (Kal1/Kal2) - staro dugme "Podsetnici" u zaglavlju je uklonjeno, zamenjeno
    // dugmetom "Dodaj" u kartici Podsetnici (treća kartica desne kolone) - isti id/href, i dalje UVEK
    // prikazano (nezavisno od toga da li mesec ima događaja, videti KarticaPodsetnici.tsx).
    await page.goto("/kalendar?pogled=mesec");
    const desktop = page.getByTestId("kalendar-desktop");
    const dugmeOtvori = desktop.getByRole("link", { name: "Dodaj", exact: true });
    await dugmeOtvori.click();

    const drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await expect(drawer).toBeVisible();
    await expect(page).toHaveURL(/podsetnici=1/);

    await drawer.getByRole("link", { name: "Zatvori" }).click();
    await expect(page).not.toHaveURL(/podsetnici=/);
    await expect(dugmeOtvori).toBeFocused();
  });

  test("telefon: dugme 'Dodaj' u kartici Podsetnici otvara donji list, bez drugog zvonca u zaglavlju", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 365, height: 900 });
    await page.goto("/kalendar?pogled=mesec");
    const telefon = page.getByTestId("kalendar-telefon");
    // Samo JEDNO zvonce u zaglavlju (globalno, Obaveštenja) - ispravka je uklonila drugo (bilo je pored
    // naslova "Kalendar" u prvoj verziji ovog koraka).
    await expect(page.getByRole("button", { name: "Obaveštenja" })).toHaveCount(1);
    const dugmeOtvori = telefon.getByRole("link", { name: "Dodaj", exact: true });
    await expect(dugmeOtvori).toBeVisible();
    await dugmeOtvori.click();

    const sheet = page.getByRole("dialog", { name: "Podsetnici" }).last();
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/podsetnici=1/);
  });

  test("Esc zatvara drawer (isti mehanizam kao PanelDetalja, 10f-2)", async ({ page }) => {
    // Otvara preko KLIKA (klijentska navigacija), ne direktnim page.goto na "podsetnici=1" - isti obrazac
    // kao postojeći Esc testovi (kalendar-detalji.spec.ts): PanelDetalja kači Escape-listener u useEffect
    // POSLE prvog render-a, pa direktan SSR-otvoren panel (hard navigacija) rizikuje da stigne Escape pre
    // nego što se listener prikači - klik otvara panel KROZ već-mountovano drvo, bez te trke.
    await page.goto("/kalendar?pogled=mesec");
    await page.getByTestId("kalendar-desktop").getByRole("link", { name: "Dodaj", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Podsetnici" }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/podsetnici=/);
  });
});

test.describe("sadržaj (desktop)", () => {
  test.beforeEach(() => postaviPodsetnike({ vrednost: true, sedamDana: true, triDana: true, naDan: true }));

  test("'Uskoro' redovi (Mejl, Kad faktura kasni) su isključeni, zasivljeni, ne mogu se uključiti", async ({
    page,
  }) => {
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await expect(drawer.getByText("Uskoro")).toHaveCount(2);

    const mejlPrekidac = drawer.getByRole("switch", { name: "Mejl" });
    await expect(mejlPrekidac).toBeDisabled();
    await expect(mejlPrekidac).toHaveAttribute("aria-checked", "false");

    const kasnaFakturaPrekidac = drawer.getByRole("switch", { name: "Kad faktura kasni" });
    await expect(kasnaFakturaPrekidac).toBeDisabled();
    await expect(kasnaFakturaPrekidac).toHaveAttribute("aria-checked", "false");
  });

  test("promena svakog od tri prekidača 'Kada' i čuvanje se pamti posle ponovnog otvaranja panela", async ({
    page,
  }) => {
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    let drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    const sedamDana = drawer.getByRole("switch", { name: "7 dana ranije" });
    const triDana = drawer.getByRole("switch", { name: "3 dana ranije" });
    const naDan = drawer.getByRole("switch", { name: "Na dan roka" });
    await expect(sedamDana).toHaveAttribute("aria-checked", "true");
    await expect(triDana).toHaveAttribute("aria-checked", "true");
    await expect(naDan).toHaveAttribute("aria-checked", "true");

    // Isključi "7 dana ranije" i "Na dan roka", ostavi "3 dana ranije" uključeno.
    await sedamDana.click();
    await naDan.click();
    await drawer.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(page.getByRole("dialog", { name: "Podsetnici" })).toHaveCount(0);

    const stanje = procitajPodsetnike();
    expect(stanje.rokoviSedamDana).toBe(false);
    expect(stanje.rokoviTriDana).toBe(true);
    expect(stanje.rokoviNaDan).toBe(false);

    // Ponovno otvaranje panela (nova navigacija, ne isti klijentski "session") potvrđuje da je PRAVO
    // stanje iz baze, ne samo lokalni React state koji bi se "slučajno" poklopio.
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await expect(drawer.getByRole("switch", { name: "7 dana ranije" })).toHaveAttribute("aria-checked", "false");
    await expect(drawer.getByRole("switch", { name: "3 dana ranije" })).toHaveAttribute("aria-checked", "true");
    await expect(drawer.getByRole("switch", { name: "Na dan roka" })).toHaveAttribute("aria-checked", "false");
  });

  test("promena 'Obaveštenje u aplikaciji' i 'Sačuvaj' - upisuje u bazu, zatvara drawer, ostaje na istom mesecu/pogledu", async ({
    page,
  }) => {
    const mesec = `${GODINA}-03`;
    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec&podsetnici=1`);
    const drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    const prekidac = drawer.getByRole("switch", { name: "Obaveštenje u aplikaciji" });
    await expect(prekidac).toHaveAttribute("aria-checked", "true");

    await prekidac.click();
    await expect(prekidac).toHaveAttribute("aria-checked", "false");
    await drawer.getByRole("button", { name: "Sačuvaj" }).click();

    await expect(page.getByRole("dialog", { name: "Podsetnici" })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`mesec=${mesec}`));
    await expect(page).toHaveURL(/pogled=mesec/);
    await expect(page).not.toHaveURL(/podsetnici=/);

    expect(procitajPodsetnike().rokoviPush).toBe(false);
  });

  test("'Odustani' odbacuje SVE izmene (master prekidač + sva tri 'Kada') - vrednosti u bazi ostaju nepromenjene", async ({
    page,
  }) => {
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await drawer.getByRole("switch", { name: "Obaveštenje u aplikaciji" }).click();
    await drawer.getByRole("switch", { name: "7 dana ranije" }).click();
    await drawer.getByRole("switch", { name: "3 dana ranije" }).click();
    await drawer.getByRole("switch", { name: "Na dan roka" }).click();

    await drawer.getByRole("link", { name: "Odustani" }).click();
    await expect(page.getByRole("dialog", { name: "Podsetnici" })).toHaveCount(0);

    const stanje = procitajPodsetnike();
    expect(stanje.rokoviPush).toBe(true);
    expect(stanje.rokoviSedamDana).toBe(true);
    expect(stanje.rokoviTriDana).toBe(true);
    expect(stanje.rokoviNaDan).toBe(true);

    // Ponovno otvaranje panela potvrđuje da prikaz i dalje čita STVARNO (nepromenjeno) stanje iz baze.
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const ponovo = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await expect(ponovo.getByRole("switch", { name: "Obaveštenje u aplikaciji" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("X zatvara BEZ snimanja", async ({ page }) => {
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await drawer.getByRole("switch", { name: "Obaveštenje u aplikaciji" }).click();
    await drawer.getByRole("link", { name: "Zatvori" }).click();

    await expect(page.getByRole("dialog", { name: "Podsetnici" })).toHaveCount(0);
    expect(procitajPodsetnike().rokoviPush).toBe(true);
  });

  // Ispravka (tačka 3): "Odustani"/"Zatvori"/"Detalji"/"Otvori" su <Link> stilizovani kao sekundarno
  // dugme - ranije se prikazivao nasleđen stil linka (podvučeno, podebljano).
  test("ispravka: 'Odustani' NIJE podvučeno ni podebljano (font-weight 400, text-decoration none)", async ({
    page,
  }) => {
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const odustani = page.getByRole("dialog", { name: "Podsetnici" }).first().getByRole("link", { name: "Odustani" });
    await expect(odustani).toHaveCSS("text-decoration-line", "none");
    await expect(odustani).toHaveCSS("font-weight", "400");
  });
});

test.describe("sadržaj (telefon)", () => {
  test.beforeEach(() => postaviPodsetnike({ vrednost: true, sedamDana: true, triDana: true, naDan: true }));

  test("donji list: isti sadržaj, bez 'Odustani', pun širinski 'Sačuvaj' na dnu", async ({ page }) => {
    await page.setViewportSize({ width: 365, height: 900 });
    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const sheet = page.getByRole("dialog", { name: "Podsetnici" }).last();
    await expect(sheet.getByText("Uskoro")).toHaveCount(2);
    await expect(sheet.getByRole("link", { name: "Odustani" })).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Sačuvaj" })).toBeVisible();

    await sheet.getByRole("switch", { name: "Obaveštenje u aplikaciji" }).click();
    await sheet.getByRole("switch", { name: "7 dana ranije" }).click();
    await sheet.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(page.getByRole("dialog", { name: "Podsetnici" })).toHaveCount(0);

    const stanje = procitajPodsetnike();
    expect(stanje.rokoviPush).toBe(false);
    expect(stanje.rokoviSedamDana).toBe(false);
  });
});

test.describe("generator poštuje podešavanje (uživo, pored jediničnog u obavestenja-db.test.ts)", () => {
  test.afterEach(() => {
    postaviPodsetnike({ vrednost: true, sedamDana: true, triDana: true, naDan: true });
    e2eDb("delete-notifications");
    e2eDb("delete-tax-decisions");
  });

  test("isključeno 'Obaveštenje u aplikaciji' - zvonce ostaje prazno čak i sa neplaćenom obavezom čiji je rok danas", async ({
    page,
  }) => {
    e2eDb("create-tax-decision", { godina: GODINA });
    postaviPodsetnike({ vrednost: false });

    const mesec = sledeciMeseciZaPlacanje(new Date(), () => false, 1)[0];
    const godina = Number(mesec.slice(0, 4));
    const mesecBroj = Number(mesec.slice(5, 7));
    e2eDb("create-notification-rok-poreza", { godina, mesec: mesecBroj });

    await page.goto(`/kalendar?mesec=${mesec}&pogled=mesec`);
    await page.getByRole("button", { name: "Obaveštenja" }).click();
    const panel = page.getByRole("dialog", { name: "Obaveštenja" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Nema novih obaveštenja.")).toBeVisible();
  });

  // Ispravka - isključenje preko STVARNOG UI toka (panel -> Sačuvaj), ne direktno u bazi: isključi "7 dana
  // ranije" preko panela, zatim potvrdi da generator baš taj podsetnik ne pravi na dan "7 dana ranije",
  // dok "3 dana ranije" (druga ponuda, ostala uključena) i dalje normalno nastaje.
  test("isključeno '7 dana ranije' preko panela - generator NE pravi taj podsetnik, 'tri_dana' i dalje radi", async ({
    page,
  }) => {
    e2eDb("create-tax-decision", { godina: GODINA });

    await page.goto("/kalendar?pogled=mesec&podsetnici=1");
    const drawer = page.getByRole("dialog", { name: "Podsetnici" }).first();
    await drawer.getByRole("switch", { name: "7 dana ranije" }).click();
    await drawer.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(page.getByRole("dialog", { name: "Podsetnici" })).toHaveCount(0);
    expect(procitajPodsetnike().rokoviSedamDana).toBe(false);

    const rok = rokPoreza(`${GODINA}-01`);
    const danPre = (n: number) => {
      const d = new Date(rok);
      d.setDate(d.getDate() - n);
      return d;
    };
    e2eDb("azuriraj-podsetnike", { danasIso: danPre(7).toISOString() });
    e2eDb("azuriraj-podsetnike", { danasIso: danPre(3).toISOString() });

    await page.goto(`/kalendar?mesec=${GODINA}-01&pogled=mesec`);
    await page.getByRole("button", { name: "Obaveštenja" }).click();
    const panel = page.getByRole("dialog", { name: "Obaveštenja" });
    await expect(panel.getByText("Rok za akontaciju je za 3 dana")).toBeVisible();
    await expect(panel.getByText("Rok za akontaciju je za 7 dana")).toHaveCount(0);
  });
});

for (const tema of ["light", "dark"] as const) {
  for (const sirina of [
    { naziv: "desktop", width: 1440, height: 1010 },
    { naziv: "telefon", width: 365, height: 1010 },
  ] as const) {
    test(`${tema}/${sirina.naziv}: panel Podsetnici otvoren, bez horizontalnog skrola`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina.width, height: sirina.height });
      await page.goto("/kalendar?pogled=mesec&podsetnici=1");
      await expect(page.getByRole("dialog", { name: "Podsetnici" }).first()).toBeVisible();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });

    // Ispravka (screenshot zahtev) - telefon sa ZATVORENIM panelom, da se vidi dugme "Dodaj" u kartici
    // Podsetnici (uskladi sa okvirima - ranije dugme "Podsetnici" u zaglavlju, sad uklonjeno).
    if (sirina.naziv === "telefon") {
      test(`${tema}/telefon: zatvoren panel - dugme 'Dodaj' u kartici Podsetnici, bez horizontalnog skrola`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: tema });
        await page.setViewportSize({ width: sirina.width, height: sirina.height });
        await page.goto("/kalendar?pogled=mesec");
        await expect(page.getByTestId("kalendar-telefon").getByRole("link", { name: "Dodaj", exact: true })).toBeVisible();

        const { skrol, klijent } = await page.evaluate(() => ({
          skrol: document.documentElement.scrollWidth,
          klijent: document.documentElement.clientWidth,
        }));
        expect(skrol).toBeLessThanOrEqual(klijent + 1);
      });
    }
  }
}
