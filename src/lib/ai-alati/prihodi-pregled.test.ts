import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { izvrsi } from "./prihodi-pregled";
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
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("prihodi_pregled", () => {
  it("ukupan prihod za period, raščlanjen po mesecu", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Alat Firma 1");
    await napraviPrihod(biznis.id, { date: new Date("2026-01-10"), amount: 100_000_00, amountRsd: 100_000_00 });
    await napraviPrihod(biznis.id, { date: new Date("2026-02-20"), amount: 200_000_00, amountRsd: 200_000_00 });

    const rezultat = await izvrsi({ od: "2026-01-01", do: "2026-12-31" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { ukupnoPrihod: number; poMesecu: { mesec: string; iznos: number }[] };
    expect(podaci.ukupnoPrihod).toBe(naGlavnuJedinicu(300_000_00));
    expect(podaci.poMesecu).toEqual([
      { mesec: "2026-01", iznos: naGlavnuJedinicu(100_000_00) },
      { mesec: "2026-02", iznos: naGlavnuJedinicu(200_000_00) },
    ]);
  });

  it("vraća iznose u glavnoj jedinici valute (dinari), ne u parama", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Alat Firma Konverzija");
    await napraviPrihod(biznis.id, { date: new Date("2026-01-10"), amount: 100_000_00, amountRsd: 100_000_00 });

    const rezultat = await izvrsi({ od: "2026-01-01", do: "2026-12-31" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { ukupnoPrihod: number; poMesecu: { mesec: string; iznos: number }[] };
    expect(podaci.ukupnoPrihod).toBe(100_000);
    expect(podaci.poMesecu).toEqual([{ mesec: "2026-01", iznos: 100_000 }]);
  });

  it("filter po klijentu (deo naziva, bez razlike velikih/malih slova)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Alat Firma 2");
    const klijentA = await prisma.client.create({ data: { businessId: biznis.id, name: "Acme Doo", address: "Test 1" } });
    const klijentB = await prisma.client.create({ data: { businessId: biznis.id, name: "Drugi Klijent", address: "Test 2" } });
    await napraviPrihod(biznis.id, { date: new Date("2026-01-10"), amount: 50_000_00, amountRsd: 50_000_00, clientId: klijentA.id });
    await napraviPrihod(biznis.id, { date: new Date("2026-01-11"), amount: 70_000_00, amountRsd: 70_000_00, clientId: klijentB.id });

    const rezultat = await izvrsi({ od: "2026-01-01", do: "2026-12-31", klijent: "acme" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { ukupnoPrihod: number }).ukupnoPrihod).toBe(naGlavnuJedinicu(50_000_00));
  });

  it("izolacija - ne vidi prihod druge firme", async () => {
    const { biznis: biznisA } = await napraviKorisnikaSaFirmom("Pregled Alat Firma A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Pregled Alat Firma B");
    await napraviPrihod(biznisA.id, { date: new Date("2026-01-10"), amount: 999_000_00, amountRsd: 999_000_00 });

    const rezultat = await izvrsi({ od: "2026-01-01", do: "2026-12-31" }, { userId: korisnikB.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { ukupnoPrihod: number }).ukupnoPrihod).toBe(0);
  });

  it("'od' posle 'do' je greška, ne baca", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Pregled Alat Firma Validacija");
    const rezultat = await izvrsi({ od: "2026-12-31", do: "2026-01-01" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(false);
  });
});
