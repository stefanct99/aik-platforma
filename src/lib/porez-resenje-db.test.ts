// Ručni unos rešenja (Korak 10b-1) - deo koji dotiče bazu. Integracioni test (aik_test), isti obrazac kao
// prihodi-db.test.ts: svaki test pravi sopstvenog korisnika/firmu, briše sve na kraju. Akcija
// (actions.ts) sama nema test - tanak omotač oko OVIH funkcija (ista sesija/headers() kao ostale akcije u
// projektu, testirano E2E - videti izveštaj).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import {
  getTrenutnoResenje,
  najnovijaGodinaZaFirmu,
  najnovijaGodinaZaKorisnika,
  sacuvajRucniUnosPoreza,
} from "./porez-resenje-db";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmom(nazivFirme: string) {
  const korisnik = await prisma.user.create({
    data: {
      id: randomUUID(),
      name: "Test korisnik",
      email: `test-${randomUUID()}@primer.rs`,
    },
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
  const biznis = await prisma.business.findFirstOrThrow({
    where: { ownerId: korisnik.id },
  });
  return { korisnik, biznis };
}

const IZNOSI = { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };

afterAll(async () => {
  await prisma.taxDocumentUpload.deleteMany({
    where: { business: { ownerId: { in: napravljeniKorisnici } } },
  });
  await prisma.taxDecision.deleteMany({
    where: { business: { ownerId: { in: napravljeniKorisnici } } },
  });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("sacuvajRucniUnosPoreza / getTrenutnoResenje (Korak 10b-1)", () => {
  it("prvi unos pravi TaxDecision (source='rucno', pib/fileName null) i četiri TaxObligation", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Porez Test Firma 1");

    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(rezultat.ok).toBe(true);

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    expect(rezultat).toEqual({ ok: true, decisionId: resenje.id, jePrvoResenje: true });
    expect(resenje.pib).toBeNull();
    expect(resenje.fileName).toBeNull();
    expect(resenje.source).toBe("rucno");
    expect(resenje.obligations).toHaveLength(4);
    const poVrsti = Object.fromEntries(resenje.obligations.map((o) => [o.kind, o.monthlyAmount]));
    expect(poVrsti).toEqual(IZNOSI);
    for (const o of resenje.obligations) {
      expect(o.recipientAccount).toBeNull();
      expect(o.referenceNumber).toBeNull();
    }
  });

  it("ponovni unos AŽURIRA iznose, ne pravi duplikat (ni TaxDecision ni TaxObligation)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Porez Test Firma 2");

    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    const novi = { porez: 500_000, pio: 1_300_000, zdravstveno: 530_000, nezaposlenost: 40_000 };
    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, novi);
    expect(rezultat.ok).toBe(true);

    const sveOdluke = await prisma.taxDecision.findMany({ where: { businessId: biznis.id } });
    expect(sveOdluke).toHaveLength(1);

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    // Korak 10e-11: NIJE prvo rešenje - firma je VEĆ sačuvala jednom iznad (ovo je ispravka iste godine).
    expect(rezultat).toEqual({ ok: true, decisionId: resenje.id, jePrvoResenje: false });
    expect(resenje.obligations).toHaveLength(4);
    const poVrsti = Object.fromEntries(resenje.obligations.map((o) => [o.kind, o.monthlyAmount]));
    expect(poVrsti).toEqual(novi);
  });

  it("izolacija: korisnik A ne vidi/ne diraa rešenje korisnika B", async () => {
    const a = await napraviKorisnikaSaFirmom("Porez Firma A");
    const b = await napraviKorisnikaSaFirmom("Porez Firma B");

    await sacuvajRucniUnosPoreza(b.korisnik.id, 2026, IZNOSI);
    const rezultatA = await sacuvajRucniUnosPoreza(a.korisnik.id, 2026, {
      porez: 1,
      pio: 1,
      zdravstveno: 1,
      nezaposlenost: 1,
    });
    expect(rezultatA.ok).toBe(true);

    const resenjeA = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: a.biznis.id, year: 2026 } },
    });
    expect(rezultatA).toEqual({ ok: true, decisionId: resenjeA.id, jePrvoResenje: true });

    const resenjeB = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: b.biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    const poVrstiB = Object.fromEntries(resenjeB.obligations.map((o) => [o.kind, o.monthlyAmount]));
    expect(poVrstiB).toEqual(IZNOSI);

    const trenutnoA = await getTrenutnoResenje(a.korisnik.id, 2026);
    expect(trenutnoA?.iznosi).toEqual({ porez: 1, pio: 1, zdravstveno: 1, nezaposlenost: 1 });
  });

  it("getTrenutnoResenje vraća null kad rešenje za tu godinu ne postoji", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Porez Test Firma 3");
    const rezultat = await getTrenutnoResenje(korisnik.id, 2026);
    expect(rezultat).toBeNull();
  });

  it("getTrenutnoResenje vraća tačne iznose posle čuvanja", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Porez Test Firma 4");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    const rezultat = await getTrenutnoResenje(korisnik.id, 2026);
    // "kontakt" (Korak 10c-1) je null za svaku stavku - ovaj poziv (kao i svi iznad) namerno ne prosleđuje
    // taj novi, opcioni parametar, isto kao pre Koraka 10c-1.
    expect(rezultat).toEqual({
      godina: 2026,
      iznosi: IZNOSI,
      kontakt: {
        porez: { racun: null, poziv: null },
        pio: { racun: null, poziv: null },
        zdravstveno: { racun: null, poziv: null },
        nezaposlenost: { racun: null, poziv: null },
      },
    });
  });

  it("čuva i čita račun primaoca i poziv na broj po stavci (Korak 10c-1)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Porez Test Firma 5");
    const kontakt = {
      porez: { racun: "84071112284347", poziv: "97 11-2026-0481" },
      pio: { racun: null, poziv: null },
      zdravstveno: { racun: "84072131184319", poziv: null },
      nezaposlenost: { racun: null, poziv: "97 14-2026-0481" },
    };
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI, kontakt);
    const rezultat = await getTrenutnoResenje(korisnik.id, 2026);
    expect(rezultat?.kontakt).toEqual(kontakt);
  });

  it("prazan string za račun/poziv se čuva kao null (zadatak: prazno polje je null)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Porez Test Firma 6");
    const prazanKontakt = {
      porez: { racun: "", poziv: "" },
      pio: { racun: "", poziv: "" },
      zdravstveno: { racun: "", poziv: "" },
      nezaposlenost: { racun: "", poziv: "" },
    };
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI, prazanKontakt);
    const rezultat = await getTrenutnoResenje(korisnik.id, 2026);
    for (const stavka of ["porez", "pio", "zdravstveno", "nezaposlenost"] as const) {
      expect(rezultat?.kontakt[stavka]).toEqual({ racun: null, poziv: null });
    }
  });

  it("poreklo (Korak 10e-3): čuva pib/fileName/source iz pročitanog rešenja", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Porez Test Firma 7");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI, undefined, {
      pib: "123456789",
      fileName: "Resenje_2026.pdf",
      source: "procitano",
    });
    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
    });
    expect(resenje.pib).toBe("123456789");
    expect(resenje.fileName).toBe("Resenje_2026.pdf");
    expect(resenje.source).toBe("procitano");
  });

  it("poreklo (Korak 10e-3): ažuriranje BEZ porekla vraća pib/fileName na null (podrazumevano ponašanje)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Porez Test Firma 8");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI, undefined, {
      pib: "123456789",
      fileName: "Resenje_2026.pdf",
      source: "procitano",
    });
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI); // ručna izmena, bez porekla (podrazumevano)
    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
    });
    expect(resenje.pib).toBeNull();
    expect(resenje.fileName).toBeNull();
    expect(resenje.source).toBe("rucno");
  });

  it("nepostojeća firma (korisnik bez završenog onboardinga) vraća grešku", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez firme", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);

    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(rezultat).toEqual({ ok: false, razlog: "Firma ne postoji." });
  });
});

