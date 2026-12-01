// Upload rešenja (Korak 10e-1) - integracioni test (aik_test), isti obrazac kao
// porez-nacin-placanja-db.test.ts: svaki test pravi sopstvenog korisnika/firmu, briše sve na kraju.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { otpremiResenje, otpremiResenjeZaFirmu } from "./tax-document-upload-db";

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

const PDF_BAJTOVI = Buffer.from("%PDF-1.7\nprobno rešenje\n");

afterAll(async () => {
  await prisma.taxDocumentUpload.deleteMany({
    where: { business: { ownerId: { in: napravljeniKorisnici } } },
  });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("otpremiResenje", () => {
  it("čuva ispravan PDF i upisuje red u TaxDocumentUpload za firmu OVOG korisnika", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Upload Test Firma 1");
    const rezultat = await otpremiResenje(korisnik.id, {
      ime: "Resenje_2026.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const red = await prisma.taxDocumentUpload.findUniqueOrThrow({
      where: { id: rezultat.uploadId },
    });
    expect(red.businessId).toBe(biznis.id);
    expect(red.fileName).toBe("Resenje_2026.pdf");
    expect(red.mimeType).toBe("application/pdf");
    expect(red.sizeBytes).toBe(PDF_BAJTOVI.length);
    expect(red.status).toBe("ucitano");
    // Ključ fajla NIKAD ne sadrži originalno ime (zadatak).
    expect(red.storageKey).not.toContain("Resenje_2026");
    // Korak 10e-10: podrazumevan izvor je "aplikacija" (ovo je ručno otpremanje, ne mejl).
    expect(red.izvor).toBe("aplikacija");
  });

  it("otpremiResenjeZaFirmu sa izvor='mejl' - upisuje TAČNO taj izvor (Korak 10e-10, prijem-mejla-db.ts)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Upload Test Firma Mejl");
    const rezultat = await otpremiResenjeZaFirmu(
      biznis.id,
      { ime: "Resenje.pdf", velicina: PDF_BAJTOVI.length, bajtovi: PDF_BAJTOVI },
      "mejl",
    );
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const red = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: rezultat.uploadId } });
    expect(red.izvor).toBe("mejl");
  });

  it("odbija fajl preko 20 MB, ne upisuje ništa", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Upload Test Firma 2");
    const rezultat = await otpremiResenje(korisnik.id, {
      ime: "veliko.pdf",
      velicina: 20 * 1024 * 1024 + 1,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat).toEqual({ ok: false, razlog: '"veliko.pdf" je preko 20 MB, nije učitano.' });
  });

  it("odbija fajl čiji sadržaj nije PDF/JPG/PNG, bez obzira na ime", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Upload Test Firma 3");
    const tekst = Buffer.from("ovo nije pravi PDF, samo preimenovan tekst");
    const rezultat = await otpremiResenje(korisnik.id, {
      ime: "resenje.pdf", // ekstenzija LAŽE, sadržaj odlučuje
      velicina: tekst.length,
      bajtovi: tekst,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Fajl mora biti PDF, JPG ili PNG." });
  });

  it("odbija prazan fajl", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Upload Test Firma 4");
    const rezultat = await otpremiResenje(korisnik.id, { ime: "prazan.pdf", velicina: 0, bajtovi: Buffer.alloc(0) });
    expect(rezultat).toEqual({ ok: false, razlog: "Nije izabran fajl." });
  });

  it("korisnik bez firme - greška kao rezultat, ne izuzetak", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez firme", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    const rezultat = await otpremiResenje(korisnik.id, {
      ime: "resenje.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Firma ne postoji." });
  });

  it("izolacija: upload korisnika A se upisuje SAMO za njegovu firmu, ne za firmu korisnika B", async () => {
    const a = await napraviKorisnikaSaFirmom("Upload Firma A");
    const b = await napraviKorisnikaSaFirmom("Upload Firma B");

    const rezultat = await otpremiResenje(a.korisnik.id, {
      ime: "resenje.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const red = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: rezultat.uploadId } });
    expect(red.businessId).toBe(a.biznis.id);
    expect(red.businessId).not.toBe(b.biznis.id);

    const uploadiFirmeB = await prisma.taxDocumentUpload.findMany({
      where: { businessId: b.biznis.id },
    });
    expect(uploadiFirmeB).toHaveLength(0);
  });
});
