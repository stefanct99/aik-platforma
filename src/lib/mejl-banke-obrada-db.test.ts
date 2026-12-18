// Mejlovi banke - obrada (Korak "Mejlovi banke 2") - integracioni test (aik_test), isti obrazac kao
// prijem-mejla-db.test.ts: AI čitanje (mejl-banke-citanje.ts) je MOCK-ovano, baza je STVARNA.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { prisma } from "./prisma";
import { izvuciPlanObrasca, izracunajOtisakObrasca } from "./obrasci/plan-obrasca";
import { saveOnboardingStep1 } from "./business";
import { createClient } from "./clients";
import { createInvoiceWithHistory } from "./invoices";
import { izracunajFxProdajuAutomatski } from "./mejl-banke-auto-slanje";
import { recenicaUparen } from "./mejl-banke-odgovor-banke";

const mockProcitajMejlBanke = vi.fn();
vi.mock("./mejl-banke-citanje", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./mejl-banke-citanje")>();
  return { ...stvarno, procitajMejlBanke: mockProcitajMejlBanke };
});

// Korak 7c - AI čitanje kursa/dinara (mejl-banke-citanje-kursa.ts) je ODVOJENO mockovano (ODVOJEN poziv od
// klasifikacije iznad) - podrazumevano "nije pročitano" (oba null) da postojeći testovi (koji ne navode
// kurs) ostanu nepromenjeni ponašanjem.
const mockProcitajKursIzOdgovora = vi.fn();
vi.mock("./mejl-banke-citanje-kursa", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./mejl-banke-citanje-kursa")>();
  return { ...stvarno, procitajKursIzOdgovora: mockProcitajKursIzOdgovora };
});

const { obradiMejlBanke, NAJVISE_MEJLOVA_BANKE_NA_SAT } = await import("./mejl-banke-obrada-db");
const { normalizujNazivZaPoredjenje } = await import("./mejl-banke-obrada-db");

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

const napravljeniKorisnici: string[] = [];
const otisciZaCiscenje: string[] = [];

// Korak 8h NASTAVAK 3 (zadatak tačka 1): SVAKI priliv sad mora imati STVARAN, prepoznat obrazac banke da
// bi ušao u "ceka_odobrenje" (bez izuzetka - videti mejl-banke-obrada-db.ts) - zato je FAKE_MAPA_OBRASCA
// potreban za CEO fajl, ne samo za describe blok "Korak 8h" (ranije ovde, premešteno zbog toga).
const stariFakeMapaObrasca = process.env.FAKE_MAPA_OBRASCA;

// Korak 8h, zadatak tačka 0/2: PRAVI PDF prilog (devizno/dinarsko obaveštenje) mora biti PREPOZNAT (otisak
// poznat ILI mapiranje uspešno) pre nego što mejl uđe u "ceka_odobrenje" - u suprotnom ide u "Treba pomoć".
// FAKE_MAPA_OBRASCA=1 (mapa-obrasca.ts, laznaMapaObrasca) - isti princip kao mockProcitajMejlBanke iznad,
// samo preko env markera (mapa-obrasca.ts ne izlaže sopstvenu uvoznu tačku za zamenu modula ovde, zato
// marker a ne vi.mock). Markeri su STRUKTURNI (imena uloga/koordinate), nikad lični/stvaran podatak.
// Svaki marker (OBRASCI_TEST_ULOGA:...) ima brojeve odmah posle dvotačke - izgledaPromenljivaVrednost
// (plan-obrasca.ts, otisak stabilnosti) ih zato ISKLjUČUJE iz otiska (liče na promenljivu vrednost, isto
// kao na pravim obrascima). Svaki test ovde zato dobija i SOPSTVENU kratku "stabilnu" natpis-liniju (bez
// brojeva/interpunkcije-pred-cifrom, do 5 reči) - samo da otisak bude RAZLIČIT po testu, ne i prazan (dva
// testa sa PRAZNIM otiskom bi se lažno poklopila preko deljenog FormTemplate keša, aik_test).
function sintetickiPdfSaMarkerima(natpis: string, markeri: string[] = []): Promise<Buffer> {
  return (async () => {
    const pdf = await PDFDocument.create();
    const stranica = pdf.addPage([500, 300]);
    stranica.drawText(natpis, { x: 10, y: 280, size: 10 });
    // Redovi markera su iznad y=200 - TACKA ciljevi ispod (u markerima) su ispod y=195, da upisana vrednost
    // NIKAD ne preklopi sam tekst markera (provera posle popune eksplicitno odbija preklapanje).
    markeri.forEach((marker, i) => stranica.drawText(marker, { x: 10, y: 260 - i * 15, size: 10 }));
    return Buffer.from(await pdf.save());
  })();
}

const MARKERI_DEVIZNO_PREPOZNAT = [
  // Svaka uloga na SOPSTVENOM redu (različit y) - širok broj_fakture (do 200pt) bi se inače preklopio sa
  // godina_fakture/neto_iznos da su na istom redu (provera posle popune eksplicitno odbija preklapanje).
  "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:50:60:15:0.9",
  "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:10:80:200:15:0.9",
  "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:10:110:60:15:0.9",
  "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:10:140:120:15:0.9",
];
const MARKERI_DINARSKO_PREPOZNAT = [
  ...MARKERI_DEVIZNO_PREPOZNAT,
  "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:10:170:200:15:0.9",
];

// Prilog recognizovanog obaveštenja (zadatak tačka 0/2) - kratak helper da se svaki test koji inače NE
// testira obrasce (klijent/auto-slanje/fx procenat...) ne ponavlja ceo poziv ispod. "natpis" MORA biti
// jedinstven po testu (videti komentar iznad sintetickiPdfSaMarkerima).
async function prilogPoznatogObavestenja(natpis: string, jeDinarski = false) {
  const pdfBajtovi = await sintetickiPdfSaMarkerima(natpis, jeDinarski ? MARKERI_DINARSKO_PREPOZNAT : MARKERI_DEVIZNO_PREPOZNAT);
  otisciZaCiscenje.push(izracunajOtisakObrasca(await izvuciPlanObrasca(pdfBajtovi)));
  return [{ fileName: "obavestenje.pdf", mimeType: "application/pdf", contentBase64: pdfBajtovi.toString("base64") }];
}

async function napraviFirmu(naziv: string) {
  const email = `test-${randomUUID()}@primer.rs`;
  const korisnik = await prisma.user.create({ data: { id: randomUUID(), name: "Test korisnik", email } });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: naziv,
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  return { korisnik, biznis };
}

afterAll(async () => {
  await prisma.bankEmail.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
  // FormTemplate (skladiste-mapa-db.ts) je DELjENA (globalna, ne po firmi) tabela u aik_test - testovi
  // ovde moraju da obrišu SVOJ otisak posle sebe, da ne zagade sledeći test/fajl koji slučajno računa isti
  // otisak (isti princip kao napravljeniKorisnici iznad, samo za ovu tabelu).
  if (otisciZaCiscenje.length > 0) {
    await prisma.formTemplate.deleteMany({ where: { fingerprint: { in: otisciZaCiscenje } } });
  }
  process.env.FAKE_MAPA_OBRASCA = stariFakeMapaObrasca;
});

