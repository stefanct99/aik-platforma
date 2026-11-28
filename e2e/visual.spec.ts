// Vizuelne provere (zadatak tačka 5) - prave slike i PRIJAVLJUJU razlike (overlap, horizontalni skrol,
// prelomljen tekst u tabelama), ali NIKAD ne obaraju testove: nijedan "expect" ovde ne sme da baci grešku
// - nalazi se samo PRIKAČUJU uz test (testInfo.attach) i ispisuju u konzoli, test uvek završava "passed".
// Tema se menja preko page.emulateMedia (prefers-color-scheme), NE preko klika na pravi prekidač teme -
// to bi upisalo "tamni"/"svetli" u bazu za probni nalog (trajna promena, umesto čisto vizuelne provere za
// ovaj jedan screenshot). Pretpostavlja da probni nalog ima temu "sistem" (seed je ne menja).
import { test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { e2eDb } from "./db";

const SIRINE = [1280, 1440, 1920, 2560];
const TEME: ("light" | "dark")[] = ["light", "dark"];
const FOLDER = "test-results/screenshots";

type Nalaz = {
  stranica: string;
  sirina: number;
  tema: string;
  problemi: string[];
};

async function proveriRaspored(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problemi: string[] = [];
    if (
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1
    ) {
      problemi.push(
        `Horizontalni skrol: scrollWidth=${document.documentElement.scrollWidth} > clientWidth=${document.documentElement.clientWidth}`,
      );
    }
    // Prelomljen tekst u tabelama: ćelija čiji scrollWidth premašuje clientWidth (tekst se ne vidi ceo).
    // NAMERNO skraćen tekst (white-space:nowrap + overflow:hidden + text-overflow:ellipsis) SA naslovom
    // (title na ćeliji ili unutra, pun tekst na hover) nije greška - to je upravo traženo ponašanje
    // (zadatak: "skrati sa elipsom, ceo tekst na hover") i uvek ima scrollWidth > clientWidth po definiciji
    // elipse - zato se takva ćelija ne prijavljuje.
    document.querySelectorAll("table td, table th").forEach((cel) => {
      if (cel.scrollWidth <= cel.clientWidth + 2) return;
      const stil = getComputedStyle(cel);
      const imaElipsu =
        stil.textOverflow === "ellipsis" &&
        stil.overflow === "hidden" &&
        stil.whiteSpace === "nowrap";
      const imaNaslov =
        cel.hasAttribute("title") || cel.querySelector("[title]") !== null;
      if (imaElipsu && imaNaslov) return;
      problemi.push(
        `Tabela: tekst ne staje u ćeliju "${cel.textContent?.trim().slice(0, 40)}"`,
      );
    });
    // Preklapanje glavnih blokova: bočni meni (već ima aria-label u aplikaciji, bez izmene koda) i glavni
    // sadržaj (semantički <main>, već postoji u AppShell-u) ne smeju geometrijski da se seku. Stranice bez
    // ljuske aplikacije (editor fakture/šablona - pun ekran, namerno bez menija) nemaju ova dva elementa
    // istovremeno, pa se provera za njih tiho preskače.
    const meni = document.querySelector<HTMLElement>(
      'nav[aria-label="Glavni meni"]',
    );
    const sadrzaj = document.querySelector<HTMLElement>("main");
    if (meni && sadrzaj) {
      const a = meni.getBoundingClientRect();
      const b = sadrzaj.getBoundingClientRect();
      const preklapanje = !(
        a.right <= b.left ||
        b.right <= a.left ||
        a.bottom <= b.top ||
        b.bottom <= a.top
      );
      if (preklapanje)
        problemi.push(
          "Preklapanje: bočni meni i glavni sadržaj (<main>) se geometrijski seku.",
        );
    }
    return problemi;
  });
}

const STRANICE: { naziv: string; putanja: string; blokovi?: string }[] = [
  { naziv: "fakture-lista", putanja: "/fakture" },
  { naziv: "nova-faktura", putanja: "/fakture/nova" },
  { naziv: "klijenti", putanja: "/fakture/klijenti" },
  { naziv: "ponavljajuce", putanja: "/fakture/ponavljajuce" },
  { naziv: "editor-sablona", putanja: "/fakture/sablon" },
  // "knjiga-prihoda" (ova provera) se oslanja na to da e2e-run.ts pokreće CEO paket u jednom probnom
  // nalogu, bez resetovanja baze između fajlova - knjiga-prihoda.spec.ts (abecedno pre ovog fajla, pa se
  // izvršava pre njega) ostavi za sobom redove sa STVARNIM kursom/dinarskom protivvrednošću (Korak 9b) i
  // namerno dug broj fakture (Korak 6), pa generička provera ispod (scrollWidth > clientWidth, bez
  // elipse+title) automatski pokriva i te kolone/vrednosti - ne samo prazno/"–" stanje.
  { naziv: "knjiga-prihoda", putanja: "/knjiga-prihoda" },
  // Ručni unos rešenja (Korak 10b-1) - porez-unos.spec.ts (abecedno pre ovog fajla) čisti za sobom, pa je
  // ovde UVEK prazno stanje (sva četiri polja prazna) - dovoljno za proveru rasporeda/preklapanja.
  { naziv: "porez-unos", putanja: "/porez/unos" },
  // Glavni ekran "Porez i rokovi" (Korak 10b-2) - i porez-pregled.spec.ts i porez-unos.spec.ts (oba
  // abecedno pre ovog fajla) čiste rešenje "E2E Probna Firma" za sobom, pa je ovde UVEK prazno stanje -
  // dovoljno za proveru rasporeda/preklapanja (stanje SA rešenjem je ručno provereno uživo u browseru i
  // pokriveno funkcionalnim testovima u porez-pregled.spec.ts).
  { naziv: "porez-pregled", putanja: "/porez" },
];

