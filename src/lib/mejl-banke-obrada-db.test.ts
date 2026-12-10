// Mejlovi banke - obrada (Korak "Mejlovi banke 2") - integracioni test (aik_test), isti obrazac kao
// prijem-mejla-db.test.ts: AI čitanje (mejl-banke-citanje.ts) je MOCK-ovano, baza je STVARNA.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { createClient } from "./clients";
import { createInvoiceWithHistory } from "./invoices";
import { izracunajFxProdajuAutomatski } from "./mejl-banke-auto-slanje";

const mockProcitajMejlBanke = vi.fn();
vi.mock("./mejl-banke-citanje", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./mejl-banke-citanje")>();
  return { ...stvarno, procitajMejlBanke: mockProcitajMejlBanke };
});

const { obradiMejlBanke, NAJVISE_MEJLOVA_BANKE_NA_SAT } = await import("./mejl-banke-obrada-db");
const { normalizujNazivZaPoredjenje } = await import("./mejl-banke-obrada-db");

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

const napravljeniKorisnici: string[] = [];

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
});

beforeEach(() => {
  mockProcitajMejlBanke.mockReset();
});

const TELO_PRILIV = (telo?: Partial<{ from: string; subject: string; text: string; messageId: string }>) => ({
  from: "Erste Bank <obavestenja@erstebank.rs>",
  subject: "Priliv na račun",
  text: "Obaveštavamo vas da je evidentiran priliv.",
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
        odgovoriNa: null,
        staSamUradio: ["Pročitao sam mejl."],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
    expect(ishod.ishod).toBe("sacuvano");
    if (ishod.ishod !== "sacuvano") return;
    expect(ishod.status).toBe("ceka_odobrenje");

    const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: ishod.bankEmailId } });
    expect(mejl.status).toBe("ceka_odobrenje");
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
        odgovoriNa: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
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
        odgovoriNa: null,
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
        odgovoriNa: null,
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
        odgovoriNa: "dokumenta@erstebank.rs",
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
        odgovoriNa: null,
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
        odgovoriNa: null,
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
        odgovoriNa: null,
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
        odgovoriNa: null,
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
        odgovoriNa: null,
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
        odgovoriNa: null,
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
    await prisma.business.update({ where: { id: biznis.id }, data: { autoSendMode: "auto" } });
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
        odgovoriNa: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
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
        odgovoriNa: null,
        staSamUradio: [],
      },
    });

    const ishod = await obradiMejlBanke({ id: biznis.id }, TELO_PRILIV());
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
          odgovoriNa: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id, fxMode: "prodaj_sve", fxSellPercent: null }, TELO_PRILIV());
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
          odgovoriNa: null,
          staSamUradio: [],
        },
      });

      const ishod = await obradiMejlBanke({ id: biznis.id, fxMode: "prodaj_deo", fxSellPercent: 33 }, TELO_PRILIV());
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
          odgovoriNa: null,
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
          odgovoriNa: null,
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
          odgovoriNa: null,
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
