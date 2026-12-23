// Korak 9h, zadatak tačka 6 - orkestracija (getSrednjiKurs/popuniKurseveKojiNedostaju). Integracioni test
// (aik_test, isti obrazac kao izvoz-prihoda-db.test.ts - svoj korisnik/firma po testu, briše se na kraju)
// ZA KEŠ/Income, ali mreža je UVEK mock-ovana (global fetch, nikad živi poziv - zadatak: "Mrežu u
// testovima uvek mock-uj").
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { izracunajIznosRsd } from "../prihodi";
import { getSrednjiKurs, popuniKurseveKojiNedostaju } from "./kursevi-db";

const NBS_XML = readFileSync(join(__dirname, "__fixtures__", "nbs-srednji.xml"), "utf-8");
const RESENJE_JSON = readFileSync(join(__dirname, "__fixtures__", "resenje-rates.json"), "utf-8");
const NBS_SEARCH_HTML = `<a href="/ExchangeRateWebApp/ExchangeRate/Download?ExchangeRateListID=11111111-1111-1111-1111-111111111111&amp;Format=xml">xml</a>`;

function odgovor(telo: string, ok = true): Response {
  return new Response(telo, { status: ok ? 200 : 500 });
}

const napravljeniKorisnici: string[] = [];
const kreiraniKursevi: { rateDate: Date; currency: string }[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmom() {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: "Kursevi Test Firma",
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  return prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
}

// Pamti (rateDate, currency) koje ovaj test paket upiše u GLOBALNU tabelu ExchangeRate, da afterAll može
// precizno da ih obriše (bez diranja bilo čega drugog - tabela nije vezana za firmu/korisnika).
function zapamtiKurs(rateDate: Date, currency: string) {
  kreiraniKursevi.push({ rateDate, currency });
  return { rateDate, currency };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  for (const { rateDate, currency } of kreiraniKursevi) {
    await prisma.exchangeRate.deleteMany({ where: { rateDate, currency } }).catch(() => {});
  }
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("getSrednjiKurs", () => {
  it("RSD uvek vraća 1, bez mreže", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const rezultat = await getSrednjiKurs("RSD", new Date("2021-03-15T00:00:00.000Z"));
    expect(rezultat).toMatchObject({ rate: 1, source: "rsd" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("budući datum (Europe/Belgrade) vraća null, bez mreže", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const rezultat = await getSrednjiKurs("EUR", new Date("2099-01-01T00:00:00.000Z"));
    expect(rezultat).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keš pogodak ne zove mrežu", async () => {
    const { rateDate, currency } = zapamtiKurs(new Date("2021-03-18T00:00:00.000Z"), "EUR");
    await prisma.exchangeRate.create({
      data: { rateDate, currency, rate: "117.500000", listNumber: 10, listDate: rateDate, source: "nbs" },
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const rezultat = await getSrednjiKurs("EUR", rateDate);
    expect(rezultat).toMatchObject({ rate: 117.5, listNumber: 10, source: "nbs" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("NBS uspe: parsira, vraća srednji kurs i puni keš za SVE valute iz liste", async () => {
    const dan = new Date("2021-03-15T00:00:00.000Z");
    zapamtiKurs(dan, "EUR");
    zapamtiKurs(dan, "USD");
    zapamtiKurs(dan, "CHF");
    zapamtiKurs(dan, "JPY");
    zapamtiKurs(dan, "HUF");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("IndexByDate")) return odgovor(NBS_SEARCH_HTML);
      if (url.includes("Download")) return odgovor(NBS_XML);
      throw new Error(`neočekivan URL u testu: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const rezultat = await getSrednjiKurs("EUR", dan);
    expect(rezultat).toMatchObject({ rate: 117.7042, listNumber: 237, source: "nbs" });

    const uKesu = await prisma.exchangeRate.findMany({ where: { rateDate: dan } });
    expect(uKesu).toHaveLength(5);
    expect(uKesu.find((r) => r.currency === "JPY")?.rate.toNumber()).toBeCloseTo(0.6988, 6);
  });

  it("dva istovremena poziva za isti (rateDate, currency) ne bacaju grešku jedinstvenog ključa (upsiCeluListuUKes koristi skipDuplicates/ON CONFLICT)", async () => {
    const dan = new Date("2021-03-30T00:00:00.000Z");
    zapamtiKurs(dan, "EUR");
    zapamtiKurs(dan, "USD");
    zapamtiKurs(dan, "CHF");
    zapamtiKurs(dan, "JPY");
    zapamtiKurs(dan, "HUF");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("IndexByDate")) return odgovor(NBS_SEARCH_HTML);
      if (url.includes("Download")) return odgovor(NBS_XML);
      throw new Error(`neočekivan URL u testu: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    // Obe "strane trke" traže ISTU (rateDate, currency) kombinaciju bez prethodnog keša - obe moraju da
    // uspeju bez bacanja (nijedna ne sme da padne na unique constraint "rateDate_currency").
    const [prvi, drugi] = await Promise.all([getSrednjiKurs("EUR", dan), getSrednjiKurs("EUR", dan)]);
    expect(prvi).toMatchObject({ rate: 117.7042, listNumber: 237, source: "nbs" });
    expect(drugi).toMatchObject({ rate: 117.7042, listNumber: 237, source: "nbs" });

    const uKesu = await prisma.exchangeRate.findMany({ where: { rateDate: dan, currency: "EUR" } });
    expect(uKesu).toHaveLength(1);
  });

  it("neradan dan: čuva rateDate (traženi dan) odvojeno od listDate (dan na koji se lista odnosi)", async () => {
    // Simulacija vikenda: traženi dan (rateDate) je drugačiji od dana na koji se NBS lista odnosi
    // (listDate iz fixture-a je uvek 11.12.2026, ovde namerno traženo za drugi, "neradni" dan).
    const trazeniDan = new Date("2021-03-20T00:00:00.000Z"); // "subota" u ovom testu
    zapamtiKurs(trazeniDan, "EUR");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("IndexByDate")) return odgovor(NBS_SEARCH_HTML);
      if (url.includes("Download")) return odgovor(NBS_XML);
      throw new Error(`neočekivan URL u testu: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const rezultat = await getSrednjiKurs("EUR", trazeniDan);
    expect(rezultat?.listDate.toISOString()).toBe("2026-12-11T00:00:00.000Z");

    const red = await prisma.exchangeRate.findUniqueOrThrow({
      where: { rateDate_currency: { rateDate: trazeniDan, currency: "EUR" } },
    });
    expect(red.rateDate).toEqual(trazeniDan);
    expect(red.listDate.toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(red.listNumber).toBe(237);
  });

  it("NBS padne, agregator uspe (rezerva)", async () => {
    const dan = new Date("2021-03-16T00:00:00.000Z");
    zapamtiKurs(dan, "EUR");
    zapamtiKurs(dan, "USD");
    zapamtiKurs(dan, "JPY");
    zapamtiKurs(dan, "BGN");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("webappcenter.nbs.rs")) return odgovor("greška", false);
      if (url.includes("kurs.resenje.org")) return odgovor(RESENJE_JSON);
      throw new Error(`neočekivan URL u testu: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const rezultat = await getSrednjiKurs("EUR", dan);
    expect(rezultat).toMatchObject({ rate: 117.7042, source: "resenje" });

    const red = await prisma.exchangeRate.findUniqueOrThrow({
      where: { rateDate_currency: { rateDate: dan, currency: "EUR" } },
    });
    expect(red.source).toBe("resenje");
  });

  it("oba izvora padnu: vraća null, ne upisuje ništa u keš", async () => {
    const dan = new Date("2021-03-17T00:00:00.000Z");
    const fetchMock = vi.fn(async () => odgovor("greška", false));
    vi.stubGlobal("fetch", fetchMock);

    const rezultat = await getSrednjiKurs("EUR", dan);
    expect(rezultat).toBeNull();

    const uKesu = await prisma.exchangeRate.findMany({ where: { rateDate: dan } });
    expect(uKesu).toHaveLength(0);
  });

  it("oba izvora bacaju grešku (mrežni pad): vraća null, ne pada ceo tok", async () => {
    const dan = new Date("2021-03-21T00:00:00.000Z");
    const fetchMock = vi.fn(async () => {
      throw new Error("ECONNRESET (simulirano)");
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(getSrednjiKurs("EUR", dan)).resolves.toBeNull();
  });
});

describe("popuniKurseveKojiNedostaju", () => {
  it("upisuje kurs/amountRsd SAMO za devizne prihode sa rate==null, ne pregazi ručno ispravljen", async () => {
    const biznis = await napraviKorisnikaSaFirmom();
    const dan = new Date("2021-03-15T00:00:00.000Z");
    zapamtiKurs(dan, "EUR");
    zapamtiKurs(dan, "USD");
    zapamtiKurs(dan, "CHF");
    zapamtiKurs(dan, "JPY");
    zapamtiKurs(dan, "HUF");

    const bezKursa = await prisma.income.create({
      data: { businessId: biznis.id, date: dan, currency: "EUR", amount: 100_000, kind: "devizni", source: "mejl_banke" },
    });
    const rucnoIspravljen = await prisma.income.create({
      data: {
        businessId: biznis.id,
        date: dan,
        currency: "EUR",
        amount: 50_000,
        kind: "devizni",
        source: "mejl_banke",
        rate: 999,
        amountRsd: 49_950_000,
      },
    });
    const dinarski = await prisma.income.create({
      data: { businessId: biznis.id, date: dan, currency: "RSD", amount: 10_000, kind: "dinarski", source: "rucno" },
    });

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("IndexByDate")) return odgovor(NBS_SEARCH_HTML);
      if (url.includes("Download")) return odgovor(NBS_XML);
      throw new Error(`neočekivan URL u testu: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await popuniKurseveKojiNedostaju(biznis.id);

    const osveziBezKursa = await prisma.income.findUniqueOrThrow({ where: { id: bezKursa.id } });
    expect(osveziBezKursa.rate).toBeCloseTo(117.7042, 4);
    expect(osveziBezKursa.amountRsd).toBe(izracunajIznosRsd(100_000, 117.7042));

    const osveziIspravljen = await prisma.income.findUniqueOrThrow({ where: { id: rucnoIspravljen.id } });
    expect(osveziIspravljen.rate).toBe(999);
    expect(osveziIspravljen.amountRsd).toBe(49_950_000);

    const osveziDinarski = await prisma.income.findUniqueOrThrow({ where: { id: dinarski.id } });
    expect(osveziDinarski.rate).toBeNull();
  });

  // "Prihod na čekanju" (zadatak, bug nađen punim e2e paketom) - status="na_cekanju" takođe ima
  // rate==null (namerno, dok uplata nije potvrđena), ali OVO NIJE "kurs nedostaje" slučaj. Bez ovog
  // isključivanja, otvaranje Knjige prihoda (Korak 9h, after() iznad) bi tiho upisalo amountRsd na
  // neprihvaćenu uplatu, pa bi izracunajPausalniLimit (filtrira SAMO po iznosRsd != null) pogrešno
  // uračunao prihod koji korisnik još NIJE potvrdio da je stigao.
  it("NE dira prihod sa statusom 'na_cekanju' (nije 'kurs nedostaje', nego neprihvaćena uplata)", async () => {
    const biznis = await napraviKorisnikaSaFirmom();
    const dan = new Date("2021-03-16T00:00:00.000Z");
    zapamtiKurs(dan, "EUR");

    const naCekanju = await prisma.income.create({
      data: {
        businessId: biznis.id,
        date: dan,
        currency: "EUR",
        amount: 100_000,
        kind: "devizni",
        source: "rucno",
        status: "na_cekanju",
      },
    });

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("IndexByDate")) return odgovor(NBS_SEARCH_HTML);
      if (url.includes("Download")) return odgovor(NBS_XML);
      throw new Error(`neočekivan URL u testu: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await popuniKurseveKojiNedostaju(biznis.id);

    const osvezi = await prisma.income.findUniqueOrThrow({ where: { id: naCekanju.id } });
    expect(osvezi.status).toBe("na_cekanju");
    expect(osvezi.rate).toBeNull();
    expect(osvezi.amountRsd).toBeNull();
  });

  it("izvor padne: red ostaje bez kursa, greška se guta (ne baca)", async () => {
    const biznis = await napraviKorisnikaSaFirmom();
    const dan = new Date("2021-03-17T00:00:00.000Z");
    const red = await prisma.income.create({
      data: { businessId: biznis.id, date: dan, currency: "EUR", amount: 100_000, kind: "devizni", source: "mejl_banke" },
    });

    const fetchMock = vi.fn(async () => odgovor("greška", false));
    vi.stubGlobal("fetch", fetchMock);

    await expect(popuniKurseveKojiNedostaju(biznis.id)).resolves.toBeUndefined();

    const osvezi = await prisma.income.findUniqueOrThrow({ where: { id: red.id } });
    expect(osvezi.rate).toBeNull();
  });
});