describe("jePrvoResenje (Korak 10e-11)", () => {
  it("true kad firma nema nijedno ranije potvrđeno rešenje", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Prvo Rešenje Firma 1");
    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(rezultat.ok && rezultat.jePrvoResenje).toBe(true);
  });

  it("false kad firma već ima potvrđeno rešenje za DRUGU godinu", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Prvo Rešenje Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, 2025, IZNOSI);
    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(rezultat.ok && rezultat.jePrvoResenje).toBe(false);
  });

  it("rešenje DRUGE firme se ne računa - svaka firma ima sopstveno 'prvo'", async () => {
    const a = await napraviKorisnikaSaFirmom("Prvo Rešenje Firma A");
    const b = await napraviKorisnikaSaFirmom("Prvo Rešenje Firma B");
    await sacuvajRucniUnosPoreza(a.korisnik.id, 2026, IZNOSI);
    const rezultatB = await sacuvajRucniUnosPoreza(b.korisnik.id, 2026, IZNOSI);
    expect(rezultatB.ok && rezultatB.jePrvoResenje).toBe(true);
  });

  it("nepotvrđen upload (status 'procitano', bez TaxDecision) se NE računa kao potvrđeno rešenje", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Prvo Rešenje Firma 3");
    // Pročitano, ali NIKAD potvrđeno - ne pravi TaxDecision, jePrvoResenje mora i dalje biti true.
    await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey: `${randomUUID()}.pdf`,
        fileName: "nepotvrdjeno.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "procitano",
      },
    });

    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(rezultat.ok && rezultat.jePrvoResenje).toBe(true);
  });
});

