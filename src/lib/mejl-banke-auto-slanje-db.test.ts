// Mejlovi banke, Korak 6c ("automatska obrada (srž)") - integracioni test (aik_test), isti obrazac kao
// bank-emails-odobri-db.test.ts/mejl-banke-obrada-db.test.ts: STVARNA baza, posaljiMejlBanci/
// posaljiRazvojniMejl (mail.ts) su MOCK-ovani (bez toga bi test samo gledao console.log).
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { createClient, type KlijentPodaci } from "./clients";
import { createInvoiceWithHistory } from "./invoices";

// vi.hoisted (ne samo "const x = vi.fn()") - "./invoices.ts" (uvezen ispod, preko createInvoiceWithHistory)
// SAM uvozi "./mail" na vrhu, pa bi factory ispod inače pucao na TDZ (ReferenceError) čim se "./invoices"
// uveze, PRE nego što bi običan top-level const stigao da se izvrši.
const { mockPosaljiMejlBanci, mockPosaljiRazvojniMejl } = vi.hoisted(() => ({
  mockPosaljiMejlBanci: vi.fn(),
  mockPosaljiRazvojniMejl: vi.fn(),
}));
vi.mock("./mail", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./mail")>();
  return { ...stvarno, posaljiMejlBanci: mockPosaljiMejlBanci, posaljiRazvojniMejl: mockPosaljiRazvojniMejl };
});

const { pokusajAutomatskoSlanje } = await import("./mejl-banke-auto-slanje-db");
const { oznaciMejlPoslatimAutomatski } = await import("./bank-emails-odobri-db");

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

const napravljeniKorisnici: string[] = [];

async function napraviFirmu(
  naziv: string,
  podesavanja: Partial<{
    autoSendMode: string;
    fxMode: string;
    fxSellPercent: number | null;
    contactEmail: string | null;
    confirmedBankDomains: string[];
  }> = {},
) {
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
  let biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  // Korak 8g verifikacija (zadatak tačka 3a) - testovi ovde simuliraju banku na erstebank.rs (isti domen
  // kao ostatak projekta) - podrazumevano VEĆ "ručno potvrđen", da postojeći testovi automatskog slanja ne
  // moraju svi da prolaze kroz simulirano ručno slanje samo da bi stigli do uslova koji stvarno testiraju.
  // Testovi koji baš proveravaju OVAJ uslov eksplicitno prosleđuju [] ili drugi domen.
  biznis = await prisma.business.update({
    where: { id: biznis.id },
    data: { confirmedBankDomains: ["erstebank.rs"], ...podesavanja },
  });
  return { korisnik, biznis };
}

function klijentPodaci(name: string, ostalo: Partial<KlijentPodaci> = {}): KlijentPodaci {
  return { name, address: "", country: "", defaultCurrency: "EUR", defaultLang: "sr", defaultDueDays: 7, ...ostalo };
}

