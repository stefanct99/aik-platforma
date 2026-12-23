// Pretraga (gornja traka, zadatak "Zvono, meni korisnika i pretraga") - integracioni test (aik_test), isti
// obrazac kao bank-emails-odobri-db.test.ts: STVARNA baza, bez mock-a.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { createClient, type KlijentPodaci } from "./clients";
import {
  escapeZaLike,
  izvrsiPretragu,
  parsirajUpitIznosa,
  proveriOgranicenjePretrage,
} from "./pretraga";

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

function klijentPodaci(name: string, ostalo: Partial<KlijentPodaci> = {}): KlijentPodaci {
  return { name, address: "", country: "", defaultCurrency: "EUR", defaultLang: "sr", defaultDueDays: 7, ...ostalo };
}

afterAll(async () => {
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoiceItem.deleteMany({ where: { invoice: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("parsirajUpitIznosa", () => {
  it("prepoznaje prost zapis ('1200' -> 120000 para)", () => {
    expect(parsirajUpitIznosa("1200")).toBe(120_000);
  });

  it("prepoznaje srpski zapis sa hiljadama i decimalama ('1.200,00' -> 120000 para)", () => {
    expect(parsirajUpitIznosa("1.200,00")).toBe(120_000);
  });

  it("prepoznaje srpski zapis bez hiljada ('1200,50' -> 120050 para)", () => {
    expect(parsirajUpitIznosa("1200,50")).toBe(120_050);
  });

  it("prepoznaje prost zapis sa tačkom kao decimalom ('1200.50' -> 120050 para)", () => {
    expect(parsirajUpitIznosa("1200.50")).toBe(120_050);
  });

  it("vraća null za upit koji ne liči na iznos", () => {
    expect(parsirajUpitIznosa("Acme")).toBeNull();
    expect(parsirajUpitIznosa("")).toBeNull();
    expect(parsirajUpitIznosa("12.3.4")).toBeNull();
  });
});

describe("escapeZaLike", () => {
  it("eskejpuje %, _ i \\ (zadatak, tačka 3) - bez ovoga % bi vratio SVE redove", () => {
    expect(escapeZaLike("100%")).toBe("100\\%");
    expect(escapeZaLike("a_b")).toBe("a\\_b");
    expect(escapeZaLike("a\\b")).toBe("a\\\\b");
    expect(escapeZaLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("ne menja običan tekst", () => {
    expect(escapeZaLike("Acme Inc.")).toBe("Acme Inc.");
  });
});

describe("proveriOgranicenjePretrage", () => {
  it("dozvoljava zahteve ispod granice, odbija iznad granice u istom prozoru", () => {
    const userId = `ogranicenje-${randomUUID()}`;
    const sada = Date.now();
    for (let i = 0; i < 30; i++) {
      expect(proveriOgranicenjePretrage(userId, sada)).toBe(true);
    }
    expect(proveriOgranicenjePretrage(userId, sada)).toBe(false);
  });

  it("posle isteka prozora, zahtevi su ponovo dozvoljeni", () => {
    const userId = `ogranicenje-${randomUUID()}`;
    const sada = Date.now();
    for (let i = 0; i < 30; i++) proveriOgranicenjePretrage(userId, sada);
    expect(proveriOgranicenjePretrage(userId, sada)).toBe(false);
    expect(proveriOgranicenjePretrage(userId, sada + 10_001)).toBe(true);
  });
});

describe("izvrsiPretragu - integracioni test (aik_test)", () => {
  it("prazan upit (ispod 2 karaktera) vraća prazan rezultat bez upita u bazu", async () => {
    const { korisnik } = await napraviFirmu("Pretraga Prazno Firma");
    expect(await izvrsiPretragu(korisnik.id, "")).toEqual({
      klijenti: [],
      fakture: [],
      uplate: [],
      ogranicenje: false,
    });
    expect(await izvrsiPretragu(korisnik.id, "a")).toEqual({
      klijenti: [],
      fakture: [],
      uplate: [],
      ogranicenje: false,
    });
  });

  it("klijenti - pronalazi po nazivu i po mejlu, samo za firmu korisnika", async () => {
    const { korisnik } = await napraviFirmu("Pretraga Klijenti Firma");
    await createClient(korisnik.id, klijentPodaci("Acme Inc.", { billingEmail: "billing@acme.com" }));
    await createClient(korisnik.id, klijentPodaci("Northwind Ltd."));

    const poNazivu = await izvrsiPretragu(korisnik.id, "acme");
    expect(poNazivu.klijenti.map((k) => k.naslov)).toEqual(["Acme Inc."]);

    const poMejlu = await izvrsiPretragu(korisnik.id, "billing@acme");
    expect(poMejlu.klijenti.map((k) => k.naslov)).toEqual(["Acme Inc."]);
  });

  it("tuđa firma se nikad ne vraća (klijenti/fakture/uplate)", async () => {
    const { korisnik: korisnikA } = await napraviFirmu("Pretraga Izolacija A");
    const { korisnik: korisnikB, biznis: biznisB } = await napraviFirmu("Pretraga Izolacija B");

    await createClient(korisnikA.id, klijentPodaci("Zajednicko Ime"));
    const klijentB = await createClient(korisnikB.id, klijentPodaci("Zajednicko Ime"));

    const fakturaB = await prisma.invoice.create({
      data: {
        businessId: biznisB.id,
        clientId: klijentB.id,
        number: "ZAJ-1",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        items: { create: [{ desc: "Usluga", qty: 1, price: 120_000 }] },
      },
    });
    await prisma.income.create({
      data: {
        businessId: biznisB.id,
        clientId: klijentB.id,
        invoiceId: fakturaB.id,
        date: new Date(),
        currency: "EUR",
        amount: 120_000,
        kind: "devizni",
        source: "rucno",
      },
    });

    const rezultatA = await izvrsiPretragu(korisnikA.id, "Zajednicko");
    expect(rezultatA.klijenti).toHaveLength(1);
    expect(rezultatA.fakture).toHaveLength(0);
    expect(rezultatA.uplate).toHaveLength(0);

    const rezultatAIznos = await izvrsiPretragu(korisnikA.id, "1.200,00");
    expect(rezultatAIznos.fakture).toHaveLength(0);
    expect(rezultatAIznos.uplate).toHaveLength(0);

    const rezultatB = await izvrsiPretragu(korisnikB.id, "Zajednicko");
    expect(rezultatB.klijenti).toHaveLength(1);
    expect(rezultatB.fakture).toHaveLength(1);
    expect(rezultatB.uplate).toHaveLength(1);
  });

  it("fakture - iznos prepoznat u oba zapisa ('1200' i '1.200,00') nalazi istu fakturu", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pretraga Iznos Firma");
    const klijent = await createClient(korisnik.id, klijentPodaci("Iznos Klijent"));
    await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "IZN-1",
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(),
        dueDays: 7,
        status: "poslata",
        items: { create: [{ desc: "Usluga", qty: 1, price: 120_000 }] },
      },
    });

    const prostZapis = await izvrsiPretragu(korisnik.id, "1200");
    expect(prostZapis.fakture.map((f) => f.naslov)).toEqual(["Faktura IZN-1"]);

    const srpskiZapis = await izvrsiPretragu(korisnik.id, "1.200,00");
    expect(srpskiZapis.fakture.map((f) => f.naslov)).toEqual(["Faktura IZN-1"]);
  });

  it("uplate - pronalazi po klijentu i po iznosu", async () => {
    const { korisnik, biznis } = await napraviFirmu("Pretraga Uplate Firma");
    const klijent = await createClient(korisnik.id, klijentPodaci("Uplata Klijent"));
    await prisma.income.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        date: new Date(),
        currency: "EUR",
        amount: 89_000,
        kind: "devizni",
        source: "mejl_banke",
      },
    });

    const poKlijentu = await izvrsiPretragu(korisnik.id, "Uplata Klijent");
    expect(poKlijentu.uplate).toHaveLength(1);

    const poIznosu = await izvrsiPretragu(korisnik.id, "890,00");
    expect(poIznosu.uplate).toHaveLength(1);
  });

  it("ograničenje od 3 rezultata po grupi", async () => {
    const { korisnik } = await napraviFirmu("Pretraga Ogranicenje Firma");
    for (let i = 0; i < 5; i++) {
      await createClient(korisnik.id, klijentPodaci(`Ograniceni Klijent ${i}`));
    }
    const rezultat = await izvrsiPretragu(korisnik.id, "Ograniceni");
    expect(rezultat.klijenti).toHaveLength(3);
  });

  it("escape specijalnih znakova - upit sa '%' ne vraća sve klijente firme", async () => {
    const { korisnik } = await napraviFirmu("Pretraga Escape Firma");
    await createClient(korisnik.id, klijentPodaci("Escape Klijent Jedan"));
    await createClient(korisnik.id, klijentPodaci("Escape Klijent Dva"));

    const rezultat = await izvrsiPretragu(korisnik.id, "Jedan%");
    expect(rezultat.klijenti).toHaveLength(0);
  });
});