beforeEach(() => {
  mockProcitajMejlBanke.mockReset();
  mockProcitajKursIzOdgovora.mockReset();
  mockProcitajKursIzOdgovora.mockResolvedValue({ ok: true, rezultat: { kursTekst: null, dinariTekst: null } });
  process.env.FAKE_MAPA_OBRASCA = "1";
});

// Korak 9i-1: podrazumevano Reply-To ISTO kao From (realan čest slučaj, i dovoljno da postojeći "srećni
// put" testovi i dalje dobiju ok:true adresu bez pogađanja lokalnog dela - videti izveštaj). Testovi koji
// baš žele "nema nijedne adrese" ili "Reply-To različit od From" eksplicitno prosleđuju replyToZaglavlje.
const TELO_PRILIV = (
  telo?: Partial<{ from: string; subject: string; text: string; messageId: string; replyToZaglavlje: string | undefined }>,
) => ({
  from: "Erste Bank <obavestenja@erstebank.rs>",
  subject: "Priliv na račun",
  text: "Obaveštavamo vas da je evidentiran priliv.",
  replyToZaglavlje: "obavestenja@erstebank.rs",
  attachments: [] as { fileName: string }[],
  ...telo,
});

// Ispravka (korisnikov zahtev): puni BankEmail redove DIREKTNO (ne preko obradiMejlBanke) - brže (bez AI
// mock poziva) i dozvoljava eksplicitan createdAt (za test "stariji od sat vremena se ne računaju").
async function napuniMejloveBanke(businessId: string, broj: number, createdAt?: Date): Promise<void> {
  for (let i = 0; i < broj; i++) {
    await prisma.bankEmail.create({
      data: {
        businessId,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: `Ispuna limita ${i}`,
        body: "",
        receivedAt: new Date(),
        kind: "priliv",
        status: "treba_pomoc",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        ...(createdAt ? { createdAt } : {}),
      },
    });
  }
}

describe("normalizujNazivZaPoredjenje", () => {
  it("mala slova, trim, jedan razmak", () => {
    expect(normalizujNazivZaPoredjenje("  Acme   INC.  ")).toBe("acme inc.");
  });
});

