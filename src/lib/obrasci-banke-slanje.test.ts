// Korak "Mejlovi banke 8h" - testovi za obrasci-banke-slanje.ts (priprema STVARNIH priloga pri slanju).
// Integracioni test (aik_test, isti princip kao mejl-banke-auto-slanje-db.test.ts) - sintetički PDF
// prilog (FAKE_MAPA_OBRASCA=1), bez ičeg stvarnog. Pokriva zadatak tačku 5: "prilog je popunjen pravi
// obrazac" i "devizni dobija i Obaveštenje i Zahtev".
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { addAccount } from "./bank-accounts";
import { createClient } from "./clients";
import { createInvoiceWithHistory } from "./invoices";
import { izvuciPlanObrasca, izracunajOtisakObrasca } from "./obrasci/plan-obrasca";
import { pripremiPravePrilogeZaSlanje, RAZLOG_NEMA_OBRASCA, RAZLOG_NEMA_POTPISA } from "./obrasci-banke-slanje";

// 1x1 crn piksel PNG (javno poznata najmanja moguća PNG slika, isti fiksturni oblik kao popuni-obrazac.test.ts)
// - SAMO za test, nije prava slika potpisa.
const PROBNA_SLIKA_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

beforeEach(() => {
  process.env.FAKE_MAPA_OBRASCA = "1";
  process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "OK";
});
afterEach(() => {
  delete process.env.FAKE_MAPA_OBRASCA;
  delete process.env.FAKE_VIZUELNA_PROVERA_POPUNE;
});

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

const napravljeniKorisnici: string[] = [];
const otisciZaCiscenje: string[] = [];

afterAll(async () => {
  if (napravljeniKorisnici.length > 0) await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
  if (otisciZaCiscenje.length > 0) await prisma.formTemplate.deleteMany({ where: { fingerprint: { in: otisciZaCiscenje } } });
});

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

// Korak 8h ISPRAVKE (zadatak tačka 1): pripremiPravePrilogeZaSlanje sad BLOKIRA bez sačuvanog potpisa firme
// (RAZLOG_NEMA_POTPISA) - testovi koji proveravaju uspešno slanje moraju prvo sačuvati potpis, isti oblik
// fikstura kao popuni-obrazac.test.ts (direktan upis u businessSignature, bez validacija-png.ts - ovde se
// testira SAMO da li je potpis upisan/blokiran, ne i sama validacija PNG-a).
async function sacuvajTestPotpis(businessId: string) {
  await prisma.businessSignature.create({ data: { businessId, png: new Uint8Array(PROBNA_SLIKA_PNG) } });
}

async function sintetickiPdfSaMarkerima(natpis: string, markeri: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 300]);
  page.drawText(natpis, { x: 10, y: 280, size: 10 });
  // Markeri ispod ciljnih TACKA pravougaonika (y<=230, ne iznad 150) - da tekst markera ne PREKLAPA metu
  // upisa (ista zamka kao u popuni-obrazac.test.ts - "bezPreklapanjaSaPostojecimTekstom" bi inače pukao).
  markeri.forEach((marker, i) => page.drawText(marker, { x: 10, y: 150 - i * 15, size: 6 }));
  return Buffer.from(await doc.save());
}

const MARKERI_DEVIZNO = [
  "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:230:40:15:0.9",
  "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:60:230:40:15:0.9",
  "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:110:230:40:15:0.9",
  "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:160:230:60:15:0.9",
  // Korak 8h ISPRAVKE (zadatak tačka 1): mesto za potpis, van svih ostalih ciljnih pravougaonika/markera.
  "OBRASCI_TEST_ULOGA:potpis:TACKA:0:300:230:150:50:0.9",
];
const MARKERI_DINARSKO = [...MARKERI_DEVIZNO, "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:10:200:150:15:0.9"];

async function dodajPrilogObrasca(bankEmailId: string, bajtovi: Buffer) {
  await prisma.bankEmailAttachment.create({
    data: { bankEmailId, naziv: "obavestenje.pdf", velicina: bajtovi.length, bajtovi: new Uint8Array(bajtovi) },
  });
  otisciZaCiscenje.push(izracunajOtisakObrasca(await izvuciPlanObrasca(bajtovi)));
}

async function napraviMejl(businessId: string, podaci: { amount: number; currency: string; fxProdatoAmount?: number | null }) {
  return prisma.bankEmail.create({
    data: {
      businessId,
      senderName: "Erste Bank",
      senderEmail: "obavestenja@erstebank.rs",
      replyTo: "obavestenja@erstebank.rs",
      subject: "Obaveštenje o prilivu",
      body: "",
      receivedAt: new Date(),
      kind: "priliv",
      amount: podaci.amount,
      currency: podaci.currency,
      fxProdatoAmount: podaci.fxProdatoAmount ?? null,
      status: "ceka_odobrenje",
    },
  });
}

