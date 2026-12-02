// Ekran "Porez i rokovi" (Korak 10b-2) - deo koji dotiče bazu. Korak 10e-8 dodaje "dokumenti" (kartica
// Rešenje prikazuje SVAKI potvrđen dokument posebno, sa svojim datumom potvrde) - isti obrazac testova
// kao resenje-potvrda-db.test.ts/porez-resenje-db.test.ts.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { fileStorage } from "./file-storage";
import { sacuvajRucniUnosPoreza } from "./porez-resenje-db";
import { getPoreskiPregled, imaMejlObavestenje, ucitajStanjePodeseno } from "./porez-pregled-db";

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

const IZNOSI = { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };

async function napraviPotvrdjenDokument(
  businessId: string,
  decisionId: string,
  opcije: { fileName: string; vrstaDokumenta: string; potvrdjenoDatum: Date },
) {
  const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nprobno\n"), ".pdf");
  return prisma.taxDocumentUpload.create({
    data: {
      businessId,
      decisionId,
      storageKey,
      fileName: opcije.fileName,
      mimeType: "application/pdf",
      sizeBytes: 20,
      status: "potvrdjeno",
      vrstaDokumenta: opcije.vrstaDokumenta,
      potvrdjenoDatum: opcije.potvrdjenoDatum,
    },
  });
}

afterAll(async () => {
  await prisma.taxDocumentUpload.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("getPoreskiPregled - dokumenti (Korak 10e-8)", () => {
  it("bez potvrđenih dokumenata (ručni unos) - dokumenti je praznа lista", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Pregled Dok Firma 1");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);

    const pregled = await getPoreskiPregled(korisnik.id, 2026, new Date("2026-01-15"));
    expect(pregled?.dokumenti).toEqual([]);
  });

  it("dva potvrđena dokumenta - redosled porez PA doprinosi, bez obzira na datum potvrde", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Dok Firma 2");
    const sacuvano = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(sacuvano.ok).toBe(true);
    if (!sacuvano.ok) return;

    // Doprinosi potvrđeni PRE poreza (obrnut redosled od prikaza) - redosled na kartici je FIKSAN
    // (porez, pa doprinosi), ne po datumu potvrde (zadatak tačka 3).
    const doprinosi = await napraviPotvrdjenDokument(biznis.id, sacuvano.decisionId, {
      fileName: "doprinosi.pdf",
      vrstaDokumenta: "doprinosi",
      potvrdjenoDatum: new Date("2026-01-10T09:00:00Z"),
    });
    const porez = await napraviPotvrdjenDokument(biznis.id, sacuvano.decisionId, {
      fileName: "porez.pdf",
      vrstaDokumenta: "porez",
      potvrdjenoDatum: new Date("2026-01-10T10:00:00Z"),
    });

    const pregled = await getPoreskiPregled(korisnik.id, 2026, new Date("2026-01-15"));
    expect(pregled?.dokumenti).toEqual([
      { id: porez.id, fileName: "porez.pdf", dodato: porez.potvrdjenoDatum },
      { id: doprinosi.id, fileName: "doprinosi.pdf", dodato: doprinosi.potvrdjenoDatum },
    ]);
  });

  it("dokument sa vrstom 'oba' (jedan fajl, obe grupe) - prikazuje se na mestu poreza (prvi)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Dok Firma 3");
    const sacuvano = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    expect(sacuvano.ok).toBe(true);
    if (!sacuvano.ok) return;

    const jedan = await napraviPotvrdjenDokument(biznis.id, sacuvano.decisionId, {
      fileName: "resenje-sve.pdf",
      vrstaDokumenta: "oba",
      potvrdjenoDatum: new Date("2026-01-10T09:00:00Z"),
    });

    const pregled = await getPoreskiPregled(korisnik.id, 2026, new Date("2026-01-15"));
    expect(pregled?.dokumenti).toEqual([{ id: jedan.id, fileName: "resenje-sve.pdf", dodato: jedan.potvrdjenoDatum }]);
  });

  it("stari potvrđen upload NEPOVEZAN sa ovom odlukom (druga godina) se NE pojavljuje", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Dok Firma 4");
    const sacuvano2026 = await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);
    const sacuvano2025 = await sacuvajRucniUnosPoreza(korisnik.id, 2025, IZNOSI);
    expect(sacuvano2026.ok && sacuvano2025.ok).toBe(true);
    if (!sacuvano2026.ok || !sacuvano2025.ok) return;

    await napraviPotvrdjenDokument(biznis.id, sacuvano2025.decisionId, {
      fileName: "porez-2025.pdf",
      vrstaDokumenta: "porez",
      potvrdjenoDatum: new Date("2025-01-10T09:00:00Z"),
    });

    const pregled2026 = await getPoreskiPregled(korisnik.id, 2026, new Date("2026-01-15"));
    expect(pregled2026?.dokumenti).toEqual([]);
  });
});