afterAll(async () => {
  await prisma.bankEmailAttachment.deleteMany({ where: { bankEmail: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.bankEmail.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoiceEvent.deleteMany({ where: { invoice: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

beforeEach(() => {
  mockPosaljiMejlBanci.mockReset().mockResolvedValue(undefined);
  mockPosaljiRazvojniMejl.mockReset().mockResolvedValue(undefined);
});

const SENDER = "obavestenja@erstebank.rs";
const PRIMLJENO = new Date("2026-12-01T09:00:00.000Z");

async function napraviMejlCekaOdobrenje(ulaz: {
  businessId: string;
  clientId: string;
  invoiceId?: string | null;
  amount?: number | null;
  currency?: string | null;
  replyTo?: string;
  senderEmail?: string;
}) {
  return prisma.bankEmail.create({
    data: {
      businessId: ulaz.businessId,
      senderName: "Erste Bank",
      senderEmail: ulaz.senderEmail ?? SENDER,
      posiljaocNaziv: "Acme Inc.",
      subject: "Priliv na račun",
      body: "",
      receivedAt: PRIMLJENO,
      kind: "priliv",
      amount: ulaz.amount !== undefined ? ulaz.amount : 120_000,
      currency: ulaz.currency !== undefined ? ulaz.currency : "EUR",
      clientId: ulaz.clientId,
      invoiceId: ulaz.invoiceId ?? null,
      status: "ceka_odobrenje",
      replyTo: ulaz.replyTo ?? SENDER,
      staSamUradio: ["Pronašao sam klijenta."],
    },
  });
}

function ulazOd(mejl: Awaited<ReturnType<typeof napraviMejlCekaOdobrenje>>, invoiceNumber: string | null = null) {
  return {
    businessId: mejl.businessId,
    bankEmailId: mejl.id,
    clientId: mejl.clientId!,
    subject: mejl.subject,
    amount: mejl.amount,
    currency: mejl.currency,
    invoiceId: mejl.invoiceId,
    invoiceNumber,
    posiljaocNaziv: mejl.posiljaocNaziv,
    replyTo: mejl.replyTo,
    senderEmail: mejl.senderEmail,
    receivedAt: mejl.receivedAt,
    staSamUradio: mejl.staSamUradio,
  };
}

describe("pokusajAutomatskoSlanje - efektivni režim", () => {
  it("efektivni režim 'ask' (opšte podešavanje) - ćutanje, ceka_odobrenje, bez slanja, bez Istorije", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Ask", { autoSendMode: "ask" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect(posle.istorija).toBeNull();
  });

  it("klijent 'auto' je izuzetak uz opšte 'ask' - šalje se", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Izuzetak 1", { autoSendMode: "ask" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    await prisma.client.update({ where: { id: klijent.id }, data: { autoSendMode: "auto" } });
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("poslato_automatski");
    expect(mockPosaljiMejlBanci).toHaveBeenCalledTimes(1);
  });

  it("klijent 'ask' je izuzetak uz opšte 'auto' - ne šalje se, ostaje ceka_odobrenje (bez razloga - 'ask' ćuti)", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Izuzetak 2", { autoSendMode: "auto" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    await prisma.client.update({ where: { id: klijent.id }, data: { autoSendMode: "ask" } });
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();
  });
});

describe("pokusajAutomatskoSlanje - uspešno slanje i devize (zadatak tačka B/C)", () => {
  // Korak 8g (zadatak tačka 4): dinarski priliv zahteva partiju knjiženja, koja se unosi SAMO ručno na
  // ekranu odobravanja - zato dinarski NIKAD ne kvalifikuje se za automatsko slanje, čak ni uz
  // autoSendMode "auto" (ranije je ovde prolazio - namerna izmena ponašanja).
  it("dinarski priliv - NIKAD automatski (partija knjiženja zahteva ručni unos) - ostaje ceka_odobrenje", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Dinarski", { autoSendMode: "auto" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "RSD",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 5_000_00 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({
      businessId: biznis.id,
      clientId: klijent.id,
      invoiceId: faktura.id,
      amount: 5_000_00,
      currency: "RSD",
    });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/partiju knjiženja/);

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({ where: { id: faktura.id } });
    expect(fakturaPosle.status).toBe("poslata"); // nepromenjena.
    const income = await prisma.income.findFirst({ where: { invoiceId: faktura.id } });
    expect(income).toBeNull();
  });

  it("devizni priliv, fxMode 'prodaj_sve' - fxProdatoAmount je ceo iznos", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Prodaj Sve", { autoSendMode: "auto", fxMode: "prodaj_sve" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("poslato_automatski");
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.fxProdatoAmount).toBe(120_000);
    expect(posle.fxKurs).toBeNull(); // kurs se saznaje kasnije (zadatak tačka C), nije deo ovog koraka.
  });

  it("devizni priliv, fxMode 'prodaj_deo' (50%) - fxProdatoAmount je polovina", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Prodaj Deo", {
      autoSendMode: "auto",
      fxMode: "prodaj_deo",
      fxSellPercent: 50,
    });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("poslato_automatski");
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.fxProdatoAmount).toBe(60_000);
  });

  it("devizni priliv, fxMode 'proknjizi' - fxProdatoAmount null", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Proknjizi", { autoSendMode: "auto", fxMode: "proknjizi" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("poslato_automatski");
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.fxProdatoAmount).toBeNull();
  });
});