describe("obradiMejlBanke (Korak 'Mejlovi banke 2', integracioni test)", () => {
  it("klijent jasno pronađen (normalizovano poređenje) - ceka_odobrenje, faktura NIJE obavezna", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 1");
    await createClient(biznis.ownerId, {
      name: "Acme Inc.",
      address: "Negde 1",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "  acme INC.  ", // razlika velikih/malih slova i razmaka - i dalje poklapanje.
        adresaZaOdgovor: null,
        staSamUradio: ["Pročitao sam mejl."],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test klijent jasno pronadjen") },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ceka_odobrenje");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.status).toBe("ceka_odobrenje");
    // Korak 9i-1 (ZAMENJUJE Korak 8g): AI nije pročitao posebnu adresu (adresaZaOdgovor/uloge su null) -
    // replyTo dolazi iz Reply-To zaglavlja (TELO_PRILIV podrazumeva isto kao From), NIKAD pogađan lokalni deo.
    expect(mejl.replyTo).toBe("obavestenja@erstebank.rs");
    expect(mejl.clientId).not.toBeNull();
    expect(mejl.invoiceId).toBeNull(); // nema fakture koja čeka uplatu - veza je opciona, status ostaje ok.
    expect(mejl.amount).toBe(50_000);
    expect(mejl.currency).toBe("EUR");
    expect(mejl.staSamUradio).toContain('Pronašao sam klijenta "Acme Inc.".');
  });

  it("klijent pronađen I faktura koja čeka uplatu se poklapa (iznos+valuta) - invoiceId se povezuje", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 2");
    const klijent = await createClient(biznis.ownerId, {
      name: "Beta Trade",
      address: "Negde 2",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });

    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "1.200,00",
        valuta: "eur", // mala slova - poređenje valute je case-insensitive.
        posiljaocPriliva: "Beta Trade",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test klijent i faktura poklapanje") },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ceka_odobrenje");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.invoiceId).toBe(faktura.id);
    expect(mejl.staSamUradio.some((s) => s.includes(faktura.number))).toBe(true);
  });

  it("klijent NIJE pronađen (nepoznat pošiljalac priliva) - treba_pomoc, clientId null", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 3");
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Nepostojeća Firma DOO",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.clientId).toBeNull();
    expect(mejl.invoiceId).toBeNull();
  });

  // Korak 9i-1 (ZAMENJUJE Korak 8g): dinarski priliv koristi SOPSTVENU ulogu (adresaZaDinarskiPriliv,
  // MOŽE biti različita od devizne) - adresa se ČITA, nikad pogađana lepljenjem "nbnerezidni@" na domen.
  it("dinarski priliv - adresa se ČITA iz uloge adresaZaDinarskiPriliv (ne pogađa se lokalni deo)", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 3b Dinarski Domen");
    await createClient(biznis.ownerId, {
      name: "Acme Inc.",
      address: "Negde 3b",
      country: "RS",
      defaultCurrency: "RSD",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "50.000,00",
        valuta: "RSD",
        posiljaocPriliva: "Acme Inc.",
        adresaZaDevizniPriliv: null,
        adresaZaDinarskiPriliv: "nbnerezidni@erstebank.rs", // EKSPLICITNO navedeno u tekstu/PDF-u mejla.
        adresaZaProdajuDeviza: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test dinarski replyTo domen", true) },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ceka_odobrenje");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.replyTo).toBe("nbnerezidni@erstebank.rs");
  });

  // Korak 9i-1, tačka 2(c)/5(d): BEZ eksplicitne adrese (ni u tekstu/PDF-u ni Reply-To zaglavlju) - mejl
  // ide u "Treba pomoć", NIKAD se ne pogađa "nbnerezidni@"+domen kao ranije (Korak 8g).
  it("dinarski priliv BEZ ikakve adrese (ni tekst ni Reply-To) - treba_pomoc, ne pogađa se", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 3c Dinarski Bez Adrese");
    await createClient(biznis.ownerId, {
      name: "Acme Inc.",
      address: "Negde 3c",
      country: "RS",
      defaultCurrency: "RSD",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "50.000,00",
        valuta: "RSD",
        posiljaocPriliva: "Acme Inc.",
        adresaZaDevizniPriliv: null,
        adresaZaDinarskiPriliv: null,
        adresaZaProdajuDeviza: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      {
        ...TELO_PRILIV({ replyToZaglavlje: undefined }),
        attachments: await prilogPoznatogObavestenja("Test dinarski bez adrese", true),
      },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.replyTo).not.toContain("nbnerezidni");
    expect(mejl.replyTo).not.toContain("devizniprilivi");
  });

  it("DVOSMISLEN pošiljalac (dva klijenta sa istim normalizovanim nazivom) - treba_pomoc, ne biramo nijednog", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 4");
    await createClient(biznis.ownerId, {
      name: "Gama d.o.o.",
      address: "Negde 4a",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    await createClient(biznis.ownerId, {
      name: "Gama d.o.o.",
      address: "Negde 4b (drugi klijent, isti naziv)",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Gama d.o.o.",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.clientId).toBeNull();
  });

  it("tip 'dodatni_dokument' - UVEK treba_pomoc, bez obzira na klijenta", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 5");
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "dodatni_dokument",
        iznosTekst: null,
        valuta: null,
        posiljaocPriliva: null,
        adresaZaDevizniPriliv: "dokumenta@erstebank.rs",
        adresaZaDinarskiPriliv: null,
        adresaZaProdajuDeviza: null,
        staSamUradio: ["Pročitao sam mejl.", "Prepoznao sam zahtev za dodatni dokument."],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.kind).toBe("zahtev_dodatni_dokument");
    expect(mejl.replyTo).toBe("dokumenta@erstebank.rs");
  });

  // Korak 8g (zadatak tačka 5): kad domen banke ne može pouzdano da se utvrdi (ovde: adresaZaOdgovor je
  // null, a adresa pošiljaoca nema domen sa tačkom), priliv ide u "Treba pomoć" ČAK I kad je klijent
  // prepoznat - obrazac ne sme da se šalje na pogađanu adresu.
  it("domen banke ne može pouzdano da se utvrdi (priliv) - treba_pomoc, iako je klijent prepoznat", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 5b Domen");
    await createClient(biznis.ownerId, {
      name: "Acme Inc.",
      address: "Negde 5b",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Acme Inc.",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      TELO_PRILIV({ from: "Erste Bank <bez-tacke@localhost>" }),
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.clientId).not.toBeNull(); // klijent JESTE prepoznat - razlog za treba_pomoc je domen, ne klijent.
  });

  it("tip 'nepoznato' - treba_pomoc", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 6");
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: null,
        tip: "nepoznato",
        iznosTekst: null,
        valuta: null,
        posiljaocPriliva: null,
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");
  });

  it("AI poziv ne uspe (ok:false) - MEJL SE I DALJE ČUVA, treba_pomoc, 'Nisam uspeo da pročitam mejl.'", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 7");
    mockProcitajMejlBanke.mockResolvedValueOnce({ ok: false, razlog: "greška servisa" });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.staSamUradio).toEqual(["Nisam uspeo da pročitam mejl."]);
  });

  it("duplikat (isti pošiljalac+naslov+telo) - NE zove AI ponovo, vraća POSTOJEĆI id, ne pravi novi red", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 8");
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: null,
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const telo = TELO_PRILIV({ subject: "Priliv - duplikat test" });
    const prvi = await obradiMejlBanke({ id: biznis.id }, telo);
    expect(prvi.ishod).toBe("sacuvano");

    const drugi = await obradiMejlBanke({ id: biznis.id }, telo);
    expect(drugi).toEqual({ ishod: "duplikat", bankEmailId: prvi.ishod === "sacuvano" ? prvi.bankEmailId : "" });
    expect(mockProcitajMejlBanke).toHaveBeenCalledTimes(1); // AI se NIJE pozvao drugi put.

    const broj = await prisma.bankEmail.count({ where: { businessId: biznis.id, subject: "Priliv - duplikat test" } });
    expect(broj).toBe(1);
  });

  it("Message-ID (kad postoji) ima prioritet nad heš-om - dva zahteva sa ISTIM messageId su duplikat i pored RAZLIČITOG tela", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 9");
    mockProcitajMejlBanke.mockResolvedValue({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: null,
        valuta: null,
        posiljaocPriliva: null,
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const messageId = `<${randomUUID()}@erstebank.rs>`;
    const prvi = await obradiMejlBanke(
      { id: biznis.id },
      TELO_PRILIV({ subject: "Prvi pokušaj isporuke", text: "Telo A", messageId }),
    );
    const drugi = await obradiMejlBanke(
      { id: biznis.id },
      TELO_PRILIV({ subject: "Drugi pokušaj isporuke (retry)", text: "Telo B - drugačije", messageId }),
    );

    expect(prvi.ishod).toBe("sacuvano");
    expect(drugi.ishod).toBe("duplikat");
    expect(mockProcitajMejlBanke).toHaveBeenCalledTimes(1);
  });

  it("imena priloga (SAMO imena, bez sadržaja) se snimaju kao BankEmailAttachment - ograničenje broja na NAJVISE_PRILOGA_PO_MEJLU je VEĆ urađeno od pozivaoca (prijem-mejla-db.ts), ovde se samo čuva šta je primljeno", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 10");
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "dodatni_dokument",
        iznosTekst: null,
        valuta: null,
        posiljaocPriliva: null,
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      { ...TELO_PRILIV({ subject: "Prilozi" }), attachments: [{ fileName: "a.pdf" }, { fileName: "b.pdf" }] },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;

    const mejl = await prisma.bankEmail.findUniqueOrThrow({
      where: { id: ishod.bankEmailId },
      include: { attachments: true },
    });
    expect(mejl.attachments.map((a) => a.naziv).sort()).toEqual(["a.pdf", "b.pdf"]);
  });

  it("istorija dobija prvu stavku 'Mejl stigao' sa vremenom", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 11");
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "nepoznato",
        iznosTekst: null,
        valuta: null,
        posiljaocPriliva: null,
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    if (ishod.ishod !== "sacuvano") throw new Error("neočekivan ishod");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    const istorija = mejl.istorija as { label: string; at: string }[];
    expect(istorija).toHaveLength(1);
    expect(istorija[0].label).toBe("Mejl stigao");
    expect(new Date(istorija[0].at).getTime()).not.toBeNaN();
  });

  it(`limit ${NAJVISE_MEJLOVA_BANKE_NA_SAT} mejlova banke na sat - mejl preko limita se NE šalje AI-ju niti čuva`, async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 12");
    await napuniMejloveBanke(biznis.id, NAJVISE_MEJLOVA_BANKE_NA_SAT);

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV({ subject: "Preko limita" }));
    expect(ishod).toEqual({ ishod: "previse_mejlova" });
    expect(mockProcitajMejlBanke).not.toHaveBeenCalled();

    const broj = await prisma.bankEmail.count({ where: { businessId: biznis.id, subject: "Preko limita" } });
    expect(broj).toBe(0);
  });

  it("limit je KLIZEĆI prozor (poslednji sat) - mejlovi stariji od sat vremena se NE računaju", async () => {
    const { biznis } = await napraviFirmu("Obrada Firma 13");
    await napuniMejloveBanke(biznis.id, NAJVISE_MEJLOVA_BANKE_NA_SAT, new Date(Date.now() - 2 * 60 * 60 * 1000));
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "nepoznato",
        iznosTekst: null,
        valuta: null,
        posiljaocPriliva: null,
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV({ subject: "Nov mejl, stari se ne računaju" }));
    expect(ishod.ishod).toBe("sacuvano");
  });
});

