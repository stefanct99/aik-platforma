// "Novo rešenje za {godina}." (Korak 10e-12, PorNov) - integracioni test (aik_test) za granu upload/mejl
// (ucitajPoredjenjeIzUploada), isti obrazac kao resenje-potvrda-db.test.ts. Grana ručnog unosa (nacrt iz
// httpOnly kolačića - sacuvajNacrtNovogResenja/primeniNacrtNovogResenja) zahteva next/headers cookies() u
// zahtevu (Server Action/komponenta) - isti razlog zbog kog actions.ts fajlovi u ovom projektu nemaju
// sopstveni jedinični test (videti porez-resenje-db.test.ts, zaglavlje) - testirana je E2E
// (e2e/porez-novo-resenje.spec.ts), ne ovde.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { fileStorage } from "./file-storage";
import { sacuvajRucniUnosPoreza } from "./porez-resenje-db";
import { ucitajPoredjenjeIzUploada } from "./porez-novo-resenje-db";
import type { ProcitanoResenje, StavkaCitanja } from "./resenje-citanje";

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

afterAll(async () => {
  await prisma.taxDocumentUpload.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

const STAVKA = (para: number, racun: string, poziv: string): StavkaCitanja => ({
  mesecniIznosPara: para,
  racunPrimaoca: racun,
  pozivNaBroj: poziv,
  trebaRucnuProveru: false,
});

function potpunPregled(godina: number, porezPara: number): ProcitanoResenje {
  return {
    godina,
    pib: "123456789", // nebitno da li se poklapa sa firmom - provera je UZVODNO, videti resenje-potvrda-db.ts
    vrstaDokumenta: "oba",
    stavke: {
      porez: STAVKA(porezPara, "84071112284347", "97 11-2026-0481"),
      pio: STAVKA(1_231_128, "84072121184326", "97 12-2026-0481"),
      zdravstveno: STAVKA(528_359, "84072131184319", "97 13-2026-0481"),
      nezaposlenost: STAVKA(38_473, "84072141184312", "97 14-2026-0481"),
    },
  };
}

async function napraviUpload(businessId: string, parsedResult: ProcitanoResenje) {
  const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nprobno\n"), ".pdf");
  return prisma.taxDocumentUpload.create({
    data: {
      businessId,
      storageKey,
      fileName: "Resenje.pdf",
      mimeType: "application/pdf",
      sizeBytes: 20,
      status: "procitano",
      parsedResult,
    },
  });
}

const STARI_IZNOSI = { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };

describe("ucitajPoredjenjeIzUploada (Korak 10e-12, PorNov)", () => {
  it("vraća poređenje kad je upload za godinu NOVIJU od najnovije sačuvane", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("PorNov Upload Firma 1");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, STARI_IZNOSI);
    const upload = await napraviUpload(biznis.id, potpunPregled(2027, 510_000));

    const poredjenje = await ucitajPoredjenjeIzUploada(korisnik.id, upload.id);
    expect(poredjenje).not.toBeNull();
    if (!poredjenje) return;
    expect(poredjenje.godina).toBe(2027);
    expect(poredjenje.staraGodina).toBe(2026);
    expect(poredjenje.primeni).toEqual({ tip: "upload", uploadId: upload.id });
    expect(poredjenje.ispraviHref).toBe(`/porez/unos?uploadId=${upload.id}`);
    const porez = poredjenje.poredjenje.stavke.find((s) => s.vrsta === "porez");
    expect(porez).toEqual({ vrsta: "porez", naziv: expect.any(String), staroPara: 495_000, novoPara: 510_000, razlikaPara: 15_000 });
    expect(poredjenje.poredjenje.znacka).toBe("veci");
  });

  it("vraća null kad upload NIJE za godinu noviju (ista godina kao najnovija) - nije PorNov tok", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("PorNov Upload Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, STARI_IZNOSI);
    const upload = await napraviUpload(biznis.id, potpunPregled(2026, 510_000));

    expect(await ucitajPoredjenjeIzUploada(korisnik.id, upload.id)).toBeNull();
  });

  it("vraća null kad firma nema NIJEDNO sačuvano rešenje (PorOk tok, ne PorNov)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("PorNov Upload Firma 3");
    const upload = await napraviUpload(biznis.id, potpunPregled(2026, 510_000));

    expect(await ucitajPoredjenjeIzUploada(korisnik.id, upload.id)).toBeNull();
  });

  it("vraća null za tuđ upload (druga firma) - ne otkriva tuđe podatke", async () => {
    const a = await napraviKorisnikaSaFirmom("PorNov Upload Firma A");
    const b = await napraviKorisnikaSaFirmom("PorNov Upload Firma B");
    await sacuvajRucniUnosPoreza(a.korisnik.id, 2026, STARI_IZNOSI);
    await sacuvajRucniUnosPoreza(b.korisnik.id, 2026, STARI_IZNOSI);
    const uploadOdB = await napraviUpload(b.biznis.id, potpunPregled(2027, 510_000));

    expect(await ucitajPoredjenjeIzUploada(a.korisnik.id, uploadOdB.id)).toBeNull();
  });
});