test.describe.configure({ mode: "serial" });

let detaljPutanja = "";
// Baner upozorenja na limit (Korak 9f) - JEDAN red, ažuriran po pragu unutar petlje ispod (ne pravi se
// iznova za svaku temu/širinu) - vidi "set-limit-income" u scripts/e2e-db.ts.
let limitIncomeId = "";
const LIMIT_PRAGOVI: { naziv: string; procenat: number }[] = [
  { naziv: "limit-80", procenat: 85 },
  { naziv: "limit-90", procenat: 95 },
  { naziv: "limit-100", procenat: 110 },
];

test.beforeAll(async () => {
  mkdirSync(FOLDER, { recursive: true });
  const { id } = e2eDb("create-draft-invoice");
  detaljPutanja = `/fakture/${id}`;
  const { id: limitId } = e2eDb("set-limit-income", {
    procenat: LIMIT_PRAGOVI[0].procenat,
  });
  limitIncomeId = limitId;
});

test.afterAll(async () => {
  if (detaljPutanja) {
    const id = detaljPutanja.split("/").pop()!;
    e2eDb("delete-invoice", { id });
  }
  if (limitIncomeId) {
    e2eDb("delete-limit-income", { id: limitIncomeId });
  }
});

for (const tema of TEME) {
  for (const sirina of SIRINE) {
    test(`${tema}/${sirina}px: ključne stranice`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: sirina, height: 900 });

      const sveStranice = [
        ...STRANICE,
        { naziv: "detalj-fakture", putanja: detaljPutanja },
      ];
      const naliziUkupno: Nalaz[] = [];

      for (const { naziv, putanja } of sveStranice) {
        await page.goto(putanja);
        await page.waitForLoadState("networkidle").catch(() => {});
        const problemi = await proveriRaspored(page);
        if (problemi.length > 0)
          naliziUkupno.push({ stranica: naziv, sirina, tema, problemi });

        const fajl = `${FOLDER}/${naziv}_${tema}_${sirina}.png`;
        await page.screenshot({ path: fajl, fullPage: true }).catch(() => {});

        // Korak 9c: bočni panel "Prihod [datum]" (klik na red tabele) - proveren samo ovde, ne kao
        // posebna stranica u STRANICE (nije ruta, nego overlay nad istom stranicom). Redovi postoje jer
        // knjiga-prihoda.spec.ts (abecedno pre ovog fajla) ostavi fakture za sobom - ako slučajno nema
        // reda, .catch() ovo tiho preskače (ista blaga filozofija kao ostatak ove provere).
        if (naziv === "knjiga-prihoda") {
          // Korak 9f: baner upozorenja na limit, sva tri praga (red iz beforeAll je VEĆ na prvom pragu -
          // zato ga gornji, opšti screenshot ove stranice već pokazuje; ovde se dodaju preostala dva i
          // svoj, imenovan fajl za sva tri).
          for (const prag of LIMIT_PRAGOVI) {
            e2eDb("set-limit-income", { id: limitIncomeId, procenat: prag.procenat });
            await page.goto(putanja);
            await page.waitForLoadState("networkidle").catch(() => {});
            const problemiPraga = await proveriRaspored(page);
            if (problemiPraga.length > 0) {
              naliziUkupno.push({
                stranica: `knjiga-prihoda-${prag.naziv}`,
                sirina,
                tema,
                problemi: problemiPraga,
              });
            }
            await page
              .screenshot({
                path: `${FOLDER}/knjiga-prihoda-${prag.naziv}_${tema}_${sirina}.png`,
                fullPage: true,
              })
              .catch(() => {});
          }
          // Vrati na prvi prag pre ostatka provere ispod (panel "Detalj uplate" itd. ne zavisi od ovoga,
          // ali red treba da ostane u DOSLEDNOM stanju između iteracija tema/širina).
          e2eDb("set-limit-income", {
            id: limitIncomeId,
            procenat: LIMIT_PRAGOVI[0].procenat,
          });

          const otvoren = await page
            .locator("tbody tr")
            .first()
            .click({ timeout: 2000 })
            .then(() => true)
            .catch(() => false);
          if (otvoren) {
            const problemiPanela = await proveriRaspored(page);
            if (problemiPanela.length > 0) {
              naliziUkupno.push({
                stranica: "knjiga-prihoda-panel",
                sirina,
                tema,
                problemi: problemiPanela,
              });
            }
            await page
              .screenshot({
                path: `${FOLDER}/knjiga-prihoda-panel_${tema}_${sirina}.png`,
                fullPage: true,
              })
              .catch(() => {});

            // Korak 9e: dijalog potvrde brisanja ("Obriši prihod" u panelu) - BEZ stvarnog brisanja
            // (klik na "Odustani" u dijalogu, ne na primarno dugme), samo provera rasporeda/preklapanja.
            const dijalogOtvoren = await page
              .getByRole("button", { name: "Obriši prihod" })
              .click({ timeout: 2000 })
              .then(() => true)
              .catch(() => false);
            if (dijalogOtvoren) {
              const problemiDijaloga = await proveriRaspored(page);
              if (problemiDijaloga.length > 0) {
                naliziUkupno.push({
                  stranica: "knjiga-prihoda-obrisi-prihod",
                  sirina,
                  tema,
                  problemi: problemiDijaloga,
                });
              }
              await page
                .screenshot({
                  path: `${FOLDER}/knjiga-prihoda-obrisi-prihod_${tema}_${sirina}.png`,
                  fullPage: true,
                })
                .catch(() => {});
              await page
                .getByRole("button", { name: "Odustani", exact: true })
                .last()
                .click({ timeout: 2000 })
                .catch(() => {});
            }

            // Zatvori (X u zaglavlju panela) pre nego što se otvori DRUGI panel ispod - oba su overlay nad
            // istom stranicom, ne smeju da se preklope.
            await page
              .getByRole("button", { name: "Zatvori" })
              .first()
              .click({ timeout: 2000 })
              .catch(() => {});
          }

          // Korak 9d-2: bočni panel "Dodaj prihod" (dugme u zaglavlju) - isti princip kao gore, provera
          // rasporeda/preklapanja na sve 4 širine i obe teme, bez čuvanja (ne pravi redove u bazi).
          const dodajOtvoren = await page
            .getByRole("button", { name: "Dodaj prihod", exact: true })
            .first()
            .click({ timeout: 2000 })
            .then(() => true)
            .catch(() => false);
          if (dodajOtvoren) {
            const problemiDodaj = await proveriRaspored(page);
            if (problemiDodaj.length > 0) {
              naliziUkupno.push({
                stranica: "knjiga-prihoda-dodaj-prihod",
                sirina,
                tema,
                problemi: problemiDodaj,
              });
            }
            await page
              .screenshot({
                path: `${FOLDER}/knjiga-prihoda-dodaj-prihod_${tema}_${sirina}.png`,
                fullPage: true,
              })
              .catch(() => {});
            await page
              .getByRole("button", { name: "Odustani", exact: true })
              .click({ timeout: 2000 })
              .catch(() => {});
          }

          // Korak 9g-1: dijalog izvoza ("Izvezi" u zaglavlju) - isti princip, bez stvarnog izvoza
          // (zatvoren preko "Odustani", ne preko slanja). Posebna provera sa Format=Excel (drugi segment
          // aktivan) jer se PDF/Excel razlikuju vizuelno (Kp6).
          const izvozOtvoren = await page
            .getByRole("button", { name: "Izvezi", exact: true })
            .click({ timeout: 2000 })
            .then(() => true)
            .catch(() => false);
          if (izvozOtvoren) {
            const problemiIzvoz = await proveriRaspored(page);
            if (problemiIzvoz.length > 0) {
              naliziUkupno.push({
                stranica: "knjiga-prihoda-izvoz",
                sirina,
                tema,
                problemi: problemiIzvoz,
              });
            }
            await page
              .screenshot({
                path: `${FOLDER}/knjiga-prihoda-izvoz_${tema}_${sirina}.png`,
                fullPage: true,
              })
              .catch(() => {});

            await page
              .getByRole("button", { name: "Excel", exact: true })
              .click({ timeout: 2000 })
              .catch(() => {});
            await page
              .screenshot({
                path: `${FOLDER}/knjiga-prihoda-izvoz-excel_${tema}_${sirina}.png`,
                fullPage: true,
              })
              .catch(() => {});

            await page
              .getByRole("button", { name: "Odustani", exact: true })
              .click({ timeout: 2000 })
              .catch(() => {});
          }
        }
      }

      if (naliziUkupno.length > 0) {
        const tekst = naliziUkupno
          .map(
            (n) =>
              `${n.stranica} (${n.tema}, ${n.sirina}px):\n  - ${n.problemi.join("\n  - ")}`,
          )
          .join("\n\n");
        console.log(
          `\n[vizuelna provera - nalazi, NE obaraju test]\n${tekst}\n`,
        );
        await testInfo.attach(`nalazi-${tema}-${sirina}`, {
          body: tekst,
          contentType: "text/plain",
        });
      }
      // Namerno NEMA expect() ovde - zadatak tačka 5: ovaj test nikad ne sme da padne.
    });
  }
}
