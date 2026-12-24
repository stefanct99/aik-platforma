// Glavni ekran "Porez i rokovi" (Korak 10b-2, frejm PorH/PhPorH) - prazno stanje, stanje sa rešenjem
// (sledeća uplata/ukupno/rokovi tačni prema porez-rokovi.ts), "Dodaj novo rešenje" ka /porez/unos
// popunjen, "Plati" vodi na ekran plaćanja (Korak 10c-2), nema kartice "Trajni nalozi" niti dugmeta
// "Pogledaj" (nema fajla), bez horizontalnog skrola na 375px (obe teme). Rok/nazivi meseci su DINAMIČNI
// (zavise od stvarnog "danas"
// kad se paket pokrene) - zato ovaj fajl uvozi iste čiste funkcije iz porez-rokovi.ts (relativna putanja,
// ne "@/lib" alias - ovaj paket testova inače ne uvozi src/lib direktno, ali ovde nema druge pouzdane
// opcije za računanje OČEKIVANOG roka/naziva meseca bez dupliranja logike praznika/radnih dana).
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import {
  jeRokProsao,
  nazivMesecaUsluge,
  rokPoreza,
  sledeciMeseciZaPlacanje,
  tekstKasnjenjaRoka,
} from "../src/lib/porez-rokovi";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();
// Isti iznosi kao e2e/porez-unos.spec.ts "uspešno čuvanje" - ukupno 22.929,60 din, isti broj kao primer
// u samom frejmu PorH/PhPorH (scripts/e2e-db.ts "create-tax-decision").
const UKUPNO_TEKST = "22.929,60 din";

test.beforeAll(() => {
  e2eDb("delete-tax-decisions");
});
test.afterAll(() => {
  e2eDb("delete-tax-decisions");
});

test("prazno stanje: nema rešenja za tekuću godinu", async ({ page }) => {
  await page.goto("/porez");
  await expect(page.getByRole("heading", { name: "Porez i rokovi" })).toBeVisible();
  await expect(page.getByText("Dodaj rešenje Poreske uprave")).toBeVisible();
  await expect(page.getByText("Bez rešenja ne mogu da računam iznose ni rokove.")).toBeVisible();

  // Korak 10e-1: "Dodaj rešenje" sad vodi na upload (/porez/dodaj-resenje), ne direktno na ručni unos -
  // ručni unos je od sada SPOREDAN link UNUTAR tog ekrana (videti e2e/porez-dodaj-resenje.spec.ts).
  const dugme = page.getByRole("link", { name: "Dodaj rešenje" });
  await expect(dugme).toBeVisible();
  await dugme.click();
  await expect(page).toHaveURL(/\/porez\/dodaj-resenje$/);
});