// Korak 6c ("automatska obrada (srž)", zadatak tačka F): hook se poziva ODMAH unutar obradiMejlBanke, čim
// status postane ceka_odobrenje - "./mail" NIJE mock-ovan ovde (posaljiMejlBanci/posaljiRazvojniMejl su
// console.log stubovi, podrobniji testovi pokušaja/blokada/FX su u mejl-banke-auto-slanje-db.test.ts, koji
// TO mock-uje).
describe("obradiMejlBanke - puna integracija prijem -> poslato_automatski (Korak 6c tačka F)", () => {
  it("firma u režimu 'auto', faktura se poklapa - ishod.status je ODMAH poslato_automatski", async () => {
    const { biznis } = await napraviFirmu("Obrada Auto Firma 1");
    // Korak 8g verifikacija (zadatak tačka 3a) - domen banke (erstebank.rs, TELO_PRILIV ispod) mora biti
    // VEĆ ručno potvrđen da bi automatsko slanje uopšte moglo da prođe (vidi mejl-banke-auto-slanje.ts).
    await prisma.business.update({
      where: { id: biznis.id },
      data: { autoSendMode: "auto", confirmedBankDomains: ["erstebank.rs"] },
    });
    const klijent = await createClient(biznis.ownerId, {
      name: "Delta Trade",
      address: "Negde 20",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "1.200,00",
        valuta: "EUR",
        posiljaocPriliva: "Delta Trade",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test auto slanje poklapanje") },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("poslato_automatski");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.status).toBe("poslato_automatski");
    expect(mejl.sentAt).not.toBeNull();
  });

  it("firma u režimu 'ask' (podrazumevano) - ostaje ceka_odobrenje, kao i pre Koraka 6c", async () => {
    const { biznis } = await napraviFirmu("Obrada Ask Firma 1");
    const klijent = await createClient(biznis.ownerId, {
      name: "Epsilon Trade",
      address: "Negde 21",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Epsilon Trade",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      // Korak 8h (poslednje pre pregleda, tačka 1): natpis mora imati NAJVIŠE 5 reči
      // (izgledaPromenljivaVrednost, plan-obrasca.ts) - preko toga se natpis filtrira iz otiska, a ovaj
      // PDF nema AcroForm polja, pa bi otisak postao DEGENERISAN (bez polja i bez stabilnog natpisa) i
      // mapirajObrazac bi ga UVEK tretirao kao nepoznat (popravka ove tačke), bez obzira na markere ispod.
      { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test ask mod ceka odobrenje") },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ceka_odobrenje");
  });

  it("nema retroaktivnog slanja - mejl već ceka_odobrenje od RANIJE se ne pokreće kad firma kasnije prebaci na 'auto'", async () => {
    const { biznis } = await napraviFirmu("Obrada Bez Retroaktive");
    const klijent = await createClient(biznis.ownerId, {
      name: "Zeta Trade",
      address: "Negde 22",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 80_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });
    // Mejl je nastao DOK je firma bila u režimu "ask" (podrazumevano) - ostaje ceka_odobrenje, isto kao
    // test iznad ("ostaje ceka_odobrenje, kao i pre Koraka 6c").
    const stari = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 800,00 EUR (stari mejl)",
        body: "",
        receivedAt: new Date("2026-01-02"),
        kind: "priliv",
        amount: 80_000,
        currency: "EUR",
        clientId: klijent.id,
        invoiceId: faktura.id,
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
      },
    });

    // Korisnik tek SADA uključuje automatsku obradu - obradiMejlBanke se NE poziva ponovo za stari mejl
    // (jedini pozivalac hooka), ništa periodično ne skenira ceka_odobrenje redove (zadatak tačka F).
    await prisma.business.update({ where: { id: biznis.id }, data: { autoSendMode: "auto" } });

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: stari.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect(posle.sentAt).toBeNull();
  });

  // Korak 7a (odluka vlasnika): podrazumevana prodaja deviza se postavlja PRI PRIJEMU, čim mejl uđe u
  // ceka_odobrenje - ISTOM funkcijom (izracunajFxProdajuAutomatski) kao automatski put. Firma je u svim
  // ovim testovima u režimu "ask" (podrazumevano od napraviFirmu) - mejl ostaje ceka_odobrenje, baš kao i
  // pre Koraka 7a, SAMO fxProdatoAmount sad nije uvek null.
  describe("Korak 7a: podrazumevana prodaja deviza (ručni put mora dati ISTI rezultat kao automatski)", () => {
    it("fxMode 'prodaj_sve' - fxProdatoAmount je CEO iznos priliva, isto kao izracunajFxProdajuAutomatski", async () => {
      const { biznis } = await napraviFirmu("Obrada 7a Prodaj Sve");
      await prisma.business.update({ where: { id: biznis.id }, data: { fxMode: "prodaj_sve" } });
      const klijent = await createClient(biznis.ownerId, {
        name: "Prodaj Sve Trade",
        address: "Negde 30",
        country: "RS",
        defaultCurrency: "EUR",
        defaultLang: "sr",
        defaultDueDays: 15,
      });
      await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "EUR",
        lang: "sr",
        issueDate: new Date("2026-01-01"),
        dueDays: 15,
        items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
        status: "poslata",
        sentAt: new Date("2026-01-01"),
      });
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "1.200,00",
          valuta: "EUR",
          posiljaocPriliva: "Prodaj Sve Trade",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke(
        { id: biznis.id, fxMode: "prodaj_sve", fxSellPercent: null },
        { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test prodaj sve fx procenat") },
      );
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;
      expect(ishod.status).toBe("ceka_odobrenje");

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.fxProdatoAmount).toBe(izracunajFxProdajuAutomatski("prodaj_sve", null, 120_000, "EUR"));
      expect(mejl.fxProdatoAmount).toBe(120_000);
      expect(mejl.fxKurs).toBeNull();
      expect(mejl.fxDobijenoRsd).toBeNull();
    });

    it("fxMode 'prodaj_deo' (33%, zaokruživanje) - isti rezultat kao izracunajFxProdajuAutomatski", async () => {
      const { biznis } = await napraviFirmu("Obrada 7a Prodaj Deo");
      await prisma.business.update({ where: { id: biznis.id }, data: { fxMode: "prodaj_deo", fxSellPercent: 33 } });
      const klijent = await createClient(biznis.ownerId, {
        name: "Prodaj Deo Trade",
        address: "Negde 31",
        country: "RS",
        defaultCurrency: "EUR",
        defaultLang: "sr",
        defaultDueDays: 15,
      });
      await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "EUR",
        lang: "sr",
        issueDate: new Date("2026-01-01"),
        dueDays: 15,
        items: [{ desc: "Usluga", qty: 1, price: 100_000 }],
        status: "poslata",
        sentAt: new Date("2026-01-01"),
      });
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "1.000,00",
          valuta: "EUR",
          posiljaocPriliva: "Prodaj Deo Trade",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke(
        { id: biznis.id, fxMode: "prodaj_deo", fxSellPercent: 33 },
        { ...TELO_PRILIV(), attachments: await prilogPoznatogObavestenja("Test prodaj deo fx procenat") },
      );
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.fxProdatoAmount).toBe(izracunajFxProdajuAutomatski("prodaj_deo", 33, 100_000, "EUR"));
      expect(mejl.fxProdatoAmount).toBe(33_000); // round(100000*33/100) = 33000, bez zaokruživanja ovde
    });

    it("fxMode 'proknjizi' - fxProdatoAmount ostaje null (ekran izgleda kao Mb4)", async () => {
      const { biznis } = await napraviFirmu("Obrada 7a Proknjizi");
      // "proknjizi" je podrazumevano (napraviFirmu ne menja fxMode) - eksplicitno postavljeno radi jasnoće.
      await prisma.business.update({ where: { id: biznis.id }, data: { fxMode: "proknjizi" } });
      const klijent = await createClient(biznis.ownerId, {
        name: "Proknjizi Trade",
        address: "Negde 32",
        country: "RS",
        defaultCurrency: "EUR",
        defaultLang: "sr",
        defaultDueDays: 15,
      });
      await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "EUR",
        lang: "sr",
        issueDate: new Date("2026-01-01"),
        dueDays: 15,
        items: [{ desc: "Usluga", qty: 1, price: 70_000 }],
        status: "poslata",
        sentAt: new Date("2026-01-01"),
      });
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "700,00",
          valuta: "EUR",
          posiljaocPriliva: "Proknjizi Trade",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id, fxMode: "proknjizi", fxSellPercent: null }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.fxProdatoAmount).toBeNull();
    });

    it("RSD priliv - fxProdatoAmount OSTAJE null čak i kad je fxMode 'prodaj_sve' (dinarski priliv nikad nema prodaju)", async () => {
      const { biznis } = await napraviFirmu("Obrada 7a Rsd Prodaj Sve");
      await prisma.business.update({ where: { id: biznis.id }, data: { fxMode: "prodaj_sve" } });
      const klijent = await createClient(biznis.ownerId, {
        name: "Rsd Trade",
        address: "Negde 33",
        country: "RS",
        defaultCurrency: "RSD",
        defaultLang: "sr",
        defaultDueDays: 15,
      });
      await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "RSD",
        lang: "sr",
        issueDate: new Date("2026-01-01"),
        dueDays: 15,
        items: [{ desc: "Usluga", qty: 1, price: 1_800_000 }],
        status: "poslata",
        sentAt: new Date("2026-01-01"),
      });
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "18.000,00",
          valuta: "RSD",
          posiljaocPriliva: "Rsd Trade",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id, fxMode: "prodaj_sve", fxSellPercent: null }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.fxProdatoAmount).toBeNull();
    });

    it("mejl koji NE uđe u ceka_odobrenje (dvosmislen klijent, treba_pomoc) - fxProdatoAmount NIJE postavljen", async () => {
      const { biznis } = await napraviFirmu("Obrada 7a Treba Pomoc");
      await prisma.business.update({ where: { id: biznis.id }, data: { fxMode: "prodaj_sve" } });
      // DVA klijenta sa istim normalizovanim nazivom - obradiMejlBanke ne bira (treba_pomoc), isto kao
      // test "DVOSMISLEN pošiljalac" iznad.
      await createClient(biznis.ownerId, {
        name: "Dvosmislena Firma",
        address: "Negde 34",
        country: "RS",
        defaultCurrency: "EUR",
        defaultLang: "sr",
        defaultDueDays: 15,
      });
      await createClient(biznis.ownerId, {
        name: "dvosmislena   firma",
        address: "Negde 35",
        country: "RS",
        defaultCurrency: "EUR",
        defaultLang: "sr",
        defaultDueDays: 15,
      });
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "900,00",
          valuta: "EUR",
          posiljaocPriliva: "Dvosmislena Firma",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id, fxMode: "prodaj_sve", fxSellPercent: null }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;
      expect(ishod.status).toBe("treba_pomoc");

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.fxProdatoAmount).toBeNull();
    });
  });
});