describe("pripremiPravePrilogeZaSlanje", () => {
  it("devizni priliv - dobija i Obaveštenje i Zahtev, oba su stvarno popunjeni obrasci", async () => {
    const { korisnik, biznis } = await napraviFirmu("Slanje Devizni DOO");
    await prisma.business.update({ where: { id: biznis.id }, data: { phone: "011/000-0000" } });
    await sacuvajTestPotpis(biznis.id);
    await addAccount(korisnik.id, {
      type: "devizni",
      currency: "EUR",
      bank: "Test Banka",
      iban: "RS35123456789012345678",
      swift: "TESTRS22",
      isDefault: true,
    });
    await addAccount(korisnik.id, { type: "RSD", currency: "RSD", bank: "Test Banka", number: "160000001234567890", isDefault: true });

    const pdfPriloga = await sintetickiPdfSaMarkerima("Devizno obavestenje slanje", MARKERI_DEVIZNO);
    // Korak 9i-2: Zahtev se pravi SAMO kad je fxProdatoAmount non-null (korisnik je izabrao prodaju na
    // ekranu odobravanja) - ovde simuliramo izbor "Prodaj ceo iznos" (pun iznos priliva).
    const mejl = await napraviMejl(biznis.id, { amount: 191_997, currency: "EUR" });
    await dodajPrilogObrasca(mejl.id, pdfPriloga);

    const rezultat = await pripremiPravePrilogeZaSlanje(korisnik.id, { ...mejl, invoice: null }, null, 191_997);

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.prilozi).toHaveLength(2);
    expect(rezultat.prilozi[0].naziv).toBe("Obaveštenje o prilivu.pdf");
    expect(rezultat.prilozi[1].naziv).toBe("Zahtev za prodaju deviza.pdf");

    const planObavestenja = await izvuciPlanObrasca(rezultat.prilozi[0].bajtovi);
    expect(planObavestenja.tekstualneStavke.map((s) => s.tekst).join(" ")).toContain("1919,97");

    const planZahteva = await izvuciPlanObrasca(rezultat.prilozi[1].bajtovi);
    const tekstZahteva = planZahteva.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekstZahteva).toContain(biznis.name);
    // Zadatak tačka 3: pun iznos priliva (ne prazno) - fxProdatoAmount je eksplicitno prosleđen iznad.
    expect(tekstZahteva).toContain("1919.97");
    // Zadatak tačka 4: valuta iz priliva (EUR ovde), ne fiksna vrednost.
    expect(tekstZahteva).toContain("EUR");
  });

  it("devizni priliv, valuta USD - Zahtev ispisuje USD, ne podrazumevanu vrednost (zadatak tačka 4)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Slanje Devizni USD DOO");
    await prisma.business.update({ where: { id: biznis.id }, data: { phone: "011/000-0000" } });
    await sacuvajTestPotpis(biznis.id);
    await addAccount(korisnik.id, {
      type: "devizni",
      currency: "USD",
      bank: "Test Banka",
      iban: "RS35123456789012345679",
      swift: "TESTRS22",
      isDefault: true,
    });

    const pdfPriloga = await sintetickiPdfSaMarkerima("Devizno obavestenje slanje USD", MARKERI_DEVIZNO);
    const mejl = await napraviMejl(biznis.id, { amount: 24_528, currency: "USD" });
    await dodajPrilogObrasca(mejl.id, pdfPriloga);

    const rezultat = await pripremiPravePrilogeZaSlanje(korisnik.id, { ...mejl, invoice: null }, null, 24_528);

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const planZahteva = await izvuciPlanObrasca(rezultat.prilozi[1].bajtovi);
    expect(planZahteva.tekstualneStavke.map((s) => s.tekst).join(" ")).toContain("USD");
  });

  it("devizni priliv bez telefona firme - ok:false, blokira se (zadatak tačka 5)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Slanje Devizni Bez Telefona DOO");
    await sacuvajTestPotpis(biznis.id);

    const pdfPriloga = await sintetickiPdfSaMarkerima("Devizno obavestenje bez telefona", MARKERI_DEVIZNO);
    const mejl = await napraviMejl(biznis.id, { amount: 191_997, currency: "EUR" });
    await dodajPrilogObrasca(mejl.id, pdfPriloga);

    const rezultat = await pripremiPravePrilogeZaSlanje(korisnik.id, { ...mejl, invoice: null }, null, 191_997);

    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.razlog).toMatch(/telefon/i);
  });

  it("dinarski priliv - samo Obaveštenje, sa partijom knjiženja upisanom u pravi obrazac", async () => {
    const { korisnik, biznis } = await napraviFirmu("Slanje Dinarski DOO");
    await sacuvajTestPotpis(biznis.id);

    const pdfPriloga = await sintetickiPdfSaMarkerima("Dinarsko obavestenje slanje", MARKERI_DINARSKO);
    const mejl = await napraviMejl(biznis.id, { amount: 2_711_367_8, currency: "RSD" });
    await dodajPrilogObrasca(mejl.id, pdfPriloga);

    const rezultat = await pripremiPravePrilogeZaSlanje(korisnik.id, { ...mejl, invoice: null }, "160-0000000000000-02", null);

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.prilozi).toHaveLength(1);
    expect(rezultat.prilozi[0].naziv).toBe("Obaveštenje o prilivu.pdf");

    const plan = await izvuciPlanObrasca(rezultat.prilozi[0].bajtovi);
    expect(plan.tekstualneStavke.map((s) => s.tekst).join(" ")).toContain("160-0000000000000-02");
  });

  // Korak 8h ISPRAVKE (zadatak tačka 2): kad je priliv POVEZAN sa fakturom, broj i godina fakture moraju da
  // se upišu na Obaveštenje (iz same fakture, ne izmišljeno) - umesto prazno kao u testu iznad.
  it("priliv povezan sa fakturom - broj i godina fakture se upisuju u Obaveštenje", async () => {
    const { korisnik, biznis } = await napraviFirmu("Slanje Sa Fakturom DOO");
    await sacuvajTestPotpis(biznis.id);
    const klijent = await createClient(korisnik.id, {
      name: "Test Klijent Sa Fakturom",
      address: "Negde 1",
      country: "RS",
      defaultCurrency: "RSD",
      defaultLang: "sr",
      defaultDueDays: 15,
    });
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "RSD",
      lang: "sr",
      issueDate: new Date("2026-12-01"),
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 271_136_78 }],
      status: "poslata",
      sentAt: new Date("2026-12-01"),
    });

    const pdfPriloga = await sintetickiPdfSaMarkerima("Dinarsko obavestenje sa fakturom", MARKERI_DINARSKO);
    const mejl = await napraviMejl(biznis.id, { amount: 2_711_367_8, currency: "RSD" });
    await dodajPrilogObrasca(mejl.id, pdfPriloga);

    const rezultat = await pripremiPravePrilogeZaSlanje(
      korisnik.id,
      { ...mejl, invoice: { id: faktura.id, number: faktura.number } },
      "160-0000000000000-02",
      null,
    );

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const plan = await izvuciPlanObrasca(rezultat.prilozi[0].bajtovi);
    const tekst = plan.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekst).toContain(faktura.number);
    expect(tekst).toContain("2026");
  });

  // Korak 8h ISPRAVKE (zadatak tačka 1): bez sačuvanog potpisa firme, slanje se blokira (ne šalje se tiho
  // bez potpisa) - isto za dinarski priliv (ovde) kao i za devizni (gore).
  it("nema sačuvanog potpisa firme - ok:false, RAZLOG_NEMA_POTPISA (ne šalje se ništa)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Slanje Bez Potpisa DOO");

    const pdfPriloga = await sintetickiPdfSaMarkerima("Dinarsko obavestenje bez potpisa", MARKERI_DINARSKO);
    const mejl = await napraviMejl(biznis.id, { amount: 100_000, currency: "RSD" });
    await dodajPrilogObrasca(mejl.id, pdfPriloga);

    const rezultat = await pripremiPravePrilogeZaSlanje(korisnik.id, { ...mejl, invoice: null }, "160-0000000000000-02", null);

    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.razlog).toBe(RAZLOG_NEMA_POTPISA);
  });

  // Korak 8h NASTAVAK 3 (zadatak tačka 2, Odluka): kad bankin PDF prilog nije sačuvan, aplikacija NIKAD ne
  // šalje sopstveni imitiran dokument (ni ime-samo) - vraća RAZLOG_NEMA_OBRASCA, pozivalac (odobriISaljiAction)
  // tad prebacuje mejl na "Treba pomoć" umesto slanja.
  it("obrazac u prilogu nije sačuvan (bajtovi nedostaju) - ok:false, RAZLOG_NEMA_OBRASCA (ne šalje se ništa)", async () => {
    const { biznis, korisnik } = await napraviFirmu("Slanje Bez Priloga DOO");
    const mejl = await napraviMejl(biznis.id, { amount: 100_000, currency: "EUR" });

    const rezultat = await pripremiPravePrilogeZaSlanje(korisnik.id, { ...mejl, invoice: null }, null, null);

    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.razlog).toBe(RAZLOG_NEMA_OBRASCA);
  });
});
