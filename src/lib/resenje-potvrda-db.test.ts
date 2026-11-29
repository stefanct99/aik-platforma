// Provera i čuvanje pročitanog rešenja (Korak 10e-3) - integracioni test (aik_test), isti obrazac kao
// tax-document-upload-db.test.ts / porez-resenje-db.test.ts.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { fileStorage } from "./file-storage";
import { oznaciStavkuPlacenom } from "./porez-placanje-db";
import {
  jePregledPotpun,
  nadjiNepotvrdjenUpload,
  oznaciUploadPotvrdjenim,
  potvrdiProcitanoResenje,
  ucitajPregledZaPotvrdu,
} from "./resenje-potvrda-db";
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

const PRAZNA_STAVKA: StavkaCitanja = {
  mesecniIznosPara: null,
  racunPrimaoca: null,
  pozivNaBroj: null,
  trebaRucnuProveru: false,
};

const POTPUNA_STAVKA = (para: number, racun: string, poziv: string): StavkaCitanja => ({
  mesecniIznosPara: para,
  racunPrimaoca: racun,
  pozivNaBroj: poziv,
  trebaRucnuProveru: false,
});

const STAVKE_RESENJA_ZA_TEST = ["porez", "pio", "zdravstveno", "nezaposlenost"] as const;

const POTPUN_PREGLED: ProcitanoResenje = {
  godina: 2026,
  pib: "123456789",
  stavke: {
    porez: POTPUNA_STAVKA(495_000, "84071112284347", "97 11-2026-0481"),
    pio: POTPUNA_STAVKA(1_231_128, "84072121184326", "97 12-2026-0481"),
    zdravstveno: POTPUNA_STAVKA(528_359, "84072131184319", "97 13-2026-0481"),
    nezaposlenost: POTPUNA_STAVKA(38_473, "84072141184312", "97 14-2026-0481"),
  },
};

async function napraviUpload(businessId: string, parsedResult: ProcitanoResenje | null, status = "procitano") {
  const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nprobno\n"), ".pdf");
  return prisma.taxDocumentUpload.create({
    data: {
      businessId,
      storageKey,
      fileName: "Resenje_2026.pdf",
      mimeType: "application/pdf",
      sizeBytes: 20,
      status,
      parsedResult: parsedResult ?? undefined,
    },
  });
}

afterAll(async () => {
  await prisma.taxPayment.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxDocumentUpload.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("jePregledPotpun", () => {
  it("potpun pregled (sve 4 stavke + godina) je potpun", () => {
    expect(jePregledPotpun(POTPUN_PREGLED)).toBe(true);
  });
  it("godina null nije potpun (zadatak tačka 6)", () => {
    expect(jePregledPotpun({ ...POTPUN_PREGLED, godina: null })).toBe(false);
  });
  it("jedna prazna stavka nije potpun", () => {
    expect(jePregledPotpun({ ...POTPUN_PREGLED, stavke: { ...POTPUN_PREGLED.stavke, pio: PRAZNA_STAVKA } })).toBe(
      false,
    );
  });
});

describe("potvrdiProcitanoResenje", () => {
  it("čuva TAČNO pročitane vrednosti (source='procitano', pib/fileName iz uploada) i briše fajl", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Potvrda Test Firma 1");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);

    const rezultat = await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(rezultat).toEqual({ ok: true });

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    expect(resenje.pib).toBe("123456789");
    expect(resenje.fileName).toBe("Resenje_2026.pdf");
    expect(resenje.source).toBe("procitano");
    const poVrsti = Object.fromEntries(resenje.obligations.map((o) => [o.kind, o.monthlyAmount]));
    expect(poVrsti).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });
    const porez = resenje.obligations.find((o) => o.kind === "porez");
    expect(porez?.recipientAccount).toBe("84071112284347");
    expect(porez?.referenceNumber).toBe("97 11-2026-0481");

    const azuriran = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: upload.id } });
    expect(azuriran.status).toBe("potvrdjeno");
    expect(azuriran.parsedResult).toBeNull();
    await expect(fileStorage.read(upload.storageKey)).rejects.toThrow();
  });

  it("ne prima vrednosti sa klijenta - menjanje parametra pored uploadId nema efekta (potpisu funkcije nedostaju)", async () => {
    // Odbrambena potvrda na nivou tipova: potvrdiProcitanoResenje(userId, uploadId) NEMA treći parametar
    // za vrednosti - jedini izvor podataka je baza (parsedResult), ne argument poziva.
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Potvrda Test Firma 2");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    await potvrdiProcitanoResenje(korisnik.id, upload.id);
    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    // Vrednosti su TAČNO one iz parsedResult, ne izmišljene/promenjene.
    expect(resenje.obligations.find((o) => o.kind === "porez")?.monthlyAmount).toBe(495_000);
  });

  it("odbija tuđi upload - korisnik A ne može da potvrdi upload korisnika B", async () => {
    const a = await napraviKorisnikaSaFirmom("Potvrda Firma A");
    const b = await napraviKorisnikaSaFirmom("Potvrda Firma B");
    const uploadB = await napraviUpload(b.biznis.id, POTPUN_PREGLED);

    const rezultat = await potvrdiProcitanoResenje(a.korisnik.id, uploadB.id);
    expect(rezultat).toEqual({ ok: false, razlog: "Rešenje nije pronađeno ili je već potvrđeno." });

    // Upload korisnika B je NETAKNUT.
    const netaknut = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: uploadB.id } });
    expect(netaknut.status).toBe("procitano");
    const nemaResenja = await prisma.taxDecision.findUnique({
      where: { businessId_year: { businessId: a.biznis.id, year: 2026 } },
    });
    expect(nemaResenja).toBeNull();
  });

  it("odbija ako je BILO ŠTA obeleženo/prazno, ne čuva ništa", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Potvrda Test Firma 3");
    const nepotpun: ProcitanoResenje = {
      ...POTPUN_PREGLED,
      stavke: { ...POTPUN_PREGLED.stavke, zdravstveno: { ...PRAZNA_STAVKA, trebaRucnuProveru: true } },
    };
    const upload = await napraviUpload(biznis.id, nepotpun);

    const rezultat = await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(rezultat).toEqual({ ok: false, razlog: "Neka polja nisu pročitana - ispravi ih pre čuvanja." });

    const nemaResenja = await prisma.taxDecision.findUnique({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
    });
    expect(nemaResenja).toBeNull();
    const netaknut = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: upload.id } });
    expect(netaknut.status).toBe("procitano"); // NIJE obrisan fajl, NIJE markiran potvrđenim
  });

  it("odbija već potvrđen upload (ne dozvoljava dvostruku potvrdu)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Potvrda Test Firma 4");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    await potvrdiProcitanoResenje(korisnik.id, upload.id);

    const rezultat = await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(rezultat).toEqual({ ok: false, razlog: "Rešenje nije pronađeno ili je već potvrđeno." });
  });

  it("plaćeni meseci PREŽIVE zamenu rešenja (postojeći TaxPayment redovi se ne gube)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Potvrda Test Firma 5");
    // Postojeće (ručno uneto) rešenje za 2026, sa jednim mesecom markiranim plaćenim.
    const staro = await prisma.taxDecision.create({
      data: {
        businessId: biznis.id,
        year: 2026,
        source: "rucno",
        obligations: {
          create: STAVKE_RESENJA_ZA_TEST.map((v) => ({ kind: v, monthlyAmount: 1 })),
        },
      },
      include: { obligations: true },
    });
    const porezObligation = staro.obligations.find((o) => o.kind === "porez")!;
    await oznaciStavkuPlacenom(korisnik.id, porezObligation.id, 2026, 1);

    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    const rezultat = await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(rezultat).toEqual({ ok: true });

    // Isti TaxObligation red (isti decisionId+kind -> upsert, ne novi red) - TaxPayment i dalje postoji.
    const placanje = await prisma.taxPayment.findUnique({
      where: { obligationId_year_month: { obligationId: porezObligation.id, year: 2026, month: 1 } },
    });
    expect(placanje?.status).toBe("placeno");

    // Iznos je AŽURIRAN na pročitanu vrednost (zamena, ne ignorisanje).
    const novoObligation = await prisma.taxObligation.findUniqueOrThrow({ where: { id: porezObligation.id } });
    expect(novoObligation.monthlyAmount).toBe(495_000);
  });
});

