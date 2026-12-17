// Mejlovi banke - Korak 8b (AI čita PDF prilog bankinog obaveštenja o prilivu) - e2e na aik_test. AI
// čitanje je uvek LAŽNO (FAKE_MEJL_BANKE_CITANJE=1, scripts/e2e-server.ts) - markeri upisani kao VIDLJIV
// TEKST na sintetičkom PDF-u (pdf-lib, podaci IZMIŠLJENI, NIKAD iz test-mejlovi/obrasci/) biraju ishod
// čitanja (videti mejl-banke-citanje.ts/lazniRezultatCitanjaMejlaBanke) - isti princip kao markeri u
// tekstu tela (e2e/mejlovi-banke-prijem.spec.ts), samo što ovi markeri dolaze iz STVARNOG teksta PDF-a
// (tekstIzPdfa/pdfjs-dist), ne iz tela - zato telo ovde može biti potpuno generičko (zadatak tačka 9).
import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

async function sintetickiPdfSaMarkerima(markeri: string[]): Promise<string> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([500, 300]);
  // Svi redovi markera su iznad y=200 - TACKA ciljevi u OBRASCI_TEST_MARKERI_DEVIZNO su ispod y=195, da
  // upisana vrednost NIKAD ne preklopi sam tekst markera (provera posle popune eksplicitno odbija
  // preklapanje sa postojećim tekstom stranice).
  markeri.forEach((marker, i) => {
    page.drawText(marker, { x: 10, y: 290 - i * 10, size: 10 });
  });
  const bajtovi = await pdf.save();
  return Buffer.from(bajtovi).toString("base64");
}

function pdfPrilog(contentBase64: string) {
  return [{ fileName: "obavestenje.pdf", mimeType: "application/pdf", contentBase64 }];
}

// Korak 8h: FAKE_MAPA_OBRASCA=1 (scripts/e2e-server.ts) - mejl-banke-obrada-db.ts sada MORA da prepozna
// pravi PDF prilog (mapa-obrasca.ts, laznaMapaObrasca) pre nego što priliv uđe u "ceka_odobrenje" - ovi
// markeri (koordinate/imena su STRUKTURNI, nikad lični podatak) ciljaju obavezne uloge devizno obaveštenja
// (sifra_osnova/broj_fakture/godina_fakture/neto_iznos), isti princip kao E2E_MB_PDF_PRILIV iznad.
const OBRASCI_TEST_MARKERI_DEVIZNO = [
  // Svaka uloga na SOPSTVENOM redu (različit y) - širok broj_fakture (do 200pt) bi se inače preklopio sa
  // godina_fakture/neto_iznos da su na istom redu (provera posle popune eksplicitno odbija preklapanje).
  "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:50:60:15:0.9",
  "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:10:80:200:15:0.9",
  "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:10:110:60:15:0.9",
  "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:10:140:120:15:0.9",
];

