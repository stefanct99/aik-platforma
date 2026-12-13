// Mejlovi banke, Korak "Mejlovi banke 5" ("Treba mi tvoja pomoć") - integracioni test (aik_test), isti
// obrazac kao mejl-banke-obrada-db.test.ts: STVARNA baza, bez mock-a (nema AI poziva u ovom sloju).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { createClient, type KlijentPodaci } from "./clients";
import {
  ignorisiMejl,
  posaljiOdgovorBanci,
  poveziSaPostojecomFakturom,
  povezisaNovomFakturom,
} from "./bank-emails-pomoc-db";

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
  await prisma.bankEmailAttachment.deleteMany({ where: { bankEmail: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.bankEmail.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

function klijentPodaci(name: string, ostalo: Partial<KlijentPodaci> = {}): KlijentPodaci {
  return { name, address: "", country: "", defaultCurrency: "EUR", defaultLang: "sr", defaultDueDays: 7, ...ostalo };
}

async function napraviMejl(
  businessId: string,
  podaci: Partial<{
    kind: string;
    amount: number | null;
    currency: string | null;
    status: string;
    sentAt: Date;
    istorija: { label: string; at: string }[];
  }> = {},
) {
  return prisma.bankEmail.create({
    data: {
      businessId,
      senderName: "Erste Bank",
      senderEmail: "obavestenja@erstebank.rs",
      subject: "Priliv",
      body: "",
      receivedAt: new Date(),
      kind: "priliv",
      amount: 30_000,
      currency: "EUR",
      status: "treba_pomoc",
      replyTo: "obavestenja@erstebank.rs",
      staSamUradio: [],
      ...podaci,
    },
  });
}

describe("povezisaNovomFakturom", () => {
  it("povezuje mejl sa novom fakturom i klijentom, prebacuje status u ceka_odobrenje", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 1");
    const klijent = await createClient(korisnik.id, klijentPodaci("Delta"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "T-1",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "nacrt",
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id);

    await povezisaNovomFakturom(korisnik.id, mejl.id, faktura.id);

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect(posle.clientId).toBe(klijent.id);
    expect(posle.invoiceId).toBe(faktura.id);
  });
});

describe("poveziSaPostojecomFakturom", () => {
  it("povezuje mejl sa postojećom fakturom iste valute, status -> ceka_odobrenje", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 2");
    const klijent = await createClient(korisnik.id, klijentPodaci("Beta"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "T-2",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id, { currency: "EUR" });

    const rezultat = await poveziSaPostojecomFakturom(korisnik.id, mejl.id, faktura.id);
    expect(rezultat.ok).toBe(true);

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect(posle.invoiceId).toBe(faktura.id);
    expect(posle.clientId).toBe(klijent.id);
  });

  it("povezuje fakturu DRUGE valute (dopuna: druga valuta je sada dozvoljena)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 3");
    const klijent = await createClient(korisnik.id, klijentPodaci("Gama", { defaultCurrency: "USD" }));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "T-3",
        currency: "USD",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id, { currency: "EUR" });

    const rezultat = await poveziSaPostojecomFakturom(korisnik.id, mejl.id, faktura.id);
    expect(rezultat.ok).toBe(true);

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ceka_odobrenje");
    expect(posle.invoiceId).toBe(faktura.id);
  });

  it("odbija fakturu u statusu nacrt", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 3b");
    const klijent = await createClient(korisnik.id, klijentPodaci("Nacrt klijent"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "T-3B",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "nacrt",
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id, { currency: "EUR" });

    const rezultat = await poveziSaPostojecomFakturom(korisnik.id, mejl.id, faktura.id);
    expect(rezultat.ok).toBe(false);

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("treba_pomoc");
    expect(posle.invoiceId).toBeNull();
  });

  it("odbija VEĆ PLAĆENU fakturu", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 3c");
    const klijent = await createClient(korisnik.id, klijentPodaci("Placena klijent"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "T-3C",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "placena",
        paidDate: new Date(),
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id, { currency: "EUR" });

    const rezultat = await poveziSaPostojecomFakturom(korisnik.id, mejl.id, faktura.id);
    expect(rezultat.ok).toBe(false);

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("treba_pomoc");
  });

  it("odbija TUĐU fakturu (druga firma), čak i ručnim zahtevom sa tačnim id-om", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 4 (moja)");
    const { biznis: tudjaFirma } = await napraviFirmu("Pomoc DB Firma 5 (tuđa)");
    const tudjiKlijent = await prisma.client.create({ data: { businessId: tudjaFirma.id, name: "Tuđi", address: "" } });
    const tudjaFaktura = await prisma.invoice.create({
      data: {
        businessId: tudjaFirma.id,
        clientId: tudjiKlijent.id,
        number: "T-TUDJA",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id, { currency: "EUR" });

    const rezultat = await poveziSaPostojecomFakturom(korisnik.id, mejl.id, tudjaFaktura.id);
    expect(rezultat.ok).toBe(false);

    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("treba_pomoc");
  });

  it("odbija kad mejl više nije u statusu treba_pomoc (idempotentnost/race)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 6");
    const klijent = await createClient(korisnik.id, klijentPodaci("Teta"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "T-6",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        items: { create: [{ desc: "", qty: 1, price: 30_000 }] },
      },
    });
    const mejl = await napraviMejl(biznis.id, { currency: "EUR", status: "poslato_banci" });

    const rezultat = await poveziSaPostojecomFakturom(korisnik.id, mejl.id, faktura.id);
    expect(rezultat.ok).toBe(false);
  });
});