describe("obradiMejlBanke - Korak 8h (prepoznavanje pravog obrasca banke u prilogu)", () => {
  it("poznat otisak (markeri za obavezne uloge devizno obaveštenja) - ostaje ceka_odobrenje", async () => {
    const { biznis } = await napraviFirmu("Obrada 8h Poznat Otisak");
    const klijent = await createClient(biznis.ownerId, {
      name: "Theta Trade",
      address: "Negde 40",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Theta Trade",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const pdfBajtovi = await sintetickiPdfSaMarkerima("Test obavestenje devizno poznato", MARKERI_DEVIZNO_PREPOZNAT);
    otisciZaCiscenje.push(izracunajOtisakObrasca(await izvuciPlanObrasca(pdfBajtovi)));
    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      {
        ...TELO_PRILIV(),
        attachments: [
          { fileName: "obavestenje.pdf", mimeType: "application/pdf", contentBase64: pdfBajtovi.toString("base64") },
        ],
      },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ceka_odobrenje");
  });

  it("nepoznat otisak (prilog bez markera za obavezne uloge) - ide u Treba pomoć", async () => {
    const { biznis } = await napraviFirmu("Obrada 8h Nepoznat Otisak");
    const klijent = await createClient(biznis.ownerId, {
      name: "Iota Trade",
      address: "Negde 41",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Iota Trade",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    // Bez OBRASCI_TEST_ULOGA markera - laznaMapaObrasca ne prepoznaje nijednu obaveznu ulogu.
    const pdfBajtovi = await sintetickiPdfSaMarkerima("Test obavestenje nepoznati otisak");
    otisciZaCiscenje.push(izracunajOtisakObrasca(await izvuciPlanObrasca(pdfBajtovi)));
    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      {
        ...TELO_PRILIV(),
        attachments: [
          { fileName: "obavestenje.pdf", mimeType: "application/pdf", contentBase64: pdfBajtovi.toString("base64") },
        ],
      },
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");
  });

  // Korak 8h NASTAVAK 3 (zadatak tačka 1, ispravka): priliv BEZ ikakvog priloženog PDF-a sad takođe ide u
  // Treba pomoć (ranije ponašanje - ulazak u ceka_odobrenje bez priloga - je UKINUTO: nema šta da se
  // popuni/pošalje na ekranu odobravanja ako banka nije poslala obrazac, zadatak tačka 2 "bez izuzetka").
  it("bez priloženog PDF-a - ide u Treba pomoć (nema šta da se popuni), bez sačuvanih bajtova priloga", async () => {
    const { biznis } = await napraviFirmu("Obrada 8h Bez Priloga");
    const klijent = await createClient(biznis.ownerId, {
      name: "Kappa Trade",
      address: "Negde 42",
      country: "RS",
      defaultCurrency: "EUR",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date("2026-01-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date("2026-01-01"),
    });
    mockProcitajMejlBanke.mockResolvedValueOnce({
      ok: true,
      rezultat: {
        banka: "Erste Bank",
        tip: "priliv",
        iznosTekst: "500,00",
        valuta: "EUR",
        posiljaocPriliva: "Kappa Trade",
        adresaZaOdgovor: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const sacuvan = await prisma.bankEmail.findUniqueOrThrow({
      where: { id: ishod.bankEmailId },
      include: { attachments: { select: { bajtovi: true } } },
    });
    expect(sacuvan.attachments.every((p) => p.bajtovi === null)).toBe(true);
  });
});

// Korak 7b: prepoznavanje odgovora banke na nalog za prodaju deviza - integracioni DB testovi (atomsko
// vezivanje, dupli odgovor). Uparivanje samo (bez baze) je testirano u mejl-banke-odgovor-banke.test.ts.
async function napraviNalogZaProdaju(
  businessId: string,
  delimicno?: Partial<{ status: string; fxProdatoAmount: number | null; fxKurs: number | null; replyTo: string }>,
): Promise<string> {
  const mejl = await prisma.bankEmail.create({
    data: {
      businessId,
      senderName: "Erste Bank",
      senderEmail: "obavestenja@erstebank.rs",
      subject: "Priliv na račun",
      body: "",
      receivedAt: new Date(),
      kind: "priliv",
      amount: 120_000,
      currency: "EUR",
      status: "poslato_banci",
      replyTo: "devizni.dokumenta@erstebank.rs",
      staSamUradio: [],
      sentAt: new Date(),
      fxProdatoAmount: 120_000,
      fxKurs: null,
      istorija: [{ label: "Mejl stigao", at: new Date().toISOString() }],
      ...delimicno,
    },
  });
  return mejl.id;
}

const TELO_ODGOVOR_PRODAJA = (telo?: Partial<{ from: string; subject: string; text: string; messageId: string }>) => ({
  from: "Erste Bank <devizni.dokumenta@erstebank.rs>",
  subject: "Re: Nalog za prodaju deviza",
  text: "Vaš nalog za prodaju deviza je primljen.",
  attachments: [] as { fileName: string }[],
  ...telo,
});

function mockOdgovorNaProdaju() {
  mockProcitajMejlBanke.mockResolvedValueOnce({
    ok: true,
    rezultat: {
      banka: "Erste Bank",
      tip: "odgovor_na_prodaju",
      iznosTekst: null,
      valuta: null,
      posiljaocPriliva: null,
      adresaZaOdgovor: null,
      staSamUradio: ["Pročitao sam mejl.", "Prepoznao sam odgovor na nalog za prodaju deviza."],
    },
  });
}

describe("obradiMejlBanke - Korak 7b (odgovor banke na nalog za prodaju deviza)", () => {
  it("tačno jedan kandidat - uparuje se: nalog dobija 'Banka odgovorila' u Istoriji, odgovor je ignorisano", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Jedan Kandidat");
    const nalogId = await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ignorisano");

    const odgovor = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(odgovor.kind).toBe("odgovor_na_prodaju");
    expect(odgovor.status).toBe("ignorisano");
    // Razlikuje "upareno" od "korisnik ručno ignorisao" za ekran (DetaljMejlaDesktop/Telefon.tsx).
    expect(odgovor.staSamUradio).toContain(recenicaUparen());

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    // fxKurs ostaje null i posle 7c - čitanje (mockProcitajKursIzOdgovora, podrazumevano "nije pročitano")
    // upisuje SAMO u Istoriju (procitaniKurs/procitanoDinari), nikad direktno u fxKurs (to radi tek
    // potvrdiKurs, posle korisnikovog klika - bank-emails-potvrda-kursa-db.test.ts).
    expect(nalog.fxKurs).toBeNull();
    expect(nalog.status).toBe("poslato_banci"); // status naloga se ne menja
    const istorija = nalog.istorija as { label: string; at: string; mejlOdgovoraId?: string; procitaniKurs?: number | null; procitanoDinari?: number | null }[];
    const dogadjaj = istorija.find((s) => s.label === "Banka odgovorila");
    expect(dogadjaj).toBeDefined();
    expect(dogadjaj?.mejlOdgovoraId).toBe(odgovor.id);
    expect(dogadjaj?.procitaniKurs).toBeNull();
    expect(dogadjaj?.procitanoDinari).toBeNull();
    expect(nalog.staSamUradio.at(-1)).toBe("Banka je odgovorila, ali kurs nisam uspeo da pročitam. Upiši ga ručno.");
  });

  it("nula kandidata - odgovor ide na treba_pomoc (Nepoznat tip)", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Nula Kandidata");
    mockOdgovorNaProdaju();

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    const odgovor = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(odgovor.staSamUradio).not.toContain(recenicaUparen());
  });

  it("dva kandidata (isti domen) - odgovor ide na treba_pomoc, nijedan nalog nije vezan", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Dva Kandidata");
    const nalog1 = await napraviNalogZaProdaju(biznis.id);
    const nalog2 = await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");

    for (const id of [nalog1, nalog2]) {
      const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id } });
      const istorija = nalog.istorija as { label: string }[];
      expect(istorija.find((s) => s.label === "Banka odgovorila")).toBeUndefined();
    }
  });

  it("domen pošiljaoca se ne poklapa (lookalike) - odgovor ide na treba_pomoc", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Pogresan Domen");
    await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();

    const ishod = await obradiMejlBanke(
      { id: biznis.id },
      TELO_ODGOVOR_PRODAJA({ from: "Lažna banka <devizni.dokumenta@erstebank.rs.evil.com>" }),
    );
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");
  });

  it("kandidat sa već upisanim kursom se ne računa - odgovor ide na treba_pomoc", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Kurs Vec Upisan");
    await napraviNalogZaProdaju(biznis.id, { fxKurs: 117.5 });
    mockOdgovorNaProdaju();

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");
  });

  it("dinarski priliv (fxProdatoAmount null) se ne računa - odgovor ide na treba_pomoc", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Dinarski");
    await napraviNalogZaProdaju(biznis.id, { fxProdatoAmount: null });
    mockOdgovorNaProdaju();

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");
  });

  it("replay - identičan odgovor (isti messageId) se ne duplira, nalog dobija SAMO JEDAN događaj", async () => {
    const { biznis } = await napraviFirmu("Obrada 7b Replay");
    const nalogId = await napraviNalogZaProdaju(biznis.id);
    const telo = TELO_ODGOVOR_PRODAJA({ messageId: "<ponovljen-odgovor@erstebank.rs>" });
    mockOdgovorNaProdaju();

    const prvi = await obradiMejlBanke({ id: biznis.id }, telo);
    expect(prvi.ishod).toBe("sacuvano");

    // Ponovna isporuka (webhook retry) ISTOG mejla - dedup provera (dedupeKey) je PRE AI poziva, zato
    // mockProcitajMejlBanke ne mora da se ponovo postavi (ne bi ni bio pozvan).
    const drugi = await obradiMejlBanke({ id: biznis.id }, telo);
    expect(drugi.ishod).toBe("duplikat");
    if (prvi.ishod !== "sacuvano" || drugi.ishod !== "duplikat") return;
    expect(drugi.bankEmailId).toBe(prvi.bankEmailId);

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    const istorija = nalog.istorija as { label: string }[];
    expect(istorija.filter((s) => s.label === "Banka odgovorila")).toHaveLength(1);
  });

  it("atomsko vezivanje: pokusajVezivanjeOdgovora vraća false (i NE upisuje događaj) ako je nalog u međuvremenu promenjen", async () => {
    const { pokusajVezivanjeOdgovora } = await import("./mejl-banke-odgovor-banke-db");
    const { biznis } = await napraviFirmu("Obrada 7b Izgubljena Trka");
    const nalogId = await napraviNalogZaProdaju(biznis.id);

    // Simulira konkurentnu promenu (npr. 7c je u međuvremenu upisao kurs) IZMEĐU uparivanja i atomskog upisa.
    await prisma.bankEmail.update({ where: { id: nalogId }, data: { fxKurs: 117.5 } });

    const uspeh = await pokusajVezivanjeOdgovora(nalogId, "mejl-fiktivan-id", new Date(), { kurs: null, dinari: null });
    expect(uspeh).toBe(false);

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    const istorija = nalog.istorija as { label: string }[];
    expect(istorija.find((s) => s.label === "Banka odgovorila")).toBeUndefined();
  });
});

