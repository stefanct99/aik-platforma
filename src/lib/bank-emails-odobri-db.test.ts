// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - integracioni test (aik_test), isti
// obrazac kao bank-emails-pomoc-db.test.ts: STVARNA baza, bez mock-a.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { createClient, type KlijentPodaci } from "./clients";
import { oznaciMejlPoslatim } from "./bank-emails-odobri-db";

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
  await prisma.invoiceEvent.deleteMany({ where: { invoice: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

function klijentPodaci(name: string, ostalo: Partial<KlijentPodaci> = {}): KlijentPodaci {
  return { name, address: "", country: "", defaultCurrency: "EUR", defaultLang: "sr", defaultDueDays: 7, ...ostalo };
}

describe("oznaciMejlPoslatim - nacrt faktura pri odobravanju (korisnikova ispravka, opcija A)", () => {
  it("nacrt fakturu prevodi PRVO u 'poslata' (Istorija dobija taj korak), pa odmah u 'placena' - bez mejla klijentu", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma 1");
    const klijent = await createClient(korisnik.id, klijentPodaci("Nacrt Klijent"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "OD-1",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "nacrt",
        items: { create: [{ desc: "Usluga", qty: 1, price: 30_000 }] },
      },
    });
    const primljeno = new Date("2026-12-01T09:00:00.000Z");
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 300,00 EUR",
        body: "",
        receivedAt: primljeno,
        kind: "priliv",
        amount: 30_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
        invoiceId: faktura.id,
      },
    });

    const sadaOdobrenja = new Date("2026-12-06T12:00:00.000Z");
    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "obavestenja@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: sadaOdobrenja.toISOString() }],
      staSamUradio: [],
      sada: sadaOdobrenja,
    });
    expect(rezultat.ishod).toBe("poslato");

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({
      where: { id: faktura.id },
      include: { events: { orderBy: { datum: "asc" } } },
    });
    // Konačno stanje je "placena" (priliv banke = potvrđena uplata, isto ponašanje kao pre ove ispravke za
    // fakture koje NISU bile nacrt) - ali Istorija sad ima I "poslata" korak (nova faktura kreirana
    // isključivo za ovaj priliv nikad nije ni "poslata klijentu" u realnom smislu, ali status mora da
    // prestane da bude izmenljiv, isto kao normalno slanje, zadatak tačka 2 opcija A).
    expect(fakturaPosle.status).toBe("placena");
    expect(fakturaPosle.sentAt?.toISOString()).toBe(primljeno.toISOString());
    expect(fakturaPosle.paidDate?.toISOString()).toBe(primljeno.toISOString());
    // Oba koraka postoje u Istoriji (isti datum - mejl je primljen pre nego što je obrađen, zato "poslata"
    // i "placena" dele isti istorijski trenutak, ne redosled kliktanja).
    expect(fakturaPosle.events.map((d) => d.tip).sort()).toEqual(["placena", "poslata"]);
    expect(fakturaPosle.events.every((d) => d.datum.toISOString() === primljeno.toISOString())).toBe(true);
    // templateSnapshot NIJE zamrznut (zadatak - prenesi samo promenu statusa i ono što je neophodno da
    // faktura prestane da bude izmenljiva; zamrzavanje izgleda nije neophodno za to).
    expect(fakturaPosle.templateSnapshot).toBeNull();
  });

  it("drugi poziv (dupli klik/zahtev) ne menja ništa i ne pravi grešku - ni na mejlu ni na fakturi", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma 2");
    const klijent = await createClient(korisnik.id, klijentPodaci("Nacrt Klijent 2"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "OD-2",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "nacrt",
        items: { create: [{ desc: "Usluga", qty: 1, price: 50_000 }] },
      },
    });
    const primljeno = new Date("2026-12-01T09:00:00.000Z");
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 500,00 EUR",
        body: "",
        receivedAt: primljeno,
        kind: "priliv",
        amount: 50_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
        invoiceId: faktura.id,
      },
    });

    const ulaz = {
      adresa: "obavestenja@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-12-06T12:00:00.000Z"),
    };
    const prvi = await oznaciMejlPoslatim(korisnik.id, mejl.id, ulaz);
    expect(prvi.ishod).toBe("poslato");

    // Drugi poziv (npr. drugi klik pre nego što se stranica preusmerila) - mejl više nije "ceka_odobrenje",
    // atomski updateMany u oznaciMejlPoslatim vraća count 0, ništa se ne ponavlja na fakturi.
    const drugi = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      ...ulaz,
      sada: new Date("2026-12-06T12:05:00.000Z"),
    });
    expect(drugi.ishod).toBe("vec_poslato");

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({
      where: { id: faktura.id },
      include: { events: { orderBy: { datum: "asc" } } },
    });
    expect(fakturaPosle.status).toBe("placena");
    // I dalje tačno DVA događaja (poslata, placena) - drugi poziv nije duplirao ništa.
    expect(fakturaPosle.events.map((d) => d.tip).sort()).toEqual(["placena", "poslata"]);

    const brojUplata = await prisma.income.count({ where: { invoiceId: faktura.id } });
    expect(brojUplata).toBe(1);
  });

  it("faktura koja je VEĆ poslata (ne nacrt) ne dobija dodatni 'poslata' događaj - samo direktno 'placena'", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma 3");
    const klijent = await createClient(korisnik.id, klijentPodaci("Poslata Klijent"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "OD-3",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        sentAt: new Date("2026-11-01T09:00:00.000Z"),
        items: { create: [{ desc: "Usluga", qty: 1, price: 20_000 }] },
      },
    });
    const primljeno = new Date("2026-12-01T09:00:00.000Z");
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 200,00 EUR",
        body: "",
        receivedAt: primljeno,
        kind: "priliv",
        amount: 20_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
        invoiceId: faktura.id,
      },
    });

    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "obavestenja@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-12-06T12:00:00.000Z"),
    });
    expect(rezultat.ishod).toBe("poslato");

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({
      where: { id: faktura.id },
      include: { events: { orderBy: { datum: "asc" } } },
    });
    expect(fakturaPosle.status).toBe("placena");
    expect(fakturaPosle.events.map((d) => d.tip)).toEqual(["placena"]);
  });

  // Korak 8g (zadatak tačka 2): partija knjiženja uneta na ekranu odobravanja se upisuje na Income.
  it("partija knjiženja (dinarski) se upisuje na Income kad je prosleđena", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma 4");
    const klijent = await createClient(korisnik.id, klijentPodaci("Dinarski Klijent"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "OD-4",
        currency: "RSD",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "nacrt",
        items: { create: [{ desc: "Usluga", qty: 1, price: 40_000 }] },
      },
    });
    const primljeno = new Date("2026-12-01T09:00:00.000Z");
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 400,00 RSD",
        body: "",
        receivedAt: primljeno,
        kind: "priliv",
        amount: 40_000,
        currency: "RSD",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
        invoiceId: faktura.id,
      },
    });

    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "nbnerezidni@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: "1-123-45",
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-12-06T12:00:00.000Z"),
    });
    expect(rezultat.ishod).toBe("poslato");

    const uplata = await prisma.income.findFirstOrThrow({ where: { invoiceId: faktura.id } });
    expect(uplata.partijaKnjizenja).toBe("1-123-45");
  });

  // Korak 8g verifikacija (zadatak tačka 3a) - ručno slanje ("Odobri i pošalji banci") trajno zapamti
  // domen banke (iz "adresa") kao "potvrđen" za tu firmu, da ga automatsko slanje kasnije prihvati
  // (proveriUsloveAutoSlanja, mejl-banke-auto-slanje.ts).
  it("ručno slanje dodaje domen banke u Business.confirmedBankDomains (malim slovima)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma 5 Domen");
    const klijent = await createClient(korisnik.id, klijentPodaci("Domen Klijent"));
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@ErsteBank.rs",
        subject: "Priliv 500,00 EUR",
        body: "",
        receivedAt: new Date("2026-12-01T09:00:00.000Z"),
        kind: "priliv",
        amount: 50_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@ErsteBank.rs",
        staSamUradio: [],
        clientId: klijent.id,
      },
    });

    expect((await prisma.business.findUniqueOrThrow({ where: { id: biznis.id } })).confirmedBankDomains).toEqual([]);

    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "devizniprilivi@ErsteBank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-12-06T12:00:00.000Z"),
    });
    expect(rezultat.ishod).toBe("poslato");

    const biznisPosle = await prisma.business.findUniqueOrThrow({ where: { id: biznis.id } });
    expect(biznisPosle.confirmedBankDomains).toEqual(["erstebank.rs"]);
  });

  it("ručno slanje NE duplira domen koji je već potvrđen", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma 6 Domen Dvaput");
    await prisma.business.update({ where: { id: biznis.id }, data: { confirmedBankDomains: ["erstebank.rs"] } });
    const klijent = await createClient(korisnik.id, klijentPodaci("Domen Klijent 2"));
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 600,00 EUR",
        body: "",
        receivedAt: new Date("2026-12-01T09:00:00.000Z"),
        kind: "priliv",
        amount: 60_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
      },
    });

    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "devizniprilivi@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-12-06T12:00:00.000Z"),
    });
    expect(rezultat.ishod).toBe("poslato");

    const biznisPosle = await prisma.business.findUniqueOrThrow({ where: { id: biznis.id } });
    expect(biznisPosle.confirmedBankDomains).toEqual(["erstebank.rs"]);
  });
});