describe("imaMejlObavestenje (Korak 10e-10)", () => {
  async function napraviUpload(businessId: string, opcije: { izvor: string; status: string }) {
    const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nprobno\n"), ".pdf");
    return prisma.taxDocumentUpload.create({
      data: {
        businessId,
        storageKey,
        fileName: "resenje.pdf",
        mimeType: "application/pdf",
        sizeBytes: 20,
        izvor: opcije.izvor,
        status: opcije.status,
      },
    });
  }

  it("nema nijednog uploada - false", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Obaveštenje Firma 1");
    expect(await imaMejlObavestenje(korisnik.id)).toBe(false);
  });

  it("upload izvor='aplikacija', status='procitano' - false (nije mejl)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Obaveštenje Firma 2");
    await napraviUpload(biznis.id, { izvor: "aplikacija", status: "procitano" });
    expect(await imaMejlObavestenje(korisnik.id)).toBe(false);
  });

  it("upload izvor='mejl', status='procitano' - true", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Obaveštenje Firma 3");
    await napraviUpload(biznis.id, { izvor: "mejl", status: "procitano" });
    expect(await imaMejlObavestenje(korisnik.id)).toBe(true);
  });

  it("upload izvor='mejl', status='potvrdjeno' - false (već potvrđeno)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Obaveštenje Firma 4");
    await napraviUpload(biznis.id, { izvor: "mejl", status: "potvrdjeno" });
    expect(await imaMejlObavestenje(korisnik.id)).toBe(false);
  });

  it("upload izvor='mejl', status='zatvoreno' - false", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Obaveštenje Firma 5");
    await napraviUpload(biznis.id, { izvor: "mejl", status: "zatvoreno" });
    expect(await imaMejlObavestenje(korisnik.id)).toBe(false);
  });

  it("upload izvor='mejl', status='pogresna_firma' - false", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Obaveštenje Firma 6");
    await napraviUpload(biznis.id, { izvor: "mejl", status: "pogresna_firma" });
    expect(await imaMejlObavestenje(korisnik.id)).toBe(false);
  });

  it("mejl upload DRUGE firme - false (ne vidi se kod prve)", async () => {
    const a = await napraviKorisnikaSaFirmom("Obaveštenje Firma A");
    const b = await napraviKorisnikaSaFirmom("Obaveštenje Firma B");
    await napraviUpload(b.biznis.id, { izvor: "mejl", status: "procitano" });
    expect(await imaMejlObavestenje(a.korisnik.id)).toBe(false);
    expect(await imaMejlObavestenje(b.korisnik.id)).toBe(true);
  });
});

describe("ucitajStanjePodeseno (Korak 10e-11, zaštita rute /porez/podeseno)", () => {
  it("vraća null kad firma nema nijedno potvrđeno rešenje - ruta preusmerava na /porez", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Podeseno Firma 1");
    expect(await ucitajStanjePodeseno(korisnik.id, new Date("2026-01-15"))).toBeNull();
  });

  it("vraća pregled kad firma ima potvrđeno rešenje - tačan iznos i prvi rok", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Podeseno Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);

    const pregled = await ucitajStanjePodeseno(korisnik.id, new Date("2026-01-15"));
    expect(pregled?.godina).toBe(2026);
    expect(pregled?.ukupnoMesecno).toBe(
      IZNOSI.porez + IZNOSI.pio + IZNOSI.zdravstveno + IZNOSI.nezaposlenost,
    );
    expect(pregled?.sledeceUplate.length).toBeGreaterThan(0);
  });

  it("ostaje dostupna i posle 'prvog puta' (osvežavanje stranice) - ne gleda da li je OVO bilo prvo", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Podeseno Firma 3");
    // Dve odluke (2025 pa 2026) - druga definitivno NIJE "prvo rešenje" (jePrvoResenje:false), ali ruta
    // i dalje mora da prikaže ekran ako se na njega ponovo navigira (zadatak: "osveženje je u redu").
    await sacuvajRucniUnosPoreza(korisnik.id, 2025, IZNOSI);
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);

    const pregled = await ucitajStanjePodeseno(korisnik.id, new Date("2026-01-15"));
    expect(pregled).not.toBeNull();
  });

  it("koristi NAJNOVIJU (po godini) odluku kad firma ima više", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Podeseno Firma 4");
    await sacuvajRucniUnosPoreza(korisnik.id, 2025, IZNOSI);
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, {
      porez: 1,
      pio: 1,
      zdravstveno: 1,
      nezaposlenost: 1,
    });

    const pregled = await ucitajStanjePodeseno(korisnik.id, new Date("2026-01-15"));
    expect(pregled?.godina).toBe(2026);
  });
});