describe("najnovijaGodinaZaFirmu / najnovijaGodinaZaKorisnika (Korak 10e-12)", () => {
  it("null kad firma nema nijedno sačuvano rešenje", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Najnovija Godina Firma 1");
    expect(await najnovijaGodinaZaFirmu(biznis.id)).toBeNull();
    expect(await najnovijaGodinaZaKorisnika(korisnik.id)).toBeNull();
  });

  it("vraća NAJVEĆU godinu kad firma ima više rešenja, bez obzira na redosled čuvanja", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Najnovija Godina Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, 2025, IZNOSI);
    await sacuvajRucniUnosPoreza(korisnik.id, 2023, IZNOSI);
    await sacuvajRucniUnosPoreza(korisnik.id, 2024, IZNOSI);
    expect(await najnovijaGodinaZaFirmu(biznis.id)).toBe(2025);
    expect(await najnovijaGodinaZaKorisnika(korisnik.id)).toBe(2025);
  });

  it("rešenje DRUGE firme se ne računa", async () => {
    const a = await napraviKorisnikaSaFirmom("Najnovija Godina Firma A");
    const b = await napraviKorisnikaSaFirmom("Najnovija Godina Firma B");
    await sacuvajRucniUnosPoreza(a.korisnik.id, 2030, IZNOSI);
    expect(await najnovijaGodinaZaFirmu(b.biznis.id)).toBeNull();
  });
});

// Korak 10e-12 (PorNov) - garancija da čuvanje NOVE godine pravi NOV TaxDecision red i NIKAD ne dira
// stare iznose (TaxObligation prethodne godine) ni plaćene uplate (TaxPayment) - testirano direktno nad
// sacuvajRucniUnosPoreza (deljena sa "Primeni nove iznose", primeniNacrtNovogResenja).
describe("sacuvajRucniUnosPoreza za NOVU godinu ne dira staro (Korak 10e-12)", () => {
  it("staro rešenje (iznosi, uplate) ostaje netaknuto posle čuvanja novije godine", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Novo Rešenje Ne Dira Staro");
    const staroIznosi = { porez: 100_00, pio: 200_00, zdravstveno: 300_00, nezaposlenost: 400_00 };
    const staroRezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2025, staroIznosi);
    if (!staroRezultat.ok) throw new Error("setup nije uspeo");

    const staraObaveza = await prisma.taxObligation.findFirstOrThrow({
      where: { decisionId: staroRezultat.decisionId, kind: "porez" },
    });
    await prisma.taxPayment.create({
      data: {
        businessId: biznis.id,
        obligationId: staraObaveza.id,
        year: 2025,
        month: 1,
        status: "placeno",
        paidDate: new Date("2025-02-10"),
        method: "qr",
      },
    });

    const noviIznosi = { porez: 999_00, pio: 999_00, zdravstveno: 999_00, nezaposlenost: 999_00 };
    const noviRezultat = await sacuvajRucniUnosPoreza(korisnik.id, 2026, noviIznosi);
    expect(noviRezultat.ok && noviRezultat.decisionId).not.toBe(staroRezultat.decisionId);

    const staroPosle = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2025 } },
      include: { obligations: true },
    });
    expect(staroPosle.obligations.find((o) => o.kind === "porez")?.monthlyAmount).toBe(10000);

    const uplataPosle = await prisma.taxPayment.findFirstOrThrow({ where: { obligationId: staraObaveza.id } });
    expect(uplataPosle.status).toBe("placeno");

    const brojOdlukaFirme = await prisma.taxDecision.count({ where: { businessId: biznis.id } });
    expect(brojOdlukaFirme).toBe(2);
  });
});