describe("pokusajAutomatskoSlanje - blokade (zadatak tačka A) - ostaje ceka_odobrenje, JEDNA stavka u Istoriji", () => {
  async function pripremi(naziv: string) {
    const { biznis } = await napraviFirmu(naziv, { autoSendMode: "auto" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    return { biznis, klijent, faktura };
  }

  it("iznos/valuta nepoznati - blokada, razlog u Istoriji", async () => {
    const { biznis, klijent, faktura } = await pripremi("Auto Firma Blok Iznos");
    const mejl = await napraviMejlCekaOdobrenje({
      businessId: biznis.id,
      clientId: klijent.id,
      invoiceId: faktura.id,
      amount: null,
      currency: null,
    });
    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/iznos ili valuta/);
  });

  it("faktura nije povezana (invoiceId null) - blokada", async () => {
    const { biznis, klijent } = await pripremi("Auto Firma Blok Faktura");
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: null });
    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, null));
    expect(status).toBe("ceka_odobrenje");
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/nije povezan sa fakturom/);
  });

  it("adresa za odgovor je lookalike domen - blokada (zadatak tačka A4)", async () => {
    const { biznis, klijent, faktura } = await pripremi("Auto Firma Blok Adresa");
    const mejl = await napraviMejlCekaOdobrenje({
      businessId: biznis.id,
      clientId: klijent.id,
      invoiceId: faktura.id,
      replyTo: "devizni@erste-bank.rs", // crtica ubačena - NIJE isti domen kao senderEmail.
    });
    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/adresa za odgovor se razlikuje/);
  });

  it("limit 10 automatskih slanja na sat dostignut - 11. ostaje ceka_odobrenje (poseban brojač od prijema)", async () => {
    const { biznis, klijent, faktura } = await pripremi("Auto Firma Limit");
    for (let i = 0; i < 10; i++) {
      await prisma.bankEmail.create({
        data: {
          businessId: biznis.id,
          senderName: "Erste Bank",
          senderEmail: SENDER,
          subject: `Popuna limita ${i}`,
          body: "",
          receivedAt: PRIMLJENO,
          kind: "priliv",
          status: "poslato_automatski",
          replyTo: SENDER,
          staSamUradio: [],
          sentAt: new Date(),
        },
      });
    }
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });
    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/limit od 10/);
  });

  // Korak 8g (zadatak tačka 4): bez šifre osnova, obrazac ne može pouzdano da se popuni.
  it("šifra osnova prazna u podešavanjima firme - blokada", async () => {
    const { biznis, klijent, faktura } = await pripremi("Auto Firma Blok Sifra Osnova");
    await prisma.business.update({ where: { id: biznis.id }, data: { sifraOsnova: "" } });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });
    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/šifra osnova/);
  });

  // Korak 8g verifikacija (zadatak tačka 3a) - domen banke mora biti VEĆ ručno potvrđen (bar jednom ranije
  // odobreno slanje sa tog domena); napraviFirmu podrazumevano VEĆ potvrđuje "erstebank.rs" (vidi komentar
  // tamo) - ovde se to eksplicitno PONIŠTAVA (prazna lista), da se proveri da blokada stvarno radi i kroz
  // ceo DB sloj (ne samo u proveriUsloveAutoSlanja, čisto testirano u mejl-banke-auto-slanje.test.ts).
  it("domen banke još nije ručno potvrđen (prazna lista) - blokada", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Blok Domen", { autoSendMode: "auto", confirmedBankDomains: [] });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });
    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");
    expect(mockPosaljiMejlBanci).not.toHaveBeenCalled();
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect((posle.istorija as { label: string }[])[0].label).toMatch(/još nije ručno potvrđen/);

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({ where: { id: faktura.id } });
    expect(fakturaPosle.status).toBe("poslata"); // nepromenjena.
    const income = await prisma.income.findFirst({ where: { invoiceId: faktura.id } });
    expect(income).toBeNull();
  });

  it("neuspelo slanje banci (posaljiMejlBanci baca) - ceka_odobrenje, faktura/Income nepromenjeni", async () => {
    const { biznis, klijent, faktura } = await pripremi("Auto Firma Slanje Pada");
    mockPosaljiMejlBanci.mockRejectedValueOnce(new Error("mreža je pala"));
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("ceka_odobrenje");

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect((posle.istorija as { label: string }[])[0].label).toBe("Automatsko slanje nije uspelo.");

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({ where: { id: faktura.id } });
    expect(fakturaPosle.status).toBe("poslata"); // nepromenjena - oznaciMejlPoslatimAutomatski nije pozvan.
    const income = await prisma.income.findFirst({ where: { invoiceId: faktura.id } });
    expect(income).toBeNull();
  });
});

