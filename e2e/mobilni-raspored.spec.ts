// Mobilna popravka (Korak 10b-1 popravka, zadatak tačka 4) - širina 375px (telefon), obe teme: /knjiga-
// prihoda i /porez/unos nemaju horizontalni skrol stranice niti elemente koji izlaze van desne ivice
// ekrana, a na /porez/unos polje za iznos nikad ne preklapa naziv/opis stavke. Namerno ODVOJENO od
// e2e/visual.spec.ts (koji NIKAD ne obara test, samo beleži nalaze za Stefana da sam pregleda slike) -
// ovde je raspored na telefonu upravo ono što zadatak traži, pa su ovo prave provere (expect koji baca
// grešku na neuspeh).
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";

test.describe.configure({ mode: "serial" });

const TEME: ("light" | "dark")[] = ["light", "dark"];
// U opsegu padajućeg menija godina (današnja -2..+1, src/lib/prihodi.ts godinePrihoda) - ista 2024 koju
// već koristi e2e/izvoz-prihoda.spec.ts za sopstvene redove, bezbedno (serijsko izvršavanje fajlova,
// workers:1, ovaj fajl čisti svoje redove u afterAll pre nego što se pokrene sledeći fajl u paketu).
const GODINA = 2024;
const OPIS_DEVIZNI = "E2E mobilni raspored devizni";
const OPIS_DINARSKI = "E2E mobilni raspored dinarski";

let devizniId = "";
let dinarskiId = "";

test.beforeAll(() => {
  e2eDb("delete-tax-decisions");
  const devizni = e2eDb("create-manual-income", {
    datum: `${GODINA}-02-10T00:00:00.000Z`,
    valuta: "EUR",
    iznos: 100_000, // 1.000,00 €
    kurs: 117.2,
    iznosRsd: 11_720_000,
    kind: "devizni",
    opis: OPIS_DEVIZNI,
  });
  devizniId = devizni.id;
  const dinarski = e2eDb("create-manual-income", {
    datum: `${GODINA}-02-15T00:00:00.000Z`,
    valuta: "RSD",
    iznos: 500_000, // 5.000,00 din
    kind: "dinarski",
    opis: OPIS_DINARSKI,
  });
  dinarskiId = dinarski.id;
});

test.afterAll(() => {
  if (devizniId) e2eDb("delete-income", { id: devizniId });
  if (dinarskiId) e2eDb("delete-income", { id: dinarskiId });
  e2eDb("delete-tax-decisions");
});

// Ista logika kao e2e/visual.spec.ts (scrollWidth > clientWidth), plus provera da NIJEDAN vidljiv element
// (uključujući position:fixed, koji ima offsetParent=null po specifikaciji iako JESTE vidljiv) ne izlazi
// desno od ivice ekrana. "nextjs-portal" je Next.js dev-alat (prikazuje se SAMO u "next dev", koji e2e
// paket koristi - scripts/e2e-server.ts) - nije deo aplikacije, isključen iz provere (potvrđeno ručno u
// browseru: elementFromPoint na njemu vraća <nextjs-portal>, a stvarni raspored aplikacije ispod njega
// radi ispravno).
async function proveriBezPreliva(
  page: Page,
): Promise<{ skrol: boolean; vanEkrana: string[] }> {
  return page.evaluate(() => {
    const sirina = document.documentElement.clientWidth;
    const vanEkrana: string[] = [];
    document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
      if (el.tagName === "NEXTJS-PORTAL" || el.closest("nextjs-portal")) return;
      const stil = getComputedStyle(el);
      if (el.offsetParent === null && stil.position !== "fixed") return;
      if (stil.display === "none" || stil.visibility === "hidden") return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.right > sirina + 1) {
        vanEkrana.push(
          `${el.tagName}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)} (ekran=${sirina})`,
        );
      }
    });
    return {
      skrol: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      vanEkrana: vanEkrana.slice(0, 8),
    };
  });
}

function polje(page: Page, naziv: string) {
  return page.getByRole("textbox", { name: naziv });
}