test("generičko telo + sintetički PDF sa podacima - stiže do ekrana sa pročitanim iznosom/valutom, replyTo je adresa za odgovor (ne konsultaciona)", async ({
  page,
}) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };
  const { id: klijentId } = e2eDb("create-client", { name: "Charly Test LLC (E2E)" }) as { id: string };

  const pdfBase64 = await sintetickiPdfSaMarkerima([
    // Stabilna natpis-linija (bez cifara/interpunkcije-pred-cifrom, do 5 reči) - OSTALI markeri ovde (i u
    // ostalim testovima ovog fajla) su svi mešavina slova i cifara pa ih izgledaPromenljivaVrednost
    // filtrira iz otiska; BEZ ove linije bi otisak ove PREPOZNATE forme bio prazan (500x300, [], []) -
    // ISTI kao kod NAMERNO neprepoznatih testova ispod, pa bi se njihov otisak lažno poklopio sa OVIM
    // uspešno keširanim mapiranjem (deljeni FormTemplate keš, aik_test).
    "Test osmo b prepoznat obrazac",
    "E2E_MB_PDF_PRILIV:1.919,97:EUR:Charly Test LLC (E2E):11.12.2026.:908-5500000:FT999TEST",
    "E2E_MB_ODGOVORI_NA:devizniprilivi@erstebank.rs",
    "E2E_MB_KONSULTACIJE:salestreasury@erstebank.rs",
    ...OBRASCI_TEST_MARKERI_DEVIZNO,
  ]);

  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, {
    ...osnovnoTelo({ subject: "Obaveštenje o deviznom prilivu" }),
    text: "Poštovani, u prilogu dostavljamo Obaveštenje o deviznom prilivu na vaš račun.",
    attachments: pdfPrilog(pdfBase64),
  });

  expect(odgovor.status()).toBe(200);
  const telo = await odgovor.json();
  expect(telo.mejlBanke.ishod).toBe("sacuvano");
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as {
    amount: number | null;
    currency: string | null;
    clientName: string | null;
    replyTo: string;
  };
  expect(mejl.amount).toBe(191_997);
  expect(mejl.currency).toBe("EUR");
  expect(mejl.clientName).toBe("Charly Test LLC (E2E)");
  // replyTo je ADRESA ZA ODGOVOR (dokumentacija) - NIKAD konsultaciona adresa za kurs (zadatak tačka 2).
  expect(mejl.replyTo).toBe("devizniprilivi@erstebank.rs");

  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}`);
  const desktop = page.getByTestId("mejl-detalj-desktop");
  await expect(desktop.getByText("Čeka tvoje odobrenje")).toBeVisible();

  e2eDb("delete-client", { id: klijentId });
});

// Korak 8h, zadatak tačka 0/2: PRAVI PDF prilog koji NIJE prepoznat kao poznat obrazac banke (bez
// OBRASCI_TEST_ULOGA markera za obavezne uloge) mora ići u "Treba pomoć", čak i kad su klijent i adresa
// banke inače uspešno rešeni - nema šta da se popuni/pošalje na ekranu odobravanja bez prepoznatog obrasca.
test("prava PDF prilog koji NIJE prepoznat kao poznat obrazac banke - ide u Treba pomoć", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };
  const { id: klijentId } = e2eDb("create-client", { name: "Nepoznat Obrazac LLC (E2E)" }) as { id: string };

  const pdfBase64 = await sintetickiPdfSaMarkerima([
    "E2E_MB_PDF_PRILIV:500,00:EUR:Nepoznat Obrazac LLC (E2E):::FT888NEPOZNAT",
    "E2E_MB_ODGOVORI_NA:devizniprilivi@erstebank.rs",
  ]);

  const odgovor = await posaljiMejl(page, inboundSlug, inboundCode, {
    ...osnovnoTelo({ subject: "Obaveštenje o deviznom prilivu - neprepoznat obrazac" }),
    text: "Poštovani, u prilogu dostavljamo Obaveštenje o deviznom prilivu na vaš račun.",
    attachments: pdfPrilog(pdfBase64),
  });

  expect(odgovor.status()).toBe(200);
  const telo = await odgovor.json();
  expect(telo.mejlBanke.ishod).toBe("sacuvano");
  expect(telo.mejlBanke.status).toBe("treba_pomoc");

  e2eDb("delete-client", { id: klijentId });
});

test("drugi mejl SA ISTOM oznakom transakcije u PDF-u (drugačije telo/naslov) - ne duplira se", async ({ page }) => {
  ociscenaBaza();
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as {
    inboundSlug: string;
    inboundCode: string;
  };

  const prviPdf = await sintetickiPdfSaMarkerima(["E2E_MB_PDF_PRILIV:300,00:EUR:Nepoznata Firma Osma:::FT777DEDUP"]);
  const prviOdgovor = await posaljiMejl(page, inboundSlug, inboundCode, {
    ...osnovnoTelo({ subject: "Prvi mejl - dedupe po oznaci" }),
    text: "Poštovani, u prilogu obaveštenje.",
    attachments: pdfPrilog(prviPdf),
  });
  const prviTelo = await prviOdgovor.json();
  expect(prviTelo.mejlBanke.ishod).toBe("sacuvano");

  // Telo/naslov DRUGOG mejla su namerno drugačiji (heš-dedupe iz tela NE bi uhvatio duplikat) - ali PDF
  // nosi ISTU oznaku transakcije, pa drugi mejl mora i dalje biti prepoznat kao duplikat (zadatak tačka 5).
  const drugiPdf = await sintetickiPdfSaMarkerima(["E2E_MB_PDF_PRILIV:300,00:EUR:Nepoznata Firma Osma:::FT777DEDUP"]);
  const drugiOdgovor = await posaljiMejl(page, inboundSlug, inboundCode, {
    ...osnovnoTelo({ subject: "Drugi mejl, potpuno drugačiji naslov i telo" }),
    text: "Ovo je potpuno drugačiji tekst tela, ali ISTA oznaka transakcije je u priloženom PDF-u.",
    attachments: pdfPrilog(drugiPdf),
  });
  expect(drugiOdgovor.status()).toBe(200);
  const drugiTelo = await drugiOdgovor.json();
  expect(drugiTelo.mejlBanke).toEqual({ ishod: "duplikat", bankEmailId: prviTelo.mejlBanke.bankEmailId });
});