describe("pokusajAutomatskoSlanje - obaveštenje korisniku (zadatak tačka D)", () => {
  it("šalje obaveštenje preko posaljiRazvojniMejl sa naslovom i linkom na /mejlovi-banke/[id]", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Obavestenje", { autoSendMode: "auto", contactEmail: "firma@primer.rs" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));

    expect(mockPosaljiRazvojniMejl).toHaveBeenCalledTimes(1);
    const [na, naslov, telo] = mockPosaljiRazvojniMejl.mock.calls[0];
    expect(na).toBe("firma@primer.rs");
    expect(naslov).toMatch(/^Poslao sam banci: priliv/);
    expect(naslov).toContain("Acme Inc.");
    expect(telo).toContain(`/mejlovi-banke/${mejl.id}`);
  });

  it("obaveštenje koristi owner.email kad contactEmail nije postavljen", async () => {
    const { biznis, korisnik } = await napraviFirmu("Auto Firma Obavestenje Bez Kontakta", { autoSendMode: "auto" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(mockPosaljiRazvojniMejl).toHaveBeenCalledWith(korisnik.email, expect.any(String), expect.any(String));
  });

  it("pad obaveštenja NE poništava slanje banci - mejl i dalje poslato_automatski", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Obavestenje Pada", { autoSendMode: "auto" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });
    mockPosaljiRazvojniMejl.mockRejectedValueOnce(new Error("obaveštenje nije uspelo"));

    const status = await pokusajAutomatskoSlanje(ulazOd(mejl, faktura.number));
    expect(status).toBe("poslato_automatski");
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("poslato_automatski");
  });
});

describe("oznaciMejlPoslatimAutomatski - idempotentnost (zadatak tačka E)", () => {
  it("dupli istovremeni poziv - samo jedan uspe, drugi vraća 'vec_poslato', bez duplog Income-a", async () => {
    const { biznis } = await napraviFirmu("Auto Firma Dupli Poziv", { autoSendMode: "auto" });
    const klijent = await createClient(biznis.ownerId, klijentPodaci("Acme Inc."));
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: PRIMLJENO,
      dueDays: 15,
      items: [{ desc: "Usluga", qty: 1, price: 120_000 }],
      status: "poslata",
      sentAt: PRIMLJENO,
    });
    const mejl = await napraviMejlCekaOdobrenje({ businessId: biznis.id, clientId: klijent.id, invoiceId: faktura.id });

    const ulaz = {
      fxProdatoAmount: null,
      istorija: [{ label: "Poslato automatski", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date(),
    };
    const [prvi, drugi] = await Promise.all([
      oznaciMejlPoslatimAutomatski(biznis.id, mejl.id, ulaz),
      oznaciMejlPoslatimAutomatski(biznis.id, mejl.id, ulaz),
    ]);
    const ishodi = [prvi.ishod, drugi.ishod].sort();
    expect(ishodi).toEqual(["poslato", "vec_poslato"]);

    const incomes = await prisma.income.findMany({ where: { invoiceId: faktura.id } });
    expect(incomes).toHaveLength(1);
  });
});
