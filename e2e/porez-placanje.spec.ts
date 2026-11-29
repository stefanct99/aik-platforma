// Plaćanje za mesec (Korak 10c-2, frejm Pay1/Pay2/PhPay1/PhPay2, BEZ QR-a) - ulaz sa "Plati", kartice sa
// i bez računa/poziva na broj ("Dodaj podatke"), označi/poništi plaćeno (desktop dugmad i telefon
// pilula), traka napretka, prelazak "Sledeća uplata" na sledeći mesec posle 4. plaćene, kopiranje u
// clipboard, 375px bez horizontalnog skrola (obe teme), vizuelne provere 1280-2560 (obe teme).
import { test, expect, type Locator, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { nazivMesecaUsluge, sledeciMeseciZaPlacanje } from "../src/lib/porez-rokovi";

test.describe.configure({ mode: "serial" });

const GODINA = new Date().getFullYear();

// Isti mesec koji bi "Plati" na /porez dao DANAS (ništa nije plaćeno u trenutku kad se ovo pozove) -
// isti obrazac kao e2e/porez-pregled.spec.ts (uvozi čiste funkcije direktno, nema drugog pouzdanog
// načina da se zna OČEKIVANI mesec bez dupliranja logike praznika/radnih dana).
function sledeciMesec(): string {
  return sledeciMeseciZaPlacanje(new Date(), () => false, 1)[0];
}

function kartica(page: Page, naziv: string): Locator {
  // Suffiks "__kartica" (ne obično [class*="kartica"]) - CSS modul ima i .karticaZaglavlje/.karticaNaziv,
  // koji TAKOĐE sadrže "kartica" kao podniz; suffiks tačno pogađa SAMO .kartica (spoljna kartica stavke).
  return page.locator('[class$="__kartica"]', { hasText: naziv });
}
function pilula(red: Locator): Locator {
  return red.locator('button[class*="pilulaDodirljiva"]');
}
function dugmeOznaciPlaceno(red: Locator): Locator {
  return red.locator('button[class*="dugmeOznaciPlaceno"]');
}

test.beforeAll(() => {
  e2eDb("delete-tax-decisions");
});
test.afterAll(() => {
  e2eDb("delete-tax-decisions");
});

test("ulaz sa 'Plati' na /porez vodi na ekran plaćanja za taj mesec", async ({ page }) => {
  e2eDb("create-tax-decision", { godina: GODINA });
  const mesec = sledeciMesec();

  await page.goto("/porez");
  await page.getByRole("link", { name: "Plati" }).click();
  await expect(page).toHaveURL(new RegExp(`/porez/placanje/${mesec}$`));
  await expect(
    page.getByRole("heading", { name: `Plaćanje za ${nazivMesecaUsluge(mesec)}` }),
  ).toBeVisible();

  e2eDb("delete-tax-decisions");
});

test.describe("ekran plaćanja (rešenje sa mešovitim računom/pozivom na broj)", () => {
  let mesec: string;

  test.beforeAll(() => {
    e2eDb("create-tax-decision-sa-kontaktom", { godina: GODINA });
    mesec = sledeciMesec();
  });
  test.afterAll(() => {
    e2eDb("delete-tax-decisions");
  });

  test("kartica SA podacima prikazuje račun/poziv i 'Kopiraj podatke'; kopiranje puni clipboard", async ({
    page,
  }) => {
    await page.goto(`/porez/placanje/${mesec}`);
    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    await expect(porez.getByText("840-711122843-47")).toBeVisible();
    await expect(porez.getByText("97 11-2026-0481")).toBeVisible();

    const dugmeKopiraj = porez.getByRole("button", { name: "Kopiraj podatke" });
    await expect(dugmeKopiraj).toBeVisible();
    await dugmeKopiraj.click();
    // "Kopirano" postoji DVA PUTA u DOM-u (pun i kratak tekst dugmeta, CSS bira koji se vidi na kojoj
    // širini - isti obrazac kao PorezPregled.module.css .dodajNovoPuniTekst/.dodajNovoKratakTekst),
    // zato .first() - ne dvosmisleno, oba su "Kopirano" u ISTOM dugmetu.
    await expect(porez.getByText("Kopirano").first()).toBeVisible();

    const sadrzajKlipborda = await page.evaluate(() => navigator.clipboard.readText());
    expect(sadrzajKlipborda).toContain("97 11-2026-0481");
  });

  test("kartica BEZ podataka prikazuje 'Dodaj podatke' (ne 'Kopiraj'), link vodi na /porez/unos", async ({
    page,
  }) => {
    await page.goto(`/porez/placanje/${mesec}`);
    const pio = kartica(page, "PIO za radni staž");
    await expect(pio.getByRole("button", { name: "Kopiraj podatke" })).toHaveCount(0);
    const dodajPodatke = pio.getByRole("link", { name: "Dodaj podatke" });
    await expect(dodajPodatke).toBeVisible();
    await dodajPodatke.click();
    await expect(page).toHaveURL(/\/porez\/unos$/);
  });

  test("IPS QR (Korak 10c-3): prikazan za stavku SA računom/pozivom, 'Dolazi uskoro' za stavku BEZ njih", async ({
    page,
  }) => {
    await page.goto(`/porez/placanje/${mesec}`);

    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    const qrSlika = porez.getByRole("img", { name: /IPS QR kod za uplatu/ });
    await expect(qrSlika).toBeVisible();
    const src = await qrSlika.getAttribute("src");
    expect(src).toMatch(/^data:image\/png;base64,/);
    await expect(porez.getByText("Dolazi uskoro")).toHaveCount(0);

    const pio = kartica(page, "PIO za radni staž");
    await expect(pio.getByRole("img", { name: /IPS QR kod za uplatu/ })).toHaveCount(0);
    await expect(pio.getByText("Dolazi uskoro")).toBeVisible();

    // "Sačuvaj QR" je SAMO za telefon (sledeći test) - na ovoj (podrazumevanoj, desktop) širini ne postoji.
    await expect(porez.getByRole("button", { name: "Sačuvaj QR" })).toHaveCount(0);
  });

  test("375px: dugme 'Sačuvaj QR' postoji SAMO za stavku sa QR-om, preuzima PNG istog payload-a", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 1200 });
    await page.goto(`/porez/placanje/${mesec}`);

    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    const dugmeSacuvaj = porez.getByRole("button", { name: "Sačuvaj QR" });
    await expect(dugmeSacuvaj).toBeVisible();

    const pio = kartica(page, "PIO za radni staž");
    await expect(pio.getByRole("button", { name: "Sačuvaj QR" })).toHaveCount(0);

    const [download] = await Promise.all([page.waitForEvent("download"), dugmeSacuvaj.click()]);
    expect(download.suggestedFilename()).toBe(`ips-qr-porez-${mesec}.png`);
  });

  test("mesto QR-a prikazuje 'Dolazi uskoro' za stavku bez podataka", async ({ page }) => {
    await page.goto(`/porez/placanje/${mesec}`);
    await expect(page.getByText("Dolazi uskoro").first()).toBeVisible();
  });

  test("'Označi kao plaćeno'/'Poništi' (desktop dugmad) menjaju pilulu i traku napretka", async ({
    page,
  }) => {
    await page.goto(`/porez/placanje/${mesec}`);
    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    await expect(page.getByText(/^Plaćeno \d od 4 uplate$/)).toHaveCount(0);

    await dugmeOznaciPlaceno(porez).click();
    await expect(page.getByText("Plaćeno 1 od 4 uplate")).toBeVisible();
    await expect(pilula(porez)).toHaveText(/Plaćeno/);

    await dugmeOznaciPlaceno(porez).click(); // isto dugme, sad piše "Poništi"
    await expect(page.getByText(/^Plaćeno \d od 4 uplate$/)).toHaveCount(0);
    await expect(pilula(porez)).toHaveText("Neplaćeno");
  });

  test("375px: pilula je jedina kontrola (dugme 'Označi kao plaćeno' sakriveno), i dalje menja status", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 1200 });
    await page.goto(`/porez/placanje/${mesec}`);
    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    await expect(dugmeOznaciPlaceno(porez)).toBeHidden();

    await pilula(porez).click();
    await expect(page.getByText("Plaćeno 1 od 4 uplate")).toBeVisible();
    await pilula(porez).click(); // vrati na neplaćeno za sledeći test
    await expect(page.getByText(/^Plaćeno \d od 4 uplate$/)).toHaveCount(0);
  });

  test("posle 4. plaćene stavke, ekran OSTAJE otvoren (Korak 10c-2 popravka) i /porez prelazi na sledeći mesec", async ({
    page,
  }) => {
    const mesecBroj = Number(mesec.slice(5, 7));
    e2eDb("mark-tax-obligations-paid", {
      godina: GODINA,
      mesec: mesecBroj,
      vrste: ["pio", "zdravstveno", "nezaposlenost"],
    });

    await page.goto(`/porez/placanje/${mesec}`);
    await dugmeOznaciPlaceno(kartica(page, "Porez na prihod od samostalne delatnosti")).click();

    // Mesec je sad plaćen u celini, ALI ekran ostaje otvoren (ne 'porez' redirect) - mora moći da se
    // poništi pogrešno označena uplata direktno odavde (zadatak, popravka).
    await expect(page).toHaveURL(new RegExp(`/porez/placanje/${mesec}$`));
    await expect(page.getByText("Plaćeno 4 od 4 uplate")).toBeVisible();
    await expect(
      kartica(page, "Porez na prihod od samostalne delatnosti").getByText("Neplaćeno"),
    ).toHaveCount(0);

    // /porez (posebna navigacija) i dalje ispravno prelazi na sledeći mesec.
    await page.goto("/porez");
    const sledeciKljuc = sledeciMeseciZaPlacanje(new Date(), (k) => k === mesec, 1)[0];
    // Isti naziv meseca se javlja i u "Sledeća uplata" i kao prvi red u "Rokovi" (zadatak/frejm PorH) -
    // .first() dovoljno, ovde se proverava da se PRIKAZUJE, ne na kojem od ta dva mesta.
    await expect(
      page.getByText(`Akontacija za ${nazivMesecaUsluge(sledeciKljuc)}`).first(),
    ).toBeVisible();
  });

  test("poništi jednu stavku iz meseca koji je VEĆ U CELINI PLAĆEN - ekran radi, /porez se vraća na taj mesec", async ({
    page,
  }) => {
    // Oslanja se na stanje koje je OSTAVIO prethodni test (serial mode, isti opisni blok) - "mesec" je
    // već plaćen u celini (4/4) na kraju tog testa. Ponovno markiranje ovde bi palo na jedinstvenom
    // (obligationId, year, month) paru.

    // Otvaranje rute DIREKTNO (ne klikom na "Plati" - zadatak eksplicitno kaže da za sada nema novog
    // ulaza na ovaj ekran za već plaćen mesec) - mora da radi, ne sme da preusmeri na /porez.
    await page.goto(`/porez/placanje/${mesec}`);
    await expect(page).toHaveURL(new RegExp(`/porez/placanje/${mesec}$`));
    await expect(page.getByText("Plaćeno 4 od 4 uplate")).toBeVisible();

    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    await expect(dugmeOznaciPlaceno(porez)).toHaveText("Poništi");
    await dugmeOznaciPlaceno(porez).click();

    await expect(page.getByText("Plaćeno 3 od 4 uplate")).toBeVisible();
    await expect(pilula(porez)).toHaveText("Neplaćeno");

    // /porez opet prikazuje OVAJ mesec kao "Sledeća uplata" (nije više u celini plaćen, a najraniji je).
    await page.goto("/porez");
    await expect(page.getByText(`Akontacija za ${nazivMesecaUsluge(mesec)}`).first()).toBeVisible();
  });
});