describe("oznaciMejlPoslatim - 'Prihod na čekanju' (zadatak tačka 4)", () => {
  it("mejl banke povezan sa fakturom koja već ima Income 'na_cekanju' POTVRĐUJE taj isti prihod (ne pravi drugi)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma NaCekanju 1");
    const klijent = await createClient(korisnik.id, klijentPodaci("Na čekanju Klijent"));
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "OD-NC-1",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date("2026-11-01T00:00:00.000Z"),
        dueDays: 7,
        status: "poslata",
        sentAt: new Date("2026-11-01T00:00:00.000Z"),
        items: { create: [{ desc: "Usluga", qty: 1, price: 60_000 }] },
      },
    });
    const naCekanju = await prisma.income.create({
      data: {
        businessId: biznis.id,
        invoiceId: faktura.id,
        date: faktura.issueDate,
        currency: "EUR",
        amount: 60_000,
        kind: "devizni",
        source: "rucno",
        status: "na_cekanju",
      },
    });

    const primljeno = new Date("2026-11-10T09:00:00.000Z");
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 600,00 EUR",
        body: "",
        receivedAt: primljeno,
        kind: "priliv",
        amount: 60_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
        invoiceId: faktura.id,
      },
    });

    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "obavestenja@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-11-10T12:00:00.000Z"),
    });
    expect(rezultat.ishod).toBe("poslato");

    const sviPrihodi = await prisma.income.findMany({ where: { invoiceId: faktura.id } });
    expect(sviPrihodi).toHaveLength(1); // nije napravljen drugi.
    expect(sviPrihodi[0].id).toBe(naCekanju.id);
    expect(sviPrihodi[0].status).toBe("potvrdjen");
    expect(sviPrihodi[0].date.toISOString()).toBe(primljeno.toISOString());

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({ where: { id: faktura.id } });
    expect(fakturaPosle.status).toBe("placena");
  });

  it("neporovezana uplata (bez fakture): i dalje pravi običan Income direktno, bez merge logike (regresija)", async () => {
    const { korisnik, biznis } = await napraviFirmu("Odobri DB Firma NaCekanju 2");
    const klijent = await createClient(korisnik.id, klijentPodaci("Bez fakture Klijent"));
    const primljeno = new Date("2026-11-15T09:00:00.000Z");
    const mejl = await prisma.bankEmail.create({
      data: {
        businessId: biznis.id,
        senderName: "Erste Bank",
        senderEmail: "obavestenja@erstebank.rs",
        subject: "Priliv 200,00 EUR",
        body: "",
        receivedAt: primljeno,
        kind: "priliv",
        amount: 20_000,
        currency: "EUR",
        status: "ceka_odobrenje",
        replyTo: "obavestenja@erstebank.rs",
        staSamUradio: [],
        clientId: klijent.id,
        invoiceId: null,
      },
    });

    const rezultat = await oznaciMejlPoslatim(korisnik.id, mejl.id, {
      adresa: "obavestenja@erstebank.rs",
      fxProdatoAmount: null,
      partijaKnjizenja: null,
      istorija: [{ label: "Ti si odobrio slanje", at: new Date().toISOString() }],
      staSamUradio: [],
      sada: new Date("2026-11-15T12:00:00.000Z"),
    });
    expect(rezultat.ishod).toBe("poslato");

    const uplata = await prisma.income.findFirstOrThrow({ where: { businessId: biznis.id, invoiceId: null } });
    expect(uplata.amount).toBe(20_000);
    expect(uplata.source).toBe("mejl_banke");
    expect(uplata.status).toBe("potvrdjen"); // podrazumevano (nema pojma "na čekanju" bez fakture).
  });
});