describe("ignorisiMejl", () => {
  it("prebacuje status u ignorisano, samo iz treba_pomoc", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 7");
    const mejl = await napraviMejl(biznis.id);

    const rezultat = await ignorisiMejl(korisnik.id, mejl.id);
    expect(rezultat.ok).toBe(true);
    const posle = await prisma.bankEmail.findUniqueOrThrow({ where: { id: mejl.id } });
    expect(posle.status).toBe("ignorisano");
  });

  it("odbija kad mejl nije treba_pomoc", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 8");
    const mejl = await napraviMejl(biznis.id, { status: "ceka_odobrenje" });

    const rezultat = await ignorisiMejl(korisnik.id, mejl.id);
    expect(rezultat.ok).toBe(false);
  });
});

describe("posaljiOdgovorBanci", () => {
  it("prebacuje status u poslato_banci, upisuje istoriju i priloge (ime/veličina, bez bajtova)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 9");
    const mejl = await napraviMejl(biznis.id, { kind: "zahtev_dodatni_dokument", amount: null, currency: null });
    const sada = new Date("2026-12-06T10:00:00.000Z");

    const rezultat = await posaljiOdgovorBanci(korisnik.id, mejl.id, {
      tekst: "Poštovani, u prilogu dostavljam dokument.",
      istorija: [{ label: "Ti si odgovorio banci", at: sada.toISOString() }],
      prilozi: [{ naziv: "ugovor.pdf", velicina: 1234 }],
      sada,
    });
    expect(rezultat.ok).toBe(true);

    const posle = await prisma.bankEmail.findUniqueOrThrow({
      where: { id: mejl.id },
      include: { attachments: true },
    });
    expect(posle.status).toBe("poslato_banci");
    expect(posle.sentAt).not.toBeNull();
    expect(posle.attachments).toHaveLength(1);
    expect(posle.attachments[0].naziv).toBe("ugovor.pdf");
    expect(posle.attachments[0].velicina).toBe(1234);
  });

  it("idempotentno - ponovljen zahtev kad je VEĆ poslato_banci ne duplira prilog/istoriju", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pomoc DB Firma 10");
    const mejl = await napraviMejl(biznis.id, {
      kind: "zahtev_dodatni_dokument",
      amount: null,
      currency: null,
      status: "poslato_banci",
      sentAt: new Date(),
      istorija: [{ label: "Ti si odgovorio banci", at: new Date().toISOString() }],
    });

    const rezultat = await posaljiOdgovorBanci(korisnik.id, mejl.id, {
      tekst: "Drugi pokušaj (dvostruki klik)",
      istorija: [{ label: "Ti si odgovorio banci", at: new Date().toISOString() }],
      prilozi: [{ naziv: "ugovor.pdf", velicina: 1234 }],
      sada: new Date(),
    });
    expect(rezultat.ok).toBe(true);

    const posle = await prisma.bankEmail.findUniqueOrThrow({
      where: { id: mejl.id },
      include: { attachments: true },
    });
    expect(posle.attachments).toHaveLength(0);
  });
});
