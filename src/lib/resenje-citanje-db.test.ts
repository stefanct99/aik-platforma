// Povezivanje upload + AI čitanje (Korak 10e-2) - integracioni test (aik_test), isti obrazac kao
// tax-document-upload-db.test.ts. resenje-citanje.ts (STVARNI poziv API-ja) je MOCK-ovan - ovaj fajl
// testira SAMO orkestraciju (dnevni limit, upis statusa/parsedResult), ne sâmo čitanje.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";

const mockProcitajResenje = vi.fn();
vi.mock("./resenje-citanje", () => ({ procitajResenje: mockProcitajResenje }));

const { otpremiIProcitajResenje, NAJVISE_CITANJA_DNEVNO } = await import("./resenje-citanje-db");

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
const PROCITANO_PRAZNO = {
  godina: 2026,
  pib: "123456789",
  stavke: {
    porez: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    pio: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    zdravstveno: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    nezaposlenost: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
  },
};

afterAll(async () => {
  await prisma.taxDocumentUpload.deleteMany({
    where: { business: { ownerId: { in: napravljeniKorisnici } } },
  });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("otpremiIProcitajResenje", () => {
  it("uspešno čitanje - upisuje status 'procitano' i pročitane vrednosti", async () => {
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: PROCITANO_PRAZNO });
    const { korisnik } = await napraviKorisnikaSaFirmom("Čitanje Test Firma 1");

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "Resenje.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const red = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: rezultat.uploadId } });
    expect(red.status).toBe("procitano");
    expect(red.parsedResult).toEqual(PROCITANO_PRAZNO);
  });

  it("neuspešno čitanje - upisuje status 'greska_citanja', vraća razlog, NE upisuje parsedResult", async () => {
    mockProcitajResenje.mockResolvedValueOnce({ ok: false, razlog: "Rešenje nije moglo da se pročita." });
    const { korisnik } = await napraviKorisnikaSaFirmom("Čitanje Test Firma 2");

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "Resenje.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Rešenje nije moglo da se pročita." });

    const red = await prisma.taxDocumentUpload.findFirstOrThrow({
      where: { fileName: "Resenje.pdf", business: { ownerId: korisnik.id } },
    });
    expect(red.status).toBe("greska_citanja");
    expect(red.parsedResult).toBeNull();
  });

  it("loš tip/veličina fajla (10e-1) - odbija se PRE poziva čitanja, procitajResenje se ne zove", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Čitanje Test Firma 3");
    mockProcitajResenje.mockClear();

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "tekst.pdf",
      velicina: 5,
      bajtovi: Buffer.from("tekst"),
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Fajl mora biti PDF, JPG ili PNG." });
    expect(mockProcitajResenje).not.toHaveBeenCalled();
  });

  it(`dnevni limit od ${NAJVISE_CITANJA_DNEVNO} čitanja - ${NAJVISE_CITANJA_DNEVNO + 1}. zahtev se odbija BEZ čuvanja fajla i BEZ poziva čitanja`, async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Čitanje Test Firma Limit");

    for (let i = 0; i < NAJVISE_CITANJA_DNEVNO; i++) {
      mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: PROCITANO_PRAZNO });
      const r = await otpremiIProcitajResenje(korisnik.id, {
        ime: `Resenje-${i}.pdf`,
        velicina: PDF_BAJTOVI.length,
        bajtovi: PDF_BAJTOVI,
      });
      expect(r.ok).toBe(true);
    }

    const brojPreLimita = await prisma.taxDocumentUpload.count({ where: { businessId: biznis.id } });
    expect(brojPreLimita).toBe(NAJVISE_CITANJA_DNEVNO);

    mockProcitajResenje.mockClear();
    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "Resenje-preko-limita.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.razlog).toContain(`${NAJVISE_CITANJA_DNEVNO}`);
    expect(mockProcitajResenje).not.toHaveBeenCalled();

    // Fajl preko limita se NIJE ni sačuvao - broj redova ostaje isti kao pre.
    const brojPosleLimita = await prisma.taxDocumentUpload.count({ where: { businessId: biznis.id } });
    expect(brojPosleLimita).toBe(NAJVISE_CITANJA_DNEVNO);
  });

  it("korisnik bez firme - greška kao rezultat, ne izuzetak", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez firme", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "resenje.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Firma ne postoji." });
  });
});
