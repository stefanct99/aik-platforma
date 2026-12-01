// Povezivanje upload + AI čitanje (Korak 10e-2) - integracioni test (aik_test), isti obrazac kao
// tax-document-upload-db.test.ts. resenje-citanje.ts (STVARNI poziv API-ja) je MOCK-ovan - ovaj fajl
// testira SAMO orkestraciju (dnevni limit, upis statusa/parsedResult), ne sâmo čitanje.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";

const mockProcitajResenje = vi.fn();
// Korak 10e-7c: resenje-potvrda-db.ts (pozvan posredno preko otpremiIProcitajResenje -> sastaviPregled)
// uvozi i STAVKE_ZA_VRSTU_DOKUMENTA iz ./resenje-citanje - partial mock (importOriginal) umesto potpune
// zamene, da se ne mora ručno održavati kopija te mape ovde.
vi.mock("./resenje-citanje", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./resenje-citanje")>();
  return { ...stvarno, procitajResenje: mockProcitajResenje };
});

// Korak 10e-7e: STVARNA implementacija po podrazumevanom ponašanju (ne utiče na postojeće testove - svi
// redovi ovde su upravo napravljeni, nikad stariji od 7 dana), samo da se MOŽE privremeno zameniti
// greškom u jednom testu (ispod) - provera da čišćenje nikad ne obori otpremanje.
const mockObrisiNapustena = vi.fn();
vi.mock("./resenje-ciscenje-db", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./resenje-ciscenje-db")>();
  mockObrisiNapustena.mockImplementation(stvarno.obrisiNapustenaOtpremanja);
  return { ...stvarno, obrisiNapustenaOtpremanja: mockObrisiNapustena };
});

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
// pib: null (NE pročitan) - ovi testovi proveravaju orkestraciju/limit, ne poređenje PIB-a (Korak 10e-4,
// posebno testirano niže) - null nikad nije "neslaganje" (zadatak tačka 2), nasumičan PIB firme ispod
// (napraviKorisnikaSaFirmom) bi se inače slučajno POKLOPIO ili NE poklopio sa fiksnim PIB-om ovde.
const PROCITANO_PRAZNO = {
  godina: 2026,
  pib: null,
  // Korak 10e-7b: polje dodato nakon ovog testa - "oba" je bezopasan placeholder (sve stavke su ovde
  // prazne, ne testira se klasifikacija po vrsti dokumenta u ovom fajlu).
  vrstaDokumenta: "oba" as const,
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
    expect(rezultat.tip).toBe("procitano");
    if (rezultat.tip !== "procitano") return;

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
    expect(rezultat).toEqual({ tip: "greska", razlog: "Rešenje nije moglo da se pročita." });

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
    expect(rezultat).toEqual({ tip: "greska", razlog: "Fajl mora biti PDF, JPG ili PNG." });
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
      expect(r.tip).toBe("procitano");
    }

    const brojPreLimita = await prisma.taxDocumentUpload.count({ where: { businessId: biznis.id } });
    expect(brojPreLimita).toBe(NAJVISE_CITANJA_DNEVNO);

    mockProcitajResenje.mockClear();
    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "Resenje-preko-limita.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.tip).toBe("greska");
    if (rezultat.tip !== "greska") return;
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
    expect(rezultat).toEqual({ tip: "greska", razlog: "Firma ne postoji." });
  });
});

async function napraviKorisnikaSaFirmomIPibom(nazivFirme: string, pib: string) {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: nazivFirme,
    pib,
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  return { korisnik, biznis };
}

function procitanoSaPibom(pib: string | null) {
  return { ...PROCITANO_PRAZNO, pib };
}

describe("otpremiIProcitajResenje - poređenje PIB-a (Korak 10e-4)", () => {
  it("PIB se poklapa (uz razmake i crtice u pročitanom tekstu) - ponaša se kao do sada, status 'procitano'", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIPibom("PIB Test Firma 1", "123456789");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: procitanoSaPibom("123-456 789") });

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "r.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.tip).toBe("procitano");
    if (rezultat.tip !== "procitano") return;

    const red = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: rezultat.uploadId } });
    expect(red.status).toBe("procitano");
    expect(red.parsedResult).not.toBeNull();
  });

  it("PIB se NE poklapa - briše fajl i parsedResult, status 'pogresna_firma', vraća oba PIB-a", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmomIPibom("PIB Test Firma 2", "223456789");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: procitanoSaPibom("987654321") });

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "r.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat).toEqual({
      tip: "pogresna_firma",
      uploadId: expect.any(String),
      pibNaResenju: "987654321",
      pibFirme: "223456789",
    });
    if (rezultat.tip !== "pogresna_firma") return;

    const red = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: rezultat.uploadId } });
    expect(red.status).toBe("pogresna_firma");
    expect(red.parsedResult).toBeNull();
    expect(red.pibNaResenju).toBe("987654321");
    expect(red.pibFirme).toBe("223456789");
    expect(red.businessId).toBe(biznis.id);
    // Originalni fajl je OBRISAN (zadatak tačka 1) - čitanje iz storage-a sada baca grešku.
    const { fileStorage } = await import("./file-storage");
    await expect(fileStorage.read(red.storageKey)).rejects.toThrow();

    // Dnevni limit se i dalje računa (zadatak tačka 4).
    const brojCitanja = await prisma.taxDocumentUpload.count({
      where: { businessId: biznis.id, status: { in: ["procitano", "greska_citanja", "pogresna_firma"] } },
    });
    expect(brojCitanja).toBe(1);
  });

  it("PIB na rešenju nije pročitan (null) - NIJE neslaganje, ostaje 'procitano'", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIPibom("PIB Test Firma 3", "323456789");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: procitanoSaPibom(null) });

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "r.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.tip).toBe("procitano");
  });

  it("Business.pib nije postavljen (prazan) - NIJE neslaganje čak i kad je PIB na rešenju pročitan", async () => {
    // Business.pib je @unique/obavezan u šemi (onboarding ga uvek traži) - prazna niska ovde SIMULIRA
    // odbrambeni slučaj "nije postavljen" (zadatak tačka 2), ne stvaran korisnički tok.
    const { korisnik } = await napraviKorisnikaSaFirmomIPibom("PIB Test Firma 4", "");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: procitanoSaPibom("987654321") });

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "r.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });
    expect(rezultat.tip).toBe("procitano");
  });
});

describe("otpremiIProcitajResenje - čišćenje napuštenih otpremanja (Korak 10e-7e)", () => {
  it("greška u čišćenju (npr. storage sloj) NE obara otpremanje - uhvaćena i samo zabeležena", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Čišćenje Greška Test Firma");
    mockObrisiNapustena.mockRejectedValueOnce(new Error("probna greška storage sloja"));
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: PROCITANO_PRAZNO });
    const greska = vi.spyOn(console, "error").mockImplementation(() => {});

    const rezultat = await otpremiIProcitajResenje(korisnik.id, {
      ime: "r.pdf",
      velicina: PDF_BAJTOVI.length,
      bajtovi: PDF_BAJTOVI,
    });

    expect(rezultat.tip).toBe("procitano");
    expect(greska).toHaveBeenCalled();
    greska.mockRestore();
  });
});