// Korak 7c: AI čitanje kursa/dinara (mejl-banke-citanje-kursa.ts, mockProcitajKursIzOdgovora) SAMO kad je
// odgovor uparen - napraviNalogZaProdaju podrazumevano ima fxProdatoAmount=120_000 para (1.200,00 EUR).
describe("obradiMejlBanke - Korak 7c (čitanje kursa/dinara iz odgovora banke)", () => {
  it("AI čita dosledan kurs/dinare - upisuju se u Istoriju 'Banka odgovorila', staSamUradio dobija 'čekam tvoju potvrdu'", async () => {
    const { biznis } = await napraviFirmu("Obrada 7c Dosledno");
    const nalogId = await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();
    // 120.000 para (1.200,00 EUR) x 117,20 = 14.064.000 para = 140.640,00 RSD.
    mockProcitajKursIzOdgovora.mockResolvedValueOnce({
      ok: true,
      rezultat: { kursTekst: "117,20", dinariTekst: "140.640,00" },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ignorisano");

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    expect(nalog.fxKurs).toBeNull(); // fxKurs se upisuje SAMO posle korisnikove potvrde (potvrdiKurs).
    const istorija = nalog.istorija as { label: string; procitaniKurs?: number | null; procitanoDinari?: number | null }[];
    const dogadjaj = istorija.find((s) => s.label === "Banka odgovorila");
    expect(dogadjaj?.procitaniKurs).toBe(117.2);
    expect(dogadjaj?.procitanoDinari).toBe(14064000);
    expect(nalog.staSamUradio.at(-1)).toBe(
      "Banka je odgovorila. Pročitao sam kurs i iznos u dinarima, čekam tvoju potvrdu.",
    );
  });

  it("AI čita kurs/dinare koji NISU dosledni - tretira se kao 'nije pročitano' (Mb15)", async () => {
    const { biznis } = await napraviFirmu("Obrada 7c Nedosledno");
    const nalogId = await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();
    // 140.640,00 RSD je tačan iznos za kurs 117,20 - "1,00" je očigledno nedosledno.
    mockProcitajKursIzOdgovora.mockResolvedValueOnce({
      ok: true,
      rezultat: { kursTekst: "117,20", dinariTekst: "1,00" },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    const istorija = nalog.istorija as { label: string; procitaniKurs?: number | null; procitanoDinari?: number | null }[];
    const dogadjaj = istorija.find((s) => s.label === "Banka odgovorila");
    expect(dogadjaj?.procitaniKurs).toBeNull();
    expect(dogadjaj?.procitanoDinari).toBeNull();
    expect(nalog.staSamUradio.at(-1)).toBe("Banka je odgovorila, ali kurs nisam uspeo da pročitam. Upiši ga ručno.");
  });

  it("AI vraća samo jedan broj (drugi null) - tretira se kao 'nije pročitano'", async () => {
    const { biznis } = await napraviFirmu("Obrada 7c Delimicno");
    const nalogId = await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();
    mockProcitajKursIzOdgovora.mockResolvedValueOnce({
      ok: true,
      rezultat: { kursTekst: "117,20", dinariTekst: null },
    });

    await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    const istorija = nalog.istorija as { label: string; procitaniKurs?: number | null; procitanoDinari?: number | null }[];
    const dogadjaj = istorija.find((s) => s.label === "Banka odgovorila");
    expect(dogadjaj?.procitaniKurs).toBeNull();
    expect(dogadjaj?.procitanoDinari).toBeNull();
  });

  it("AI poziv za kurs padne (ok:false) - tretira se kao 'nije pročitano', mejl se NE gubi", async () => {
    const { biznis } = await napraviFirmu("Obrada 7c Greska Servisa");
    const nalogId = await napraviNalogZaProdaju(biznis.id);
    mockOdgovorNaProdaju();
    mockProcitajKursIzOdgovora.mockResolvedValueOnce({ ok: false, razlog: "greška servisa" });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ignorisano"); // uparivanje samo nije pogođeno padom AI poziva za kurs.

    const nalog = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalogId } });
    const istorija = nalog.istorija as { label: string; procitaniKurs?: number | null; procitanoDinari?: number | null }[];
    const dogadjaj = istorija.find((s) => s.label === "Banka odgovorila");
    expect(dogadjaj).toBeDefined();
    expect(dogadjaj?.procitaniKurs).toBeNull();
    expect(dogadjaj?.procitanoDinari).toBeNull();
  });

  it("odgovor NIJE uparen (treba_pomoc) - AI za kurs se NE poziva", async () => {
    const { biznis } = await napraviFirmu("Obrada 7c Neuparen");
    mockOdgovorNaProdaju(); // nema naloga - neupareno

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_ODGOVOR_PRODAJA());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("treba_pomoc");
    expect(mockProcitajKursIzOdgovora).not.toHaveBeenCalled();
  });

  // Korak 8b: PDF prilog (plumbing do AI čitanja), dedupe po oznaci transakcije, forenzička napomena -
  // AI čitanje je i ovde MOCK-ovano (isto kao sve iznad), zato se ovde provera svodi na: (1) da
  // obradiMejlBanke stvarno PROSLEĐUJE bajtove STVARNOG (byte-sniffed) PDF priloga procitajMejlBanke, (2)
  // da DB sloj ispravno koristi nova polja iz (mock) AI rezultata.
  describe("Korak 8b - PDF prilog, dedupe po oznaci, forenzika", () => {
    const PRAVI_PDF_BASE64 = Buffer.from("%PDF-1.4\nprobno obaveštenje\n%%EOF").toString("base64");

    it("prilog koji je STVARAN PDF (byte-sniffing) se prosleđuje procitajMejlBanke kao pdfPrilozi", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b PDF prilog");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      await obradiMejlBanke(
        { id: biznis.id },
        {
          ...TELO_PRILIV({ subject: "Priliv sa PDF prilogom" }),
          attachments: [{ fileName: "obavestenje.pdf", mimeType: "application/pdf", contentBase64: PRAVI_PDF_BASE64 }],
        },
      );

      const poziv = mockProcitajMejlBanke.mock.calls[0][0];
      expect(poziv.pdfPrilozi).toHaveLength(1);
      expect(Buffer.isBuffer(poziv.pdfPrilozi[0])).toBe(true);
      expect(poziv.pdfPrilozi[0].toString("latin1")).toContain("%PDF-");
    });

    it("prilog koji NIJE pravi PDF (ne prolazi byte-sniffing) se NE prosleđuje kao pdfPrilozi", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b lazan PDF prilog");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          staSamUradio: [],
        },
      });

      await obradiMejlBanke(
        { id: biznis.id },
        {
          ...TELO_PRILIV({ subject: "Priliv sa lažnim PDF prilogom" }),
          attachments: [
            {
              fileName: "obavestenje.pdf",
              mimeType: "application/pdf",
              contentBase64: Buffer.from("ovo nije pdf, samo tekst").toString("base64"),
            },
          ],
        },
      );

      const poziv = mockProcitajMejlBanke.mock.calls[0][0];
      expect(poziv.pdfPrilozi).toEqual([]);
    });

    it("oznakaTransakcije pročitana iz (mock) PDF-a - drugi mejl SA ISTOM oznakom je duplikat, ne pravi nov red", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b dedupe oznaka");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          oznakaTransakcije: "FT123456",
          staSamUradio: [],
        },
      });
      const prvi = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV({ subject: "Prvi mejl o prilivu" }));
      expect(prvi.ishod).toBe("sacuvano");
      if (prvi.ishod !== "sacuvano") return;

      // Telo DRUGOG mejla je namerno RAZLIČITO (drugačiji heš-dedupe gore ne bi uhvatio duplikat), ali AI
      // čitanje (mock) prepoznaje ISTU oznaku transakcije - mora i dalje biti prepoznato kao duplikat.
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          oznakaTransakcije: "FT123456",
          staSamUradio: [],
        },
      });
      const drugi = await obradiMejlBanke(
        { id: biznis.id },
        TELO_PRILIV({ subject: "Drugi mejl, blago drugačiji tekst, ISTA oznaka" }),
      );
      expect(drugi).toEqual({ ishod: "duplikat", bankEmailId: prvi.bankEmailId });
    });

    it("neslaganje iznosa/valute (PDF vs. telo) - jedan red u istoriji BEZ ličnih podataka, iznos je IZ PDF-a", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b neslaganje");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00", // "iz PDF-a" (simulirano) - citanje.ts garantuje da je PDF vrednost kad se razlikuje.
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          neslaganjeIznosValuta: true,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      const istorija = mejl.istorija as { label: string; at: string }[];
      expect(istorija).toHaveLength(2);
      expect(istorija[1].label).toBe(
        "Iznos/valuta iz PDF-a i tela mejla se razlikuju - uzeta je vrednost iz PDF-a.",
      );
      expect(mejl.amount).toBe(50_000);
      expect(mejl.currency).toBe("EUR");
    });

    it("bez neslaganja - istorija ima SAMO jedan red ('Mejl stigao'), kao pre Koraka 8b", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b bez neslaganja");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          neslaganjeIznosValuta: false,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.istorija).toHaveLength(1);
    });

    it("datumValute/oznakaTransakcije/brojReferentni/brojDeviznogRacuna iz (mock) PDF-a se surovaju u staSamUradio (nema trajne kolone)", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b prolazni podaci");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          // Bankin PDF datum VEĆ ima tačku na kraju (ispravka posle prvog stvarnog testa - bez
          // recenicaDatumValute ovo bi dalo dvostruku tačku "11.12.2026..").
          datumValute: "11.12.2026.",
          oznakaTransakcije: "FT999TEST",
          brojReferentni: "123",
          brojDeviznogRacuna: "908-5500000",
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.staSamUradio).toContain("Datum valute: 11.12.2026.");
      expect(mejl.staSamUradio).not.toContain("Datum valute: 11.12.2026..");
      expect(mejl.staSamUradio).toContain("Oznaka transakcije: FT999TEST.");
      expect(mejl.staSamUradio).toContain("REF: 123.");
      expect(mejl.staSamUradio).toContain("Broj deviznog računa: 908-5500000.");
    });

    it("datumValute BEZ tačke na kraju ne dobija dve tačke (recenicaDatumValute dodaje tačno jednu)", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b datum bez tacke");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          datumValute: "11.12.2026",
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.staSamUradio).toContain("Datum valute: 11.12.2026.");
    });

    it("REF broj NE ulazi u dedupe - drugi mejl sa ISTOM oznakom ali RAZLIČITIM REF je i dalje duplikat", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b REF ne ulazi u dedupe");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          oznakaTransakcije: "FT555REF",
          brojReferentni: "111",
          staSamUradio: [],
        },
      });
      const prvi = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV({ subject: "Prvi mejl, REF 111" }));
      expect(prvi.ishod).toBe("sacuvano");
      if (prvi.ishod !== "sacuvano") return;

      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaOdgovor: null,
          oznakaTransakcije: "FT555REF",
          brojReferentni: "999",
          staSamUradio: [],
        },
      });
      const drugi = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV({ subject: "Drugi mejl, REF 999, ISTA oznaka" }));
      expect(drugi).toEqual({ ishod: "duplikat", bankEmailId: prvi.bankEmailId });
    });

    // Korak 9i-1 (ZAMENJUJE Korak 8g): replyTo je sad BUKVALNO pročitana adresa uloge (devizni priliv),
    // NIKAD pogađana. adresaZaKonsultacije ima NAMERNO drugačiji domen - dokaz (tačka 4 zadatka) da se ta
    // adresa NIKAD ne koristi kao primalac slanja dokumenata, čak i kad je jedina "druga" adresa u mejlu.
    it("adresaZaDevizniPriliv (NE adresaZaKonsultacije) je adresa koja se STVARNO koristi za slanje", async () => {
      const { biznis } = await napraviFirmu("Obrada 8b dve adrese");
      mockProcitajMejlBanke.mockResolvedValueOnce({
        ok: true,
        rezultat: {
          banka: "Erste Bank",
          tip: "priliv",
          iznosTekst: "500,00",
          valuta: "EUR",
          posiljaocPriliva: "Nepostojeća Firma DOO",
          adresaZaDevizniPriliv: "dokumentacija@erstebank.rs", // isti domen kao pošiljalac (erstebank.rs).
          adresaZaDinarskiPriliv: null,
          adresaZaProdajuDeviza: null,
          adresaZaKonsultacije: "kurs@nekadrugabanka.rs", // NAMERNO drugi domen - nikad ne sme da postane replyTo.
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
      expect(ishod.ishod).toBe("sacuvano");
      if (ishod.ishod !== "sacuvano") return;

      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
      expect(mejl.replyTo).toBe("dokumentacija@erstebank.rs");
      expect(mejl.replyTo).not.toBe("kurs@nekadrugabanka.rs");
    });
  });
});
