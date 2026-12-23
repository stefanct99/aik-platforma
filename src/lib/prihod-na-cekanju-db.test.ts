// "Prihod na čekanju" (zadatak) - integracioni testovi (aik_test), isti obrazac kao invoices.test.ts/
// uvoz-podataka/uvoz-db.test.ts (sopstveni korisnik/firma/klijent po testu, obrisano na kraju).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { pregledPotvrdeUplate, potvrdiUplatu } from "./prihod-na-cekanju-db";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmomIKlijentom() {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: "Test Firma",
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  const klijent = await prisma.client.create({
    data: { businessId: biznis.id, name: "Test klijent", billingEmail: "klijent@primer.rs", address: "Test adresa 1" },
  });
  return { korisnik, biznis, klijent };
}

async function napraviFakturuSaPrihodomNaCekanju(biznisId: string, klijentId: string, iznos = 100000) {
  const faktura = await prisma.invoice.create({
    data: {
      businessId: biznisId,
      clientId: klijentId,
      number: "1/26-9",
      currency: "EUR",
      issueDate: new Date("2026-09-01T00:00:00.000Z"),
      dueDays: 7,
      status: "poslata",
      sentAt: new Date("2026-09-01T00:00:00.000Z"),
    },
  });
  const prihod = await prisma.income.create({
    data: {
      businessId: biznisId,
      invoiceId: faktura.id,
      date: faktura.issueDate,
      currency: "EUR",
      amount: iznos,
      kind: "devizni",
      source: "rucno",
      status: "na_cekanju",
    },
  });
  return { faktura, prihod };
}

afterAll(async () => {
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("potvrdiUplatu", () => {
  it("uspešno potvrđuje: status->potvrdjen, popunjava date (rate/amountRsd ostaju null kad mreža/keš nemaju kurs)", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id);
    const datumUplate = new Date("2026-09-10T00:00:00.000Z");

    const rezultat = await potvrdiUplatu(korisnik.id, prihod.id, datumUplate);
    expect(rezultat).toEqual({ ok: true, vecPotvrdjeno: false });

    const ucitan = await prisma.income.findUniqueOrThrow({ where: { id: prihod.id } });
    expect(ucitan.status).toBe("potvrdjen");
    expect(ucitan.date.toISOString()).toBe(datumUplate.toISOString());
  });

  it("druga potvrda istog, VEĆ potvrđenog prihoda je idempotentna (uspeh, ne greška)", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id);
    const datumUplate = new Date("2026-09-10T00:00:00.000Z");

    const prva = await potvrdiUplatu(korisnik.id, prihod.id, datumUplate);
    const druga = await potvrdiUplatu(korisnik.id, prihod.id, datumUplate);
    expect(prva).toEqual({ ok: true, vecPotvrdjeno: false });
    expect(druga).toEqual({ ok: true, vecPotvrdjeno: true });

    const ucitan = await prisma.income.findUniqueOrThrow({ where: { id: prihod.id } });
    expect(ucitan.status).toBe("potvrdjen");
  });

  it("DVE ISTOVREMENE potvrde (Promise.all, trka) potvrđuju TAČNO JEDNOM - nema duplog upisa", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id, 250000);
    const datumUplate = new Date("2026-09-12T00:00:00.000Z");

    const [prva, druga] = await Promise.all([
      potvrdiUplatu(korisnik.id, prihod.id, datumUplate),
      potvrdiUplatu(korisnik.id, prihod.id, datumUplate),
    ]);
    const rezultati = [prva, druga];
    expect(rezultati.filter((r) => r.ok && !r.vecPotvrdjeno)).toHaveLength(1); // tačno jedna stvarno upisala.
    expect(rezultati.filter((r) => r.ok && r.vecPotvrdjeno)).toHaveLength(1); // druga je samo videla "već potvrđeno".

    const svi = await prisma.income.findMany({ where: { invoiceId: prihod.invoiceId! } });
    expect(svi).toHaveLength(1); // nije napravljen drugi red.
    expect(svi[0].status).toBe("potvrdjen");
    expect(svi[0].amount).toBe(250000); // iznos nije udvostručen/izmenjen trkom.
  });

  it("odbija datum uplate u budućnosti", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id);
    const buduciDatum = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

    const rezultat = await potvrdiUplatu(korisnik.id, prihod.id, buduciDatum);
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.razlog).toContain("budućnosti");

    const ucitan = await prisma.income.findUniqueOrThrow({ where: { id: prihod.id } });
    expect(ucitan.status).toBe("na_cekanju"); // nedirano.
  });

  it("IDOR: korisnik B ne može da potvrdi prihod na čekanju korisnika A", async () => {
    const a = await napraviKorisnikaSaFirmomIKlijentom();
    const b = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(a.biznis.id, a.klijent.id);

    const rezultat = await potvrdiUplatu(b.korisnik.id, prihod.id, new Date("2026-09-10T00:00:00.000Z"));
    expect(rezultat.ok).toBe(false);

    const ucitan = await prisma.income.findUniqueOrThrow({ where: { id: prihod.id } });
    expect(ucitan.status).toBe("na_cekanju"); // nedirano od strane korisnika B.
  });
});

describe("pregledPotvrdeUplate", () => {
  it("uspešan pregled: vraća broj fakture, klijenta i formatiran iznos prihoda na čekanju", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id, 120000);

    const rezultat = await pregledPotvrdeUplate(korisnik.id, prihod.id, new Date("2026-09-10T00:00:00.000Z"));
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.podaci.brojFakture).toBe("1/26-9");
    expect(rezultat.podaci.klijentIme).toBe("Test klijent");
    expect(rezultat.podaci.iznosFormatiran).toContain("1.200");
  });

  it("greška: prihod ne postoji (nepoznat id)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom();
    const rezultat = await pregledPotvrdeUplate(korisnik.id, "ne-postoji-123", new Date());
    expect(rezultat.ok).toBe(false);
  });

  it("greška: prihod je već potvrđen", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id);
    await potvrdiUplatu(korisnik.id, prihod.id, new Date("2026-09-10T00:00:00.000Z"));

    const rezultat = await pregledPotvrdeUplate(korisnik.id, prihod.id, new Date("2026-09-10T00:00:00.000Z"));
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.razlog).toContain("potvrđena");
  });

  it("IDOR: korisnik B ne vidi pregled prihoda na čekanju korisnika A", async () => {
    const a = await napraviKorisnikaSaFirmomIKlijentom();
    const b = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(a.biznis.id, a.klijent.id);

    const rezultat = await pregledPotvrdeUplate(b.korisnik.id, prihod.id, new Date());
    expect(rezultat.ok).toBe(false);
  });

  it("odbija datum uplate u budućnosti", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom();
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, klijent.id);
    const buduciDatum = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

    const rezultat = await pregledPotvrdeUplate(korisnik.id, prihod.id, buduciDatum);
    expect(rezultat.ok).toBe(false);
  });
});