test.describe("poziv na broj dugačak (Korak 10c-4) - telefon, blok podataka ispod QR-a", () => {
  let mesec: string;

  test.beforeAll(() => {
    e2eDb("create-tax-decision-dug-poziv", { godina: GODINA });
    mesec = sledeciMesec();
  });
  test.afterAll(() => {
    e2eDb("delete-tax-decisions");
  });

  test("375px: poziv na broj (dugačak) stoji u JEDNOM redu, bez horizontalnog skrola stranice", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 1400 });
    await page.goto(`/porez/placanje/${mesec}`);

    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    const vrednostPoziva = porez.getByText("97 2322690000007108682");
    await expect(vrednostPoziva).toBeVisible();

    const rezultat = await page.evaluate(() => {
      const el = Array.from(document.querySelectorAll("span")).find((s) =>
        s.textContent?.trim() === "97 2322690000007108682",
      )!;
      const r = el.getBoundingClientRect();
      return {
        visinaVrednosti: r.height,
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      };
    });

    // Jedan red teksta na 0.875rem (font-size iz .detaljVrednost) je ~18px visok - dva reda bi bila
    // preko 30px. Granica 24px pouzdano razlikuje "jedan red" od "slomljeno u dva".
    expect(rezultat.visinaVrednosti).toBeLessThan(24);
    expect(rezultat.skrol).toBeLessThanOrEqual(rezultat.klijent + 1);
  });

  test("1280px (desktop): raspored nepromenjen - QR i blok podataka i dalje jedno pored drugog", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/porez/placanje/${mesec}`);

    const porez = kartica(page, "Porez na prihod od samostalne delatnosti");
    const redDetalja = porez.locator('[class*="redDetalja"]');
    const flexDirection = await redDetalja.evaluate((el) => getComputedStyle(el).flexDirection);
    expect(flexDirection).toBe("row");
  });
});

test.describe("tab 'Trajni nalog u banci' (Korak 10d-1)", () => {
  let mesec: string;

  test.beforeAll(() => {
    e2eDb("create-tax-decision-sa-kontaktom", { godina: GODINA });
    mesec = sledeciMesec();
  });
  test.afterAll(() => {
    e2eDb("delete-tax-decisions");
  });

  test("prikazuje sve četiri stavke i red 'Primalac', 'Dodaj podatke' kad nedostaje, kopiranje po polju radi", async ({
    page,
  }) => {
    await page.goto(`/porez/placanje/${mesec}`);
    await page.getByRole("button", { name: "Trajni nalog u banci" }).click();

    await expect(
      page.getByText("Podesi jednom, do sledećeg rešenja ne moraš da brineš o uplatama."),
    ).toBeVisible();

    const podaciKartica = page.locator('[class*="trajniPodaciKartica"]');
    await expect(podaciKartica.getByText("Primalac")).toBeVisible();
    await expect(podaciKartica.getByText("Poreska uprava Republike Srbije")).toBeVisible();
    await expect(podaciKartica.getByText("Porez na prihod od samostalne delatnosti")).toBeVisible();
    await expect(podaciKartica.getByText("PIO za radni staž")).toBeVisible();
    await expect(podaciKartica.getByText("Zdravstveno osiguranje")).toBeVisible();
    await expect(
      podaciKartica.getByText("Osiguranje za slučaj nezaposlenosti"),
    ).toBeVisible();

    // PIO nema račun/poziv u ovom rešenju (e2eDb "create-tax-decision-sa-kontaktom") - "Dodaj podatke",
    // ne "Račun"/"Poziv na broj", isto kao na tabu "Skeniraj QR kod".
    const pioBlok = podaciKartica.locator('[class*="trajniStavka"]', { hasText: "PIO za radni staž" });
    await expect(pioBlok.getByRole("link", { name: "Dodaj podatke" })).toBeVisible();
    await expect(pioBlok.getByText("Poziv na broj")).toHaveCount(0);

    // Kopiranje PO POLJU (zadatak) - dugme uz "Poziv na broj" stavke "Porez" kopira TAČNO tu vrednost
    // (format kao na ekranu), ne kombinovano račun+poziv kao KopirajDugme na tabu "Skeniraj QR kod".
    const porezBlok = podaciKartica.locator('[class*="trajniStavka"]', {
      hasText: "Porez na prihod od samostalne delatnosti",
    });
    const pozivRed = porezBlok.locator('[class*="trajniPolje"]', { hasText: "Poziv na broj" });
    await pozivRed.locator('button[class*="kopirajPolje"]').click();
    const sadrzajKlipborda = await page.evaluate(() => navigator.clipboard.readText());
    expect(sadrzajKlipborda).toBe("97 11-2026-0481");
  });

  test("klik na 'Podesio sam trajne naloge' menja dugme u 'Podešeno' i /porez karticu u 'Automatski iz banke' bez dugmeta 'Plati'", async ({
    page,
  }) => {
    await page.goto(`/porez/placanje/${mesec}`);
    await page.getByRole("button", { name: "Trajni nalog u banci" }).click();

    await page.getByRole("button", { name: "Podesio sam trajne naloge" }).click();
    await expect(page.getByRole("button", { name: "Podešeno" })).toBeDisabled();

    await page.goto("/porez");
    await expect(page.getByText("Automatski iz banke")).toBeVisible();
    await expect(page.getByRole("link", { name: "Plati" })).toHaveCount(0);
  });

  test("375px: tab 'Trajni nalog' bez horizontalnog skrola, dugmad puna širina i 44px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 1600 });
    await page.goto(`/porez/placanje/${mesec}`);
    await page.getByRole("button", { name: "Trajni nalog" }).click();

    const { skrol, klijent } = await page.evaluate(() => ({
      skrol: document.documentElement.scrollWidth,
      klijent: document.documentElement.clientWidth,
    }));
    expect(skrol).toBeLessThanOrEqual(klijent + 1);

    // Prethodni test (serial mode) je već kliknuo "Podesio sam trajne naloge" - dugme ovde prikazuje
    // "Podešeno", i dalje 44px i puna širina (isto dugme, samo drugo stanje).
    const dugme = page.getByRole("button", { name: "Podešeno" });
    const kutija = await dugme.boundingBox();
    expect(kutija!.height).toBeCloseTo(44, 0);
    expect(kutija!.width).toBeGreaterThan(300); // "puna širina" kartice na 375px, ne uska dugmad
  });

  for (const tema of ["light", "dark"] as const) {
    test(`${tema}/375px: dugmad kopiraj po polju - dodirna zona min 44px širine, bez preklapanja, klik van ikone kopira (Korak 10d-2)`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: 375, height: 1600 });
      await page.goto(`/porez/placanje/${mesec}`);
      await page.getByRole("button", { name: "Trajni nalog" }).click();

      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);

      // Stvarna dodirna zona = vidljivo dugme (16x16) prošireno nevidljivim ::after (isti obrazac kao
      // .pilulaDodirljiva, Korak 10c-2b) - računa se iz computed style, ne pretpostavlja.
      const zone = await page.evaluate(() => {
        function hitBox(btn: Element) {
          const r = btn.getBoundingClientRect();
          const after = getComputedStyle(btn, "::after");
          return {
            top: r.top - Math.abs(parseFloat(after.top)),
            bottom: r.bottom + Math.abs(parseFloat(after.bottom)),
            left: r.left - Math.abs(parseFloat(after.left)),
            right: r.right + Math.abs(parseFloat(after.right)),
          };
        }
        return Array.from(document.querySelectorAll('button[class*="kopirajPolje"]')).map(hitBox);
      });

      expect(zone.length).toBeGreaterThanOrEqual(2); // "Porez" ima i Račun i Poziv na broj
      for (const z of zone) {
        expect(z.right - z.left).toBeGreaterThanOrEqual(44);
      }
      // Nijedan par proširenih zona se ne preklapa (ni susedna dugmad iste stavke, ni bilo koji drugi par).
      for (let i = 0; i < zone.length; i++) {
        for (let j = i + 1; j < zone.length; j++) {
          const a = zone[i];
          const b = zone[j];
          const preklapaVertikalno = a.top < b.bottom && b.top < a.bottom;
          const preklapaHorizontalno = a.left < b.right && b.left < a.right;
          expect(preklapaVertikalno && preklapaHorizontalno).toBe(false);
        }
      }

      // Klik VAN vidljive ikone (10px desno od nje), i dalje unutar proširene zone - stvarno kopira
      // TAČNO vrednost poziva na broj (format kao na ekranu), ne nešto drugo.
      const porezBlok = page.locator('[class*="trajniStavka"]', {
        hasText: "Porez na prihod od samostalne delatnosti",
      });
      const pozivDugme = porezBlok
        .locator('[class*="trajniPolje"]', { hasText: "Poziv na broj" })
        .locator('button[class*="kopirajPolje"]');
      const kutijaDugmeta = await pozivDugme.boundingBox();
      await page.mouse.click(
        kutijaDugmeta!.x + kutijaDugmeta!.width + 10,
        kutijaDugmeta!.y + kutijaDugmeta!.height / 2,
      );
      const sadrzajKlipborda = await page.evaluate(() => navigator.clipboard.readText());
      expect(sadrzajKlipborda).toBe("97 11-2026-0481");
    });
  }
});

test.describe("responsivnost i vizuelne provere (sveže rešenje, ništa plaćeno)", () => {
  let mesec: string;

  test.beforeAll(() => {
    e2eDb("create-tax-decision-sa-kontaktom", { godina: GODINA });
    mesec = sledeciMesec();
  });
  test.afterAll(() => {
    e2eDb("delete-tax-decisions");
  });

  for (const tema of ["light", "dark"] as const) {
    test(`${tema}/375px: bez horizontalnog skrola stranice`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: 375, height: 1400 });
      await page.goto(`/porez/placanje/${mesec}`);
      const { skrol, klijent } = await page.evaluate(() => ({
        skrol: document.documentElement.scrollWidth,
        klijent: document.documentElement.clientWidth,
      }));
      expect(skrol).toBeLessThanOrEqual(klijent + 1);
    });
  }

  test("375px: 'Ukupno za' poravnato uz levu ivicu iznosa; dodirni cilj pilule min 44px bez preklapanja (Korak 10c-2b)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 1200 });
    await page.goto(`/porez/placanje/${mesec}`);

    const rezultat = await page.evaluate(() => {
      const labela = document.querySelector<HTMLElement>('[class*="ukupnoLabela"]')!;
      const iznos = document.querySelector<HTMLElement>('[class*="ukupnoIznos"]')!;
      const poravnanje = Math.abs(
        labela.getBoundingClientRect().left - iznos.getBoundingClientRect().left,
      );

      const pilule = Array.from(
        document.querySelectorAll<HTMLElement>('button[class*="pilulaDodirljiva"]'),
      );
      const dodir = pilule.map((p) => {
        const r = p.getBoundingClientRect();
        const posle = getComputedStyle(p, "::after");
        const gore = r.top + parseFloat(posle.top);
        const dole = r.bottom - parseFloat(posle.bottom);
        const kartica = p.closest('[class$="__kartica"]')!;
        const karticaTop = kartica.getBoundingClientRect().top;
        const redDetalja = kartica.querySelector<HTMLElement>('[class*="redDetalja"]')!;
        const redDetaljaTop = redDetalja.getBoundingClientRect().top;
        return {
          visina: dole - gore,
          preklapaGore: gore < karticaTop,
          preklapaDole: dole > redDetaljaTop,
        };
      });

      return { poravnanje, dodir };
    });

    // Labela i iznos u istoj vertikali (popravka #1) - tolerancija 1px za zaokruživanje.
    expect(rezultat.poravnanje).toBeLessThanOrEqual(1);
    // Dodirni cilj svake pilule bar 44px visok, bez preklapanja sa ivicom kartice iznad ili
    // redom sa iznosom/računom ispod (popravka #2 - nevidljivo prošireno ::after).
    expect(rezultat.dodir.length).toBeGreaterThan(0);
    for (const d of rezultat.dodir) {
      expect(d.visina).toBeGreaterThanOrEqual(44);
      expect(d.preklapaGore).toBe(false);
      expect(d.preklapaDole).toBe(false);
    }
  });

  const SIRINE = [1280, 1440, 1920, 2560];
  for (const tema of ["light", "dark"] as const) {
    for (const sirina of SIRINE) {
      test(`${tema}/${sirina}px: bez horizontalnog skrola, bez elemenata van ekrana`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: tema });
        await page.setViewportSize({ width: sirina, height: 900 });
        await page.goto(`/porez/placanje/${mesec}`);
        const rezultat = await page.evaluate(() => {
          const sirinaProzora = document.documentElement.clientWidth;
          const problemi: string[] = [];
          document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
            if (el.tagName === "NEXTJS-PORTAL" || el.closest("nextjs-portal")) return;
            const stil = getComputedStyle(el);
            if (el.offsetParent === null && stil.position !== "fixed") return;
            if (stil.display === "none" || stil.visibility === "hidden") return;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return;
            if (r.right > sirinaProzora + 1) {
              problemi.push(`${el.tagName}.${String(el.className).slice(0, 50)}`);
            }
          });
          return {
            skrol: document.documentElement.scrollWidth,
            klijent: document.documentElement.clientWidth,
            problemi: problemi.slice(0, 5),
          };
        });
        expect(rezultat.skrol, `elementi van ekrana: ${rezultat.problemi.join(", ")}`).toBeLessThanOrEqual(
          rezultat.klijent + 1,
        );
        expect(rezultat.problemi).toEqual([]);
      });
    }
  }
});
