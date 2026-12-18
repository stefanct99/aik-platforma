// Gmail prosleđivanje - DB sloj (Korak 9j, integracioni test, aik_test) - isti obrazac fiksture kao
// prijem-mejla-db.test.ts (saveOnboardingStep1 pa ucitajGmailPotvrdniKod preko userId).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { ucitajGmailPotvrdniKod, upisiGmailPotvrdniKodAkoJeste } from "./gmail-prosledjivanje-db";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmom(nazivFirme: string) {
  const email = `test-${randomUUID()}@primer.rs`;
  const korisnik = await prisma.user.create({ data: { id: randomUUID(), name: "Test korisnik", email } });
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

afterAll(async () => {
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("upisiGmailPotvrdniKodAkoJeste / ucitajGmailPotvrdniKod (Korak 9j)", () => {
  it("kod === null - ništa se ne upisuje", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Gmail DB Test 1");
    await upisiGmailPotvrdniKodAkoJeste(biznis.id, null, new Date());

    const procitano = await ucitajGmailPotvrdniKod(korisnik.id, new Date());
    expect(procitano).toBeNull();
  });

  it("kod upisan - čita se tačan kod i vreme prijema", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Gmail DB Test 2");
    const primljenoAt = new Date("2026-06-01T10:00:00Z");
    await upisiGmailPotvrdniKodAkoJeste(biznis.id, "111222", primljenoAt);

    const procitano = await ucitajGmailPotvrdniKod(korisnik.id, primljenoAt);
    expect(procitano?.kod).toBe("111222");
    expect(procitano?.primljenoAt.toISOString()).toBe(primljenoAt.toISOString());
  });

  it("stigne DRUGI kod - zamenjuje stari (samo najnoviji važi, zadatak)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Gmail DB Test 3");
    await upisiGmailPotvrdniKodAkoJeste(biznis.id, "111111", new Date("2026-06-01T10:00:00Z"));
    await upisiGmailPotvrdniKodAkoJeste(biznis.id, "222222", new Date("2026-06-01T10:05:00Z"));

    const procitano = await ucitajGmailPotvrdniKod(korisnik.id, new Date("2026-06-01T10:06:00Z"));
    expect(procitano?.kod).toBe("222222");
  });

  it("kod star tačno 48h ili više - tretira se kao da ne postoji", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Gmail DB Test 4");
    const primljenoAt = new Date("2026-06-01T00:00:00Z");
    await upisiGmailPotvrdniKodAkoJeste(biznis.id, "333333", primljenoAt);

    const pre48h = await ucitajGmailPotvrdniKod(korisnik.id, new Date("2026-06-02T23:59:00Z"));
    expect(pre48h?.kod).toBe("333333");

    const posle48h = await ucitajGmailPotvrdniKod(korisnik.id, new Date("2026-06-03T00:00:00Z"));
    expect(posle48h).toBeNull();
  });

  it("korisnik bez firme - null (nikad ne baca)", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez firme", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    expect(await ucitajGmailPotvrdniKod(korisnik.id, new Date())).toBeNull();
  });
});