describe("ucitajPregledZaPotvrdu", () => {
  it("vraća poslednji nepotvrđen pročitan upload (osvežavanje stranice)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 1");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);

    const pregled = await ucitajPregledZaPotvrdu(korisnik.id);
    expect(pregled?.uploadId).toBe(upload.id);
    expect(pregled?.fileName).toBe("Resenje_2026.pdf");
    expect(pregled?.svePotpuno).toBe(true);
    expect(pregled?.vecPostojiZaGodinu).toBe(false);
  });

  it("vecPostojiZaGodinu je true kad firma već ima rešenje za pročitanu godinu", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 2");
    await prisma.taxDecision.create({ data: { businessId: biznis.id, year: 2026, source: "rucno" } });
    await napraviUpload(biznis.id, POTPUN_PREGLED);

    const pregled = await ucitajPregledZaPotvrdu(korisnik.id);
    expect(pregled?.vecPostojiZaGodinu).toBe(true);
  });

  it("svePotpuno je false kad je nešto obeleženo/prazno", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 3");
    await napraviUpload(biznis.id, { ...POTPUN_PREGLED, godina: null });

    const pregled = await ucitajPregledZaPotvrdu(korisnik.id);
    expect(pregled?.svePotpuno).toBe(false);
  });

  it("vraća null kad nema nepotvrđenog pročitanog uploada", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Pregled Test Firma 4");
    expect(await ucitajPregledZaPotvrdu(korisnik.id)).toBeNull();
  });

  it("vraća null posle potvrde (upload nije više 'procitano')", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 5");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(await ucitajPregledZaPotvrdu(korisnik.id)).toBeNull();
  });
});

describe("nadjiNepotvrdjenUpload", () => {
  it("pronalazi SOPSTVEN nepotvrđen upload", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Nadji Test Firma 1");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    const nadjeno = await nadjiNepotvrdjenUpload(korisnik.id, upload.id);
    expect(nadjeno?.id).toBe(upload.id);
  });

  it("vraća null za TUĐ upload (bez obzira na tačan id)", async () => {
    const a = await napraviKorisnikaSaFirmom("Nadji Firma A");
    const b = await napraviKorisnikaSaFirmom("Nadji Firma B");
    const uploadB = await napraviUpload(b.biznis.id, POTPUN_PREGLED);
    expect(await nadjiNepotvrdjenUpload(a.korisnik.id, uploadB.id)).toBeNull();
  });

  it("vraća null za nepostojeći id", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Nadji Test Firma 2");
    expect(await nadjiNepotvrdjenUpload(korisnik.id, "ne-postoji")).toBeNull();
  });
});

describe("oznaciUploadPotvrdjenim", () => {
  it("briše fajl i postavlja status/parsedResult", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Oznaci Test Firma 1");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);

    await oznaciUploadPotvrdjenim(upload);

    const azuriran = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: upload.id } });
    expect(azuriran.status).toBe("potvrdjeno");
    expect(azuriran.parsedResult).toBeNull();
    await expect(fileStorage.read(upload.storageKey)).rejects.toThrow();
  });
});