test.describe("sa rešenjem (E2E Probna Firma, tekuća godina)", () => {
  test.beforeAll(() => {
    e2eDb("create-tax-decision", { godina: GODINA });
  });
  test.afterAll(() => {
    e2eDb("delete-tax-decisions");
  });

  function karticaSledecaUplata(page: Page) {
    return page.locator('[class*="sledecaUplata"]');
  }
  function karticaMesecneObaveze(page: Page) {
    return page.locator('[class*="mesecneObaveze"]');
  }
  function karticaRokovi(page: Page) {
    return page.locator('[class*="rokovi"]');
  }

  test("Sledeća uplata, Mesečne obaveze i Rokovi prikazuju tačne vrednosti iz porez-rokovi.ts", async ({
    page,
  }) => {
    await page.goto("/porez");

    const danas = new Date();
    const [kljuc1, kljuc2, kljuc3] = sledeciMeseciZaPlacanje(danas, () => false, 3);
    const rok1 = rokPoreza(kljuc1);
    const naziv1 = nazivMesecaUsluge(kljuc1);
    const naziv2 = nazivMesecaUsluge(kljuc2);
    const naziv3 = nazivMesecaUsluge(kljuc3);

    // Sledeća uplata
    const sledeca = karticaSledecaUplata(page);
    await expect(sledeca.getByText(`Akontacija za ${naziv1}`)).toBeVisible();
    await expect(sledeca.getByText(UKUPNO_TEKST)).toBeVisible();
    // Pilula zavisi od STVARNOG "danas" (Korak 10b-3) - "Kasni"/"Treba platiti" se posebno i determinističi
    // proveravaju ispod (testovi "pilula..."); ovde samo potvrda da je TAČNO JEDNA od te dve prisutna.
    await expect(sledeca.getByText(jeRokProsao(danas, rok1) ? "Kasni" : "Treba platiti")).toBeVisible();
    const napomena = tekstKasnjenjaRoka(rok1);
    if (napomena) {
      await expect(page.getByText(napomena)).toBeVisible();
    }

    // Mesečne obaveze - kraći prikazni nazivi (zadatak "uskladi sa okvirima" tačka 3, frejm Prz1/Prz2) -
    // "Iz rešenja za {godina}." pilula iz zaglavlja je uklonjena istim zadatkom (frejm je nema, videti
    // izveštaj).
    const obaveze = karticaMesecneObaveze(page);
    await expect(obaveze.getByText("Porez na prihod", { exact: true })).toBeVisible();
    await expect(obaveze.getByText("4.950,00 din")).toBeVisible();
    await expect(obaveze.getByText("PIO doprinos")).toBeVisible();
    await expect(obaveze.getByText("12.311,28 din")).toBeVisible();
    await expect(obaveze.getByText("Zdravstveno osiguranje")).toBeVisible();
    await expect(obaveze.getByText("5.283,59 din")).toBeVisible();
    await expect(obaveze.getByText("Osiguranje za slučaj nezaposlenosti")).toBeVisible();
    await expect(obaveze.getByText("384,73 din")).toBeVisible();
    await expect(obaveze.getByText("Ukupno mesečno")).toBeVisible();
    await expect(obaveze.getByText(UKUPNO_TEKST)).toBeVisible();

    // Rokovi - sva tri naredna meseca, istim redosledom kao sledeciMeseciZaPlacanje.
    const rokovi = karticaRokovi(page);
    await expect(rokovi.getByText(`Akontacija za ${naziv1}`)).toBeVisible();
    await expect(rokovi.getByText(`Akontacija za ${naziv2}`)).toBeVisible();
    await expect(rokovi.getByText(`Akontacija za ${naziv3}`)).toBeVisible();
    await expect(rokovi.getByText(UKUPNO_TEKST).first()).toBeVisible();
  });

  test("'Dodaj novo rešenje' vodi na /porez/unos, popunjen postojećim vrednostima", async ({
    page,
  }) => {
    await page.goto("/porez");
    await page.getByRole("link", { name: "Dodaj novo rešenje" }).click();
    await expect(page).toHaveURL(/\/porez\/unos$/);
    await expect(
      page.getByRole("textbox", { name: "Porez na prihod od samostalne delatnosti" }),
    ).toHaveValue("4.950,00");
    await expect(page.getByRole("textbox", { name: "PIO za radni staž" })).toHaveValue("12.311,28");
  });

  test("'Plati' vodi na ekran plaćanja za tu uplatu (Korak 10c-2)", async ({ page }) => {
    await page.goto("/porez");
    const [kljuc] = sledeciMeseciZaPlacanje(new Date(), () => false, 1);
    await expect(page.getByRole("link", { name: "Plati" })).toHaveAttribute(
      "href",
      `/porez/placanje/${kljuc}`,
    );
  });

  test("nema kartice 'Trajni nalozi' niti dugmeta 'Pogledaj' (rešenje je uneto ručno, bez fajla)", async ({
    page,
  }) => {
    await page.goto("/porez");
    // "Trajni nalozi" POSTOJI kao običan (neinteraktivan) tekst u zaglavlju "Sledeća uplata" (frejm PorH
    // na desktopu ga tako prikazuje) - ono što zadatak traži da NE postoji je SOPSTVENA kartica/ruta za
    // trajne naloge (ne postoji još) i "Pogledaj" dugme (nema fajla za pregled).
    await expect(page.getByRole("link", { name: "Trajni nalozi" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Trajni nalozi" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pogledaj" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pogledaj" })).toHaveCount(0);
  });

  test("pilula 'Kasni' kad je rok sledeće uplate već prošao (isti stil kao lista faktura)", async ({
    page,
  }) => {
    // Oslanja se na to da je "danas" (stvarno, server-sko) VEĆ prošlo rok tekućeg meseca - isti obrazac
    // kao postojeći e2e/obrisi-prihod.spec.ts (datum "2026-11-05" tamo), ne postoji mehanizam u ovoj
    // aplikaciji za zadavanje lažnog "danas" u testovima. Ako se paket pokrene PRE roka tekućeg meseca,
    // ovaj test treba ažurirati (ili sačekati "mark-tax-month-paid" ispod, koji NE zavisi od toga).
    const danas = new Date();
    const [kljuc1] = sledeciMeseciZaPlacanje(danas, () => false, 1);
    const rok1 = rokPoreza(kljuc1);
    test.skip(!jeRokProsao(danas, rok1), "rok tekućeg meseca još nije prošao (proveri 'Treba platiti' test ispod)");

    await page.goto("/porez");
    const sledeca = karticaSledecaUplata(page);
    await expect(sledeca.getByText("Kasni", { exact: true })).toBeVisible();
    await expect(sledeca.getByText("Treba platiti")).toHaveCount(0);
    // Pozadina/obrub kartice i dugme "Plati" se NE menjaju (zadatak) - i dalje žućkasta "due" kartica,
    // "Plati" i dalje vodi na isti (kasni) mesec (Korak 10c-2).
    await expect(page.getByRole("link", { name: "Plati" })).toHaveAttribute(
      "href",
      `/porez/placanje/${kljuc1}`,
    );
  });

  test("pilula 'Treba platiti' kad je rok sledeće uplate u budućnosti (tekući mesec markiran plaćenim)", async ({
    page,
  }) => {
    // Determinističko (ne zavisi od toga kog dana se paket pokreće): markira SVE obaveze tekućeg meseca
    // kao plaćene, pa sledeciMeseciZaPlacanje preskače na SLEDEĆI mesec - njegov rok (sredina narednog
    // meseca) je UVEK u budućnosti u odnosu na "danas" unutar tekućeg meseca.
    const danas = new Date();
    e2eDb("mark-tax-month-paid", { godina: GODINA, mesec: danas.getMonth() + 1 });

    await page.goto("/porez");
    const sledeca = karticaSledecaUplata(page);
    await expect(sledeca.getByText("Treba platiti")).toBeVisible();
    await expect(sledeca.getByText("Kasni", { exact: true })).toHaveCount(0);
  });

  for (const tema of ["light", "dark"] as const) {
    test(`${tema}/375px: bez horizontalnog skrola stranice`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: 375, height: 900 });
      await page.goto("/porez");
      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });
  }
});

