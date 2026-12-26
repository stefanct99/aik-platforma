import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { izvrsi } from "./limit-pausalca";
import { naGlavnuJedinicu } from "./tipovi";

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
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("limit_pausalca", () => {
  it("računa ukupno/procenat/preostalo iz potvrđenih prihoda u poslednjih 365 dana", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Limit Alat Firma 1");
    await napraviPrihod(biznis.id, { date: new Date("2026-06-01"), amount: 300_000_00, amountRsd: 300_000_00 });

    const rezultat = await izvrsi({ datum: "2026-06-15" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { ukupnoPrihod: number; limit: number; procenat: number; preostalo: number };
    expect(podaci.ukupnoPrihod).toBe(naGlavnuJedinicu(300_000_00));
    expect(podaci.limit).toBe(naGlavnuJedinicu(600_000_000));
    expect(podaci.preostalo).toBe(naGlavnuJedinicu(600_000_000 - 300_000_00));
  });

  it("vraća iznose u glavnoj jedinici valute (dinari), ne u parama", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Limit Alat Firma Konverzija");
    await napraviPrihod(biznis.id, { date: new Date("2026-06-01"), amount: 300_000_00, amountRsd: 300_000_00 });

    const rezultat = await izvrsi({ datum: "2026-06-15" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { ukupnoPrihod: number; limit: number; preostalo: number };
    expect(podaci.ukupnoPrihod).toBe(300_000);
    expect(podaci.limit).toBe(6_000_000);
    expect(podaci.preostalo).toBe(6_000_000 - 300_000);
  });

  it("isključuje prihod 'na_cekanju' iz zbira (ista zaštita kao Knjiga prihoda)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Limit Alat Firma 2");
    await napraviPrihod(biznis.id, { amount: 100_000_00, amountRsd: 100_000_00, status: "potvrdjen" });
    await napraviPrihod(biznis.id, { amount: 999_999_00, amountRsd: null, status: "na_cekanju" });

    const rezultat = await izvrsi({ datum: "2026-06-15" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { ukupnoPrihod: number }).ukupnoPrihod).toBe(naGlavnuJedinicu(100_000_00));
  });

  it("izolacija - firma B ne vidi prihod firme A", async () => {
    const { biznis: biznisA } = await napraviKorisnikaSaFirmom("Limit Alat Firma A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Limit Alat Firma B");
    await napraviPrihod(biznisA.id, { amount: 500_000_00, amountRsd: 500_000_00 });

    const rezultat = await izvrsi({ datum: "2026-06-15" }, { userId: korisnikB.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { ukupnoPrihod: number }).ukupnoPrihod).toBe(0);
  });

  it("neispravan 'datum' vraća {ok:false}, ne baca", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Limit Alat Firma Validacija");
    const rezultat = await izvrsi({ datum: "nije-datum" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(false);
  });
});
