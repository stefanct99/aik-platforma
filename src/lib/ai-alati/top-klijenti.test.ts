import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { izvrsi } from "./top-klijenti";
import { MAKS_STAVKI_PO_ALATU, naGlavnuJedinicu } from "./tipovi";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmom(nazivFirme: string) {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: nazivFirme,
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  return { korisnik, biznis };
}

function napraviPrihod(businessId: string, delimicno: Partial<Prisma.IncomeUncheckedCreateInput> = {}) {
  return prisma.income.create({
    data: {
      businessId,
      date: new Date("2026-06-15"),
      currency: "RSD",
      amount: 100_000_00,
      amountRsd: 100_000_00,
      kind: "dinarski",
      source: "rucno",
      status: "potvrdjen",
      ...delimicno,
    },
  });
}

afterAll(async () => {
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("top_klijenti", () => {
  it("udeo klijenata opadajuće po iznosu", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Top Klijenti Firma 1");
    const veci = await prisma.client.create({ data: { businessId: biznis.id, name: "Veći klijent", address: "Test 1" } });
    const manji = await prisma.client.create({ data: { businessId: biznis.id, name: "Manji klijent", address: "Test 2" } });
    await napraviPrihod(biznis.id, { amount: 300_000_00, amountRsd: 300_000_00, clientId: veci.id });
    await napraviPrihod(biznis.id, { amount: 100_000_00, amountRsd: 100_000_00, clientId: manji.id });

    const rezultat = await izvrsi({ datum: "2026-06-20" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { ukupnoPrihod: number; klijenti: { klijentIme: string; iznos: number; udeo: number }[] };
    expect(podaci.ukupnoPrihod).toBe(naGlavnuJedinicu(400_000_00));
    expect(podaci.klijenti[0].klijentIme).toBe("Veći klijent");
    expect(podaci.klijenti[0].iznos).toBe(naGlavnuJedinicu(300_000_00));
    expect(podaci.klijenti[0].udeo).toBe(75);
    expect(podaci.klijenti[1].klijentIme).toBe("Manji klijent");
  });

  it("vraća iznose u glavnoj jedinici valute (dinari), ne u parama", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Top Klijenti Firma Konverzija");
    const klijent = await prisma.client.create({ data: { businessId: biznis.id, name: "Konverzija Klijent", address: "Test" } });
    await napraviPrihod(biznis.id, { amount: 100_000_00, amountRsd: 100_000_00, clientId: klijent.id });

    const rezultat = await izvrsi({ datum: "2026-06-20" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { ukupnoPrihod: number; klijenti: { iznos: number }[] };
    expect(podaci.ukupnoPrihod).toBe(100_000);
    expect(podaci.klijenti[0].iznos).toBe(100_000);
  });

  it(`seče na ${MAKS_STAVKI_PO_ALATU} stavki i vraća tačan ukupnoStavki`, async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Top Klijenti Firma 2");
    const brojKlijenata = MAKS_STAVKI_PO_ALATU + 5;
    for (let i = 0; i < brojKlijenata; i++) {
      const klijent = await prisma.client.create({ data: { businessId: biznis.id, name: `Klijent ${i}`, address: "Test" } });
      await napraviPrihod(biznis.id, { amount: 1_000_00 * (i + 1), amountRsd: 1_000_00 * (i + 1), clientId: klijent.id });
    }

    const rezultat = await izvrsi({ datum: "2026-06-20" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { klijenti: unknown[]; ukupnoStavki: number };
    expect(podaci.klijenti).toHaveLength(MAKS_STAVKI_PO_ALATU);
    expect(podaci.ukupnoStavki).toBe(brojKlijenata);
  });

  it("izolacija - ne vidi klijente druge firme", async () => {
    const { biznis: biznisA } = await napraviKorisnikaSaFirmom("Top Klijenti Firma A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Top Klijenti Firma B");
    const klijentA = await prisma.client.create({ data: { businessId: biznisA.id, name: "Tuđ klijent", address: "Test" } });
    await napraviPrihod(biznisA.id, { amount: 500_000_00, amountRsd: 500_000_00, clientId: klijentA.id });

    const rezultat = await izvrsi({ datum: "2026-06-20" }, { userId: korisnikB.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { klijenti: unknown[] }).klijenti).toHaveLength(0);
  });

  it("neispravan 'datum' vraća {ok:false}, ne baca", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Top Klijenti Firma Validacija");
    const rezultat = await izvrsi({ datum: 12345 }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(false);
  });
});