// Obaveštenje "Rešenje je stiglo mejlom" (Korak 10e-10) - vidi se SAMO kad firma ima bar jedan upload sa
// izvorom "mejl" i statusom "procitano" (čeka potvrdu). parsedResult je ovde POTPUN ("oba", sve 4 stavke)
// upisan DIREKTNO preko e2e-db (ne kroz pravo AI čitanje) - ekran provere ga samo ČITA (ucitajStanjeDodajResenje),
// ne čita ga preko lažnog servisa, zato nije potreban DB-override+reload trik iz drugih testova.
test.describe("Korak 10e-10: obaveštenje 'Rešenje je stiglo mejlom'", () => {
  const POTPUNO_MEJL = {
    godina: GODINA,
    pib: "123456789", // PIB "E2E Probna Firma" (scripts/e2e-seed.ts)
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

  test.afterEach(() => {
    e2eDb("delete-tax-document-uploads");
    e2eDb("delete-tax-decisions");
  });

  test("bez mejl uploada - obaveštenje se NE vidi", async ({ page }) => {
    await page.goto("/porez");
    await expect(page.getByText("Rešenje je stiglo mejlom")).toHaveCount(0);
  });

  test("mejl upload sa statusom 'procitano' - obaveštenje se vidi, dugme vodi na ekran provere", async ({
    page,
  }) => {
    e2eDb("create-tax-document-upload", {
      fileName: "mejl-resenje.pdf",
      izvor: "mejl",
      status: "procitano",
      parsedResult: POTPUNO_MEJL,
    });

    await page.goto("/porez");
    await expect(page.getByText("Rešenje je stiglo mejlom")).toBeVisible();
    await expect(
      page.getByText("Pročitao sam ga. Proveri iznose pa potvrdi, da ih uvedem u mesečne obaveze."),
    ).toBeVisible();

    await page.getByRole("link", { name: "Proveri i potvrdi" }).click();
    await expect(page).toHaveURL(/\/porez\/dodaj-resenje$/);
    await expect(page.getByRole("heading", { name: "Proveri šta sam pročitao" })).toBeVisible();
  });

  test("posle potvrde obaveštenje nestaje sa /porez", async ({ page }) => {
    e2eDb("create-tax-document-upload", {
      fileName: "mejl-resenje.pdf",
      izvor: "mejl",
      status: "procitano",
      parsedResult: POTPUNO_MEJL,
    });

    await page.goto("/porez");
    await page.getByRole("link", { name: "Proveri i potvrdi" }).click();
    await expect(page).toHaveURL(/\/porez\/dodaj-resenje$/);

    await page.getByRole("button", { name: "Sve je tačno, sačuvaj" }).click();
    // Korak 10e-11: ovo je PRVO rešenje firme (afterEach iznad briše sve posle svakog testa) - vodi na
    // "Sve je podešeno". Poenta OVOG testa je da obaveštenje nestane sa /porez, ne redirekt sâm - zato se
    // ovde eksplicitno ide na /porez.
    await expect(page).toHaveURL(/\/porez\/podeseno$/);
    await page.goto("/porez");
    await expect(page.getByText("Rešenje je stiglo mejlom")).toHaveCount(0);
  });

  for (const tema of ["light", "dark"] as const) {
    for (const sirina of [
      { naziv: "desktop", width: 1280, height: 900 },
      { naziv: "telefon", width: 375, height: 900 },
    ] as const) {
      test(`${tema}/${sirina.naziv}: dugme 'Proveri i potvrdi' je vidljivo`, async ({ page }) => {
        e2eDb("create-tax-document-upload", {
          fileName: "mejl-resenje.pdf",
          izvor: "mejl",
          status: "procitano",
          parsedResult: POTPUNO_MEJL,
        });

        await page.emulateMedia({ colorScheme: tema });
        await page.setViewportSize({ width: sirina.width, height: sirina.height });
        await page.goto("/porez");

        const dugme = page.getByRole("link", { name: "Proveri i potvrdi" });
        await expect(dugme).toBeVisible();
        const { skrol, klijent } = await page.evaluate(() => ({
          skrol: document.documentElement.scrollWidth,
          klijent: document.documentElement.clientWidth,
        }));
        expect(skrol).toBeLessThanOrEqual(klijent + 1);
      });
    }
  }
});
