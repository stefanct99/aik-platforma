// Čišćenje napuštenih otpremanja (Korak 10e-7e) - integracioni test (aik_test), isti obrazac kao
// resenje-potvrda-db.test.ts.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { fileStorage } from "./file-storage";
import { DANA_DO_CISCENJA_NAPUSTENIH, obrisiNapustenaOtpremanja } from "./resenje-ciscenje-db";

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

async function napraviUpload(businessId: string, status: string, createdAt: Date) {
  const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nprobno\n"), ".pdf");
  return prisma.taxDocumentUpload.create({
    data: {
      businessId,
      storageKey,
      fileName: "probno.pdf",
      mimeType: "application/pdf",
      sizeBytes: 20,
      status,
      createdAt,
    },
  });
}

// Dana PRE sada - koristi se da se napravi red "star X dana" (granica čišćenja je DANA_DO_CISCENJA_NAPUSTENIH).
function pre(dana: number): Date {
  return new Date(Date.now() - dana * 24 * 60 * 60 * 1000);
}

afterAll(async () => {
  await prisma.taxDocumentUpload.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("obrisiNapustenaOtpremanja", () => {
  it("briše red i fajl stariji od granice (status 'procitano')", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Čišćenje Firma 1");
    const stari = await napraviUpload(biznis.id, "procitano", pre(DANA_DO_CISCENJA_NAPUSTENIH + 1));

    const rezultat = await obrisiNapustenaOtpremanja(biznis.id);
    expect(rezultat).toEqual({ obrisano: 1 });

    expect(await prisma.taxDocumentUpload.findUnique({ where: { id: stari.id } })).toBeNull();
    await expect(fileStorage.read(stari.storageKey)).rejects.toThrow();
  });

  it("NE briše red mlađi od granice (zadatak: 'granica 7 dana')", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Čišćenje Firma 2");
    const skoro = await napraviUpload(biznis.id, "procitano", pre(DANA_DO_CISCENJA_NAPUSTENIH - 1));

    const rezultat = await obrisiNapustenaOtpremanja(biznis.id);
    expect(rezultat).toEqual({ obrisano: 0 });
    expect(await prisma.taxDocumentUpload.findUnique({ where: { id: skoro.id } })).not.toBeNull();
  });

  it("briše SVA 4 statusa koja imaju fajl (ucitano, procitano, greska_citanja, pogresna_firma)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Čišćenje Firma 3");
    const stariDan = pre(DANA_DO_CISCENJA_NAPUSTENIH + 1);
    await napraviUpload(biznis.id, "ucitano", stariDan);
    await napraviUpload(biznis.id, "procitano", stariDan);
    await napraviUpload(biznis.id, "greska_citanja", stariDan);
    await napraviUpload(biznis.id, "pogresna_firma", stariDan);

    const rezultat = await obrisiNapustenaOtpremanja(biznis.id);
    expect(rezultat).toEqual({ obrisano: 4 });
    expect(await prisma.taxDocumentUpload.count({ where: { businessId: biznis.id } })).toBe(0);
  });

  it("NE briše 'potvrdjeno' ni 'zatvoreno' bez obzira na starost (nemaju fajl, služe za evidenciju/limit)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Čišćenje Firma 4");
    const stariDan = pre(DANA_DO_CISCENJA_NAPUSTENIH + 30);
    const potvrdjeno = await napraviUpload(biznis.id, "potvrdjeno", stariDan);
    const zatvoreno = await napraviUpload(biznis.id, "zatvoreno", stariDan);

    const rezultat = await obrisiNapustenaOtpremanja(biznis.id);
    expect(rezultat).toEqual({ obrisano: 0 });
    expect(await prisma.taxDocumentUpload.findUnique({ where: { id: potvrdjeno.id } })).not.toBeNull();
    expect(await prisma.taxDocumentUpload.findUnique({ where: { id: zatvoreno.id } })).not.toBeNull();
  });

  it("vlasništvo - SA businessId briše SAMO tu firmu, ne tuđu", async () => {
    const a = await napraviKorisnikaSaFirmom("Čišćenje Firma A");
    const b = await napraviKorisnikaSaFirmom("Čišćenje Firma B");
    const stariDan = pre(DANA_DO_CISCENJA_NAPUSTENIH + 1);
    await napraviUpload(a.biznis.id, "procitano", stariDan);
    const bUpload = await napraviUpload(b.biznis.id, "procitano", stariDan);

    await obrisiNapustenaOtpremanja(a.biznis.id);

    expect(await prisma.taxDocumentUpload.count({ where: { businessId: a.biznis.id } })).toBe(0);
    expect(await prisma.taxDocumentUpload.findUnique({ where: { id: bUpload.id } })).not.toBeNull();
  });

  it("BEZ businessId - čisti SVE firme odjednom (zadatak tačka 2, za budući zakazan posao)", async () => {
    const a = await napraviKorisnikaSaFirmom("Čišćenje Firma C");
    const b = await napraviKorisnikaSaFirmom("Čišćenje Firma D");
    const stariDan = pre(DANA_DO_CISCENJA_NAPUSTENIH + 1);
    await napraviUpload(a.biznis.id, "procitano", stariDan);
    await napraviUpload(b.biznis.id, "procitano", stariDan);

    await obrisiNapustenaOtpremanja();

    expect(await prisma.taxDocumentUpload.count({ where: { businessId: a.biznis.id } })).toBe(0);
    expect(await prisma.taxDocumentUpload.count({ where: { businessId: b.biznis.id } })).toBe(0);
  });
});
