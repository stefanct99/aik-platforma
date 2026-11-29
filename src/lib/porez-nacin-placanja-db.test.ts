// Način plaćanja rešenja (Korak 10d-1) - integracioni test (aik_test), isti obrazac kao
// porez-placanje-db.test.ts: svaki test pravi sopstvenog korisnika/firmu/rešenje, briše sve na kraju.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { sacuvajRucniUnosPoreza } from "./porez-resenje-db";
import { postaviTrajniNalog } from "./porez-nacin-placanja-db";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmomIResenjem(nazivFirme: string) {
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

  const godina = new Date().getFullYear();
  await sacuvajRucniUnosPoreza(korisnik.id, godina, {
    porez: 495_000,
    pio: 1_231_128,
    zdravstveno: 528_359,
    nezaposlenost: 38_473,
  });
  const resenje = await prisma.taxDecision.findUniqueOrThrow({
    where: { businessId_year: { businessId: biznis.id, year: godina } },
  });
  return { korisnik, biznis, resenje, godina };
}

afterAll(async () => {
  await prisma.taxDecision.deleteMany({
    where: { business: { ownerId: { in: napravljeniKorisnici } } },
  });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("postaviTrajniNalog", () => {
  it("podrazumevana vrednost novog rešenja je 'manual'", async () => {
    const { resenje } = await napraviKorisnikaSaFirmomIResenjem("Nacin Placanja Firma 1");
    expect(resenje.paymentMode).toBe("manual");
  });

  it("postavlja paymentMode na 'trajni_nalog' za rešenje OVOG korisnika", async () => {
    const { korisnik, biznis, godina } = await napraviKorisnikaSaFirmomIResenjem(
      "Nacin Placanja Firma 2",
    );
    const rezultat = await postaviTrajniNalog(korisnik.id, new Date(godina, 10, 20));
    expect(rezultat).toEqual({ ok: true });

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: godina } },
    });
    expect(resenje.paymentMode).toBe("trajni_nalog");
  });

  it("izolacija: postavljanje za korisnika A ne dira rešenje korisnika B", async () => {
    const a = await napraviKorisnikaSaFirmomIResenjem("Nacin Placanja Firma A");
    const b = await napraviKorisnikaSaFirmomIResenjem("Nacin Placanja Firma B");

    const rezultat = await postaviTrajniNalog(a.korisnik.id, new Date(a.godina, 10, 20));
    expect(rezultat).toEqual({ ok: true });

    const resenjeA = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: a.biznis.id, year: a.godina } },
    });
    const resenjeB = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: b.biznis.id, year: b.godina } },
    });
    expect(resenjeA.paymentMode).toBe("trajni_nalog");
    expect(resenjeB.paymentMode).toBe("manual");
  });

  it("korisnik bez firme -> greška kao rezultat (ne izuzetak)", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez firme", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    const rezultat = await postaviTrajniNalog(korisnik.id, new Date());
    expect(rezultat).toEqual({ ok: false, razlog: "Firma ne postoji." });
  });

  it("firma bez rešenja za tekuću godinu -> greška kao rezultat", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez rešenja", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    await saveOnboardingStep1(korisnik.id, {
      ownerName: "Test",
      name: "Nacin Placanja Firma Bez Resenja",
      pib: nasumicniPib(),
      mb: "11112222",
      delatnostCode: "6201",
      delatnostName: "Računarsko programiranje",
      regDate: new Date("2024-01-01"),
    });
    const rezultat = await postaviTrajniNalog(korisnik.id, new Date());
    expect(rezultat).toEqual({ ok: false, razlog: "Rešenje ne postoji." });
  });

  it("ponovno pozivanje (već 'trajni_nalog') ostaje 'trajni_nalog', ne pada", async () => {
    const { korisnik, biznis, godina } = await napraviKorisnikaSaFirmomIResenjem(
      "Nacin Placanja Firma Ponovo",
    );
    await postaviTrajniNalog(korisnik.id, new Date(godina, 10, 20));
    const drugiPut = await postaviTrajniNalog(korisnik.id, new Date(godina, 10, 20));
    expect(drugiPut).toEqual({ ok: true });

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: godina } },
    });
    expect(resenje.paymentMode).toBe("trajni_nalog");
  });
});