for (const tema of TEME) {
  test(`${tema}/375px: /knjiga-prihoda - bez horizontalnog skrola, bez elemenata van ekrana`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/knjiga-prihoda");
    await page.getByRole("combobox").first().selectOption(String(GODINA));
    await page.waitForLoadState("networkidle").catch(() => {});

    // Mobilna kartica-red (ne tabela) sadrži iste podatke kao desktop tabela - devizni ima kurs, dinarski
    // nema (zadatak, isti obrazac kao desktop kolone). Podtabovi devizni/dinarski su MEĐUSOBNO ISKLJUČIVI
    // (ne obe liste u isto vreme) - zato se proverava svaki posebno, "devizni" je podrazumevani tab.
    const devizniKarta = page.locator('[class*="kartaReda"]', { hasText: "1.000,00 €" });
    await expect(devizniKarta).toBeVisible();
    await expect(devizniKarta.getByText("Kurs 117,20")).toBeVisible();
    await expect(devizniKarta.getByText(/U dinarima: 117\.200,00 din/)).toBeVisible();

    const { skrol: skrolDevizni, vanEkrana: vanDevizni } = await proveriBezPreliva(page);
    expect(skrolDevizni, `horizontalni skrol (devizni tab): ${vanDevizni.join(", ")}`).toBe(false);
    expect(vanDevizni, `elementi van ekrana (devizni tab): ${vanDevizni.join(", ")}`).toEqual([]);

    await page.getByRole("button", { name: /Dinarski prihodi/ }).click();
    const dinarskaKarta = page.locator('[class*="kartaReda"]', { hasText: "5.000,00 din" });
    await expect(dinarskaKarta).toBeVisible();

    const { skrol, vanEkrana } = await proveriBezPreliva(page);
    expect(skrol, `horizontalni skrol (dinarski tab): ${vanEkrana.join(", ")}`).toBe(false);
    expect(vanEkrana, `elementi van ekrana (dinarski tab): ${vanEkrana.join(", ")}`).toEqual([]);
  });

  test(`${tema}/375px: /porez/unos - bez horizontalnog skrola, polja ne preklapaju nazive`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/porez/unos");

    const STAVKE = [
      "Porez na prihod od samostalne delatnosti",
      "PIO za radni staž",
      "Zdravstveno osiguranje",
      "Osiguranje za slučaj nezaposlenosti",
    ];
    for (const naziv of STAVKE) {
      const labelaBlok = page.locator('[class*="labelaBlok"]', { hasText: naziv });
      const unos = polje(page, naziv);
      const labelaBox = await labelaBlok.boundingBox();
      const unosBox = await unos.boundingBox();
      expect(labelaBox, `naziv "${naziv}" nije pronađen na ekranu`).not.toBeNull();
      expect(unosBox, `polje za "${naziv}" nije pronađeno na ekranu`).not.toBeNull();
      if (!labelaBox || !unosBox) continue;
      const preklapanje = !(
        labelaBox.y + labelaBox.height <= unosBox.y ||
        unosBox.y + unosBox.height <= labelaBox.y ||
        labelaBox.x + labelaBox.width <= unosBox.x ||
        unosBox.x + unosBox.width <= labelaBox.x
      );
      expect(preklapanje, `polje za iznos preklapa naziv "${naziv}"`).toBe(false);
    }

    const { skrol, vanEkrana } = await proveriBezPreliva(page);
    expect(skrol, `horizontalni skrol stranice: ${vanEkrana.join(", ")}`).toBe(false);
    expect(vanEkrana, `elementi van ekrana: ${vanEkrana.join(", ")}`).toEqual([]);
  });
}

test("popunjeno polje na /porez/unos prikazuje zarez kao decimalni separator (i na telefonu)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/porez/unos");
  await polje(page, "Porez na prihod od samostalne delatnosti").fill("4950,00");
  await polje(page, "PIO za radni staž").fill("12311,28");
  await polje(page, "Zdravstveno osiguranje").fill("5283,59");
  await polje(page, "Osiguranje za slučaj nezaposlenosti").fill("384,73");
  await page.getByRole("button", { name: "Sačuvaj iznose" }).click();
  // Korak 10e-11: beforeAll briše sve odluke - ovo je PRVO rešenje firme, vodi na "Sve je podešeno".
  // Poenta OVOG testa je prikaz na /porez/unos posle ponovnog otvaranja, ne redirekt sâm.
  await expect(page).toHaveURL(/\/porez\/podeseno$/);

  await page.goto("/porez/unos");
  await expect(polje(page, "Porez na prihod od samostalne delatnosti")).toHaveValue("4.950,00");
  await expect(polje(page, "PIO za radni staž")).toHaveValue("12.311,28");

  e2eDb("delete-tax-decisions");
});
