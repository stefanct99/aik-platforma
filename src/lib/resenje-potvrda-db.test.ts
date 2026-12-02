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
  nadjiPotvrdjenDokument,
  nadjiSpojenoZaUpload,
  odrediStanjePrikaza,
  potvrdiProcitanoResenje,
  povezujUploadeSaOdlukom,
  pregledOdSpojenog,
  spojiNepotvrdjeneUploade,
  ucitajStanjeDodajResenje,
  zatvoriPogresnuFirmu,
  type StavkaSpojena,
} from "./resenje-potvrda-db";
import type { ProcitanoResenje, StavkaCitanja } from "./resenje-citanje";
import type { VrstaStavke } from "./porez-resenje";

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
  // Korak 10e-7b: sve 4 stavke popunjene (stariji kombinovani oblik) - po pravilu klasifikacije, to je
  // "oba". Ovaj test ne provera vrstaDokumenta, polje se dodaje samo da tip odgovara.
  vrstaDokumenta: "oba",
  stavke: {
    porez: POTPUNA_STAVKA(495_000, "84071112284347", "97 11-2026-0481"),
    pio: POTPUNA_STAVKA(1_231_128, "84072121184326", "97 12-2026-0481"),
    zdravstveno: POTPUNA_STAVKA(528_359, "84072131184319", "97 13-2026-0481"),
    nezaposlenost: POTPUNA_STAVKA(38_473, "84072141184312", "97 14-2026-0481"),
  },
};

// Korak 10e-7c: dva dokumenta koja se otpremaju ZASEBNO (porez i doprinosi), za testove spajanja.
const POREZ_SAMO: ProcitanoResenje = {
  godina: 2026,
  pib: "123456789",
  vrstaDokumenta: "porez",
  stavke: {
    porez: POTPUNA_STAVKA(495_000, "84071112284347", "97 11-2026-0481"),
    pio: PRAZNA_STAVKA,
    zdravstveno: PRAZNA_STAVKA,
    nezaposlenost: PRAZNA_STAVKA,
  },
};

const DOPRINOSI_SAMO: ProcitanoResenje = {
  godina: 2026,
  pib: "123456789",
  vrstaDokumenta: "doprinosi",
  stavke: {
    porez: PRAZNA_STAVKA,
    pio: POTPUNA_STAVKA(1_231_128, "84072121184326", "97 12-2026-0481"),
    zdravstveno: POTPUNA_STAVKA(528_359, "84072131184319", "97 13-2026-0481"),
    nezaposlenost: POTPUNA_STAVKA(38_473, "84072141184312", "97 14-2026-0481"),
  },
};

async function napraviUpload(
  businessId: string,
  parsedResult: ProcitanoResenje | null,
  opcije: { status?: string; fileName?: string; createdAt?: Date } = {},
) {
  const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nprobno\n"), ".pdf");
  return prisma.taxDocumentUpload.create({
    data: {
      businessId,
      storageKey,
      fileName: opcije.fileName ?? "Resenje_2026.pdf",
      mimeType: "application/pdf",
      sizeBytes: 20,
      status: opcije.status ?? "procitano",
      parsedResult: parsedResult ?? undefined,
      createdAt: opcije.createdAt,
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

const PIB_FIRME_TEST = "999999999"; // bilo koja NE-null vrednost - jePregledPotpun ne poredi PIB-ove (to
// je već odlučeno pre ovoga, resenje-citanje-db.ts), samo proverava da su OBA prisutna (Korak 10e-4).

// Korak 10e-7d: logika prikaza ekrana provere (čisto, bez baze) - koja stavka fali, da li se nudi
// dugme "Otpremi rešenje o ..." ili generičko "Ispravi iznose" ponašanje od ranije.
const STAVKA_IMA_IZVOR = (izUploadaId: string): StavkaSpojena => ({
  mesecniIznosPara: 1,
  racunPrimaoca: "84071112284347",
  pozivNaBroj: "97 11-2026-0481",
  trebaRucnuProveru: false,
  izUploadaId,
});
const STAVKA_NEMA_IZVOR: StavkaSpojena = {
  mesecniIznosPara: null,
  racunPrimaoca: null,
  pozivNaBroj: null,
  trebaRucnuProveru: false,
  izUploadaId: null,
};
const STAVKA_IZVOR_ALI_NEPOTPUNA: StavkaSpojena = {
  mesecniIznosPara: 1,
  racunPrimaoca: null, // nedostaje - upload postoji (izUploadaId), ali čitanje nije uspelo za ovo polje
  pozivNaBroj: null,
  trebaRucnuProveru: true,
  izUploadaId: "upload-x",
};

function stavkeZaTest(delovi: Partial<Record<VrstaStavke, StavkaSpojena>>): Record<VrstaStavke, StavkaSpojena> {
  return {
    porez: STAVKA_IMA_IZVOR("upload-porez"),
    pio: STAVKA_IMA_IZVOR("upload-doprinosi"),
    zdravstveno: STAVKA_IMA_IZVOR("upload-doprinosi"),
    nezaposlenost: STAVKA_IMA_IZVOR("upload-doprinosi"),
    ...delovi,
  };
}

describe("odrediStanjePrikaza", () => {
  it("svePotpuno=true - 'potpuno', bez obzira na sadržaj stavki", () => {
    expect(odrediStanjePrikaza(stavkeZaTest({}), true)).toBe("potpuno");
  });

  it("porez u potpunosti nedostaje (nijedan upload), doprinosi potpuno valjani - 'fali_porez'", () => {
    const stavke = stavkeZaTest({ porez: STAVKA_NEMA_IZVOR });
    expect(odrediStanjePrikaza(stavke, false)).toBe("fali_porez");
  });

  it("doprinosi u potpunosti nedostaju, porez potpuno valjan - 'fali_doprinosi'", () => {
    const stavke = stavkeZaTest({
      pio: STAVKA_NEMA_IZVOR,
      zdravstveno: STAVKA_NEMA_IZVOR,
      nezaposlenost: STAVKA_NEMA_IZVOR,
    });
    expect(odrediStanjePrikaza(stavke, false)).toBe("fali_doprinosi");
  });

  it("porez OTPREMLJEN ali nepotpun (ima izvor, nedostaje polje), doprinosi nedostaju - 'nepotpuno_drugo' (NE 'fali_doprinosi')", () => {
    const stavke = stavkeZaTest({
      porez: STAVKA_IZVOR_ALI_NEPOTPUNA,
      pio: STAVKA_NEMA_IZVOR,
      zdravstveno: STAVKA_NEMA_IZVOR,
      nezaposlenost: STAVKA_NEMA_IZVOR,
    });
    expect(odrediStanjePrikaza(stavke, false)).toBe("nepotpuno_drugo");
  });

  it("doprinosi otpremljeni ali JEDNA stavka nepotpuna, porez valjan - 'nepotpuno_drugo' (NE 'fali_porez')", () => {
    const stavke = stavkeZaTest({ zdravstveno: STAVKA_IZVOR_ALI_NEPOTPUNA });
    expect(odrediStanjePrikaza(stavke, false)).toBe("nepotpuno_drugo");
  });

  it("obe grupe u potpunosti nedostaju - 'nepotpuno_drugo'", () => {
    const stavke = stavkeZaTest({
      porez: STAVKA_NEMA_IZVOR,
      pio: STAVKA_NEMA_IZVOR,
      zdravstveno: STAVKA_NEMA_IZVOR,
      nezaposlenost: STAVKA_NEMA_IZVOR,
    });
    expect(odrediStanjePrikaza(stavke, false)).toBe("nepotpuno_drugo");
  });
});

describe("jePregledPotpun", () => {
  it("potpun pregled (sve 4 stavke + godina + oba PIB-a) je potpun", () => {
    expect(jePregledPotpun(POTPUN_PREGLED, PIB_FIRME_TEST)).toBe(true);
  });
  it("godina null nije potpun (zadatak 10e-3 tačka 6)", () => {
    expect(jePregledPotpun({ ...POTPUN_PREGLED, godina: null }, PIB_FIRME_TEST)).toBe(false);
  });
  it("jedna prazna stavka nije potpun", () => {
    expect(
      jePregledPotpun(
        { ...POTPUN_PREGLED, stavke: { ...POTPUN_PREGLED.stavke, pio: PRAZNA_STAVKA } },
        PIB_FIRME_TEST,
      ),
    ).toBe(false);
  });
  it("PIB na rešenju nije pročitan - nepotpun, NIJE greška (zadatak 10e-4 tačka 2)", () => {
    expect(jePregledPotpun({ ...POTPUN_PREGLED, pib: null }, PIB_FIRME_TEST)).toBe(false);
  });
  it("PIB firme nije postavljen - nepotpun (zadatak 10e-4 tačka 2)", () => {
    expect(jePregledPotpun(POTPUN_PREGLED, null)).toBe(false);
  });
});

describe("potvrdiProcitanoResenje", () => {
  it("čuva TAČNO pročitane vrednosti (source='procitano', PIB FIRME, fileName iz uploada) i ČUVA fajl (Korak 10e-8, ranije se brisao)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Potvrda Test Firma 1");
    // Korak 10e-7c: čuva se PIB FIRME (potvrđen preko spojenog stanja), ne sirova vrednost iz
    // parsedResult - zato je pib ovde isti kao biznis.pib (realan slučaj, pogrešan PIB nikad ne stigne
    // do statusa "procitano" - resenje-citanje-db.ts).
    const upload = await napraviUpload(biznis.id, { ...POTPUN_PREGLED, pib: biznis.pib });

    const rezultat = await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    expect(rezultat.decisionId).toBe(resenje.id);
    expect(resenje.pib).toBe(biznis.pib);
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
    expect(azuriran.decisionId).toBe(resenje.id);
    // POTPUN_PREGLED pokriva sve 4 stavke u JEDNOM dokumentu ("oba", vidi definiciju iznad).
    expect(azuriran.vrstaDokumenta).toBe("oba");
    expect(azuriran.potvrdjenoDatum).not.toBeNull();
    await expect(fileStorage.read(upload.storageKey)).resolves.toBeInstanceOf(Buffer);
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

  // "PIB firme nije postavljen" (server-side gate) je testirano integraciono u
  // resenje-citanje-db.test.ts (gde je i otkriveno/upisano) i čisto u jePregledPotpun testovima iznad -
  // namerno NE dupliramo ovde isti scenario sa fiksnim pib:"" (Business.pib je @unique - dva fajla koja
  // oba prave red sa istim pib:"" mogu da se sudare kad vitest pokreće fajlove paralelno).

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
    // Korak 10e-11: NIJE prvo rešenje - "staro" je VEĆ postojalo (ručno uneto) pre ove potvrde.
    expect(rezultat).toEqual({ ok: true, decisionId: staro.id, jePrvoResenje: false });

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

describe("ucitajStanjeDodajResenje", () => {
  it("vraća poslednji nepotvrđen pročitan upload (osvežavanje stranice, Rez4c)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 1");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip).toBe("provera");
    if (stanje?.tip !== "provera") return;
    expect(stanje.pregled.uploadId).toBe(upload.id);
    expect(stanje.pregled.fileName).toBe("Resenje_2026.pdf");
    expect(stanje.pregled.svePotpuno).toBe(true);
    expect(stanje.pregled.vecPostojiZaGodinu).toBe(false);
  });

  it("vecPostojiZaGodinu je true kad firma već ima rešenje za pročitanu godinu", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 2");
    await prisma.taxDecision.create({ data: { businessId: biznis.id, year: 2026, source: "rucno" } });
    await napraviUpload(biznis.id, POTPUN_PREGLED);

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip === "provera" && stanje.pregled.vecPostojiZaGodinu).toBe(true);
  });

  it("svePotpuno je false kad je nešto obeleženo/prazno", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 3");
    await napraviUpload(biznis.id, { ...POTPUN_PREGLED, godina: null });

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip === "provera" && stanje.pregled.svePotpuno).toBe(false);
  });

  it("vraća null kad nema nepotvrđenog pročitanog uploada", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Pregled Test Firma 4");
    expect(await ucitajStanjeDodajResenje(korisnik.id)).toBeNull();
  });

  it("vraća null posle potvrde (upload nije više 'procitano')", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 5");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    await potvrdiProcitanoResenje(korisnik.id, upload.id);
    expect(await ucitajStanjeDodajResenje(korisnik.id)).toBeNull();
  });

  it("vraća 'pogresna_firma' (Rez5) sa oba PIB-a kad je upload tog statusa", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 6");
    const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    const upload = await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey,
        fileName: "resenje.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "pogresna_firma",
        pibNaResenju: "111111111",
        pibFirme: "222222222",
      },
    });
    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje).toEqual({
      tip: "pogresna_firma",
      uploadId: upload.id,
      pibNaResenju: "111111111",
      pibFirme: "222222222",
    });
    await fileStorage.delete(storageKey);
  });

  it("vraća null kad je upload 'zatvoreno' (posle 'Učitaj drugo rešenje')", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Pregled Test Firma 7");
    const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey,
        fileName: "resenje.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "zatvoreno",
        pibNaResenju: "111111111",
        pibFirme: "222222222",
      },
    });
    expect(await ucitajStanjeDodajResenje(korisnik.id)).toBeNull();
    await fileStorage.delete(storageKey);
  });
});

describe("spojiNepotvrdjeneUploade / nadjiSpojenoZaUpload (Korak 10e-7c)", () => {
  it("porez pa doprinosi - spaja u potpuno rešenje, predstavnik je NAJNOVIJI fajl (tačka H)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 1");
    const sada = Date.now();
    await napraviUpload(biznis.id, POREZ_SAMO, { fileName: "porez.pdf", createdAt: new Date(sada - 2000) });
    const doprinosi = await napraviUpload(biznis.id, DOPRINOSI_SAMO, {
      fileName: "doprinosi.pdf",
      createdAt: new Date(sada),
    });

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip).toBe("provera");
    if (stanje?.tip !== "provera") return;
    expect(stanje.pregled.svePotpuno).toBe(true);
    expect(stanje.pregled.uploadId).toBe(doprinosi.id);
    expect(stanje.pregled.fileName).toBe("doprinosi.pdf");
    expect(stanje.pregled.parsedResult.stavke.porez.mesecniIznosPara).toBe(495_000);
    expect(stanje.pregled.parsedResult.stavke.pio.mesecniIznosPara).toBe(1_231_128);
    expect(stanje.pregled.parsedResult.stavke.zdravstveno.mesecniIznosPara).toBe(528_359);
    expect(stanje.pregled.parsedResult.stavke.nezaposlenost.mesecniIznosPara).toBe(38_473);
  });

  it("doprinosi pa porez (obrnut redosled otpremanja) - isti spojen rezultat", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 2");
    const sada = Date.now();
    await napraviUpload(biznis.id, DOPRINOSI_SAMO, { fileName: "doprinosi.pdf", createdAt: new Date(sada - 2000) });
    const porez = await napraviUpload(biznis.id, POREZ_SAMO, { fileName: "porez.pdf", createdAt: new Date(sada) });

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip).toBe("provera");
    if (stanje?.tip !== "provera") return;
    expect(stanje.pregled.svePotpuno).toBe(true);
    expect(stanje.pregled.uploadId).toBe(porez.id);
  });

  it("dva spojena uploada sa POTVRĐENIM PIB-om - svePotpuno i stanjePrikaza su KONZISTENTNI (Korak 10e-7d popravka: dugme 'Sve je tačno, sačuvaj' i značka 'Sve provere prošle' čitaju TAČNO isto polje, ne mogu se razdvojiti iz ovog koda)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma Konzistentnost");
    const sada = Date.now();
    await napraviUpload(biznis.id, { ...POREZ_SAMO, pib: biznis.pib }, {
      fileName: "porez.pdf",
      createdAt: new Date(sada - 2000),
    });
    const doprinosi = await napraviUpload(biznis.id, { ...DOPRINOSI_SAMO, pib: biznis.pib }, {
      fileName: "doprinosi.pdf",
      createdAt: new Date(sada),
    });

    const rezultat = await nadjiSpojenoZaUpload(korisnik.id, doprinosi.id);
    expect(rezultat).not.toBeNull();
    if (!rezultat) return;
    expect(rezultat.spojeno.pibPotvrdjen).toBe(true);

    const pregled = pregledOdSpojenog(rezultat);
    // DodajResenjeForm.tsx: dugme "Sve je tačno, sačuvaj" i značka "Sve provere prošle" su u ISTOM
    // if/else, oba čitaju TAČNO pregled.svePotpuno - iz OVOG polja nije moguće da jedno bude prikazano a
    // drugo ne. odrediStanjePrikaza (koji odlučuje o "Fali jedno rešenje") mora se slagati sa tim -
    // "potpuno" znači nijedna grupa ne fali, pa se žuta značka iz tog uslova sigurno NE prikazuje.
    expect(pregled.svePotpuno).toBe(true);
    expect(pregled.stanjePrikaza).toBe("potpuno");
  });

  it("isto rešenje (porez) dvaput - pobeđuje NOVIJI; čuvanje zatvara pobednika I sve suvišne, briše sve fajlove (odluke C, F)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 3");
    const sada = Date.now();
    const stariPorez = await napraviUpload(
      biznis.id,
      {
        ...POREZ_SAMO,
        pib: biznis.pib,
        stavke: { ...POREZ_SAMO.stavke, porez: POTPUNA_STAVKA(111_100, "84071112284347", "97 11-2026-0481") },
      },
      { fileName: "porez-stari.pdf", createdAt: new Date(sada - 3000) },
    );
    const noviPorez = await napraviUpload(biznis.id, { ...POREZ_SAMO, pib: biznis.pib }, {
      fileName: "porez-novi.pdf",
      createdAt: new Date(sada - 2000),
    });
    const doprinosi = await napraviUpload(biznis.id, { ...DOPRINOSI_SAMO, pib: biznis.pib }, {
      fileName: "doprinosi.pdf",
      createdAt: new Date(sada),
    });

    const spojeno = await spojiNepotvrdjeneUploade(biznis);
    expect(spojeno?.stavke.porez.mesecniIznosPara).toBe(495_000); // noviPorez (ne stariPorez, 111_100)
    expect(spojeno?.stavke.porez.izUploadaId).toBe(noviPorez.id);
    expect(spojeno?.spremnoZaCuvanje).toBe(true);

    // PRE čuvanja - stariPorez je i dalje "procitano" (zatvaranje suvišnih se odlaže do čuvanja, da se
    // ne naruši dnevni limit čitanja koji broji status "procitano" - zadatak: "ne diraj dnevno
    // ograničenje").
    expect((await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: stariPorez.id } })).status).toBe(
      "procitano",
    );

    // Klijent šalje SAMO id najnovijeg (doprinosi) - server sam spoji ostatak.
    const rezultat = await potvrdiProcitanoResenje(korisnik.id, doprinosi.id);
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const resenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: 2026 } },
      include: { obligations: true },
    });
    expect(resenje.obligations.find((o) => o.kind === "porez")?.monthlyAmount).toBe(495_000);

    // Korak 10e-8: pobednici ("potvrdjeno") ČUVAJU fajl, vezani za ovu odluku - SAMO suvišan stariPorez
    // (duplikat, izgubio nadmetanje - odluka C) i dalje gubi fajl (status "zatvoreno"), isto kao pre ovog
    // koraka (zatvoriSuvisneUploade, nepromenjeno).
    const azuriranStariPorez = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: stariPorez.id } });
    expect(azuriranStariPorez.status).toBe("zatvoreno");
    await expect(fileStorage.read(stariPorez.storageKey)).rejects.toThrow();

    const azuriranNoviPorez = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: noviPorez.id } });
    expect(azuriranNoviPorez.status).toBe("potvrdjeno");
    expect(azuriranNoviPorez.decisionId).toBe(resenje.id);
    expect(azuriranNoviPorez.vrstaDokumenta).toBe("porez");
    await expect(fileStorage.read(noviPorez.storageKey)).resolves.toBeInstanceOf(Buffer);

    const azuriraniDoprinosi = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: doprinosi.id } });
    expect(azuriraniDoprinosi.status).toBe("potvrdjeno");
    expect(azuriraniDoprinosi.decisionId).toBe(resenje.id);
    expect(azuriraniDoprinosi.vrstaDokumenta).toBe("doprinosi");
    await expect(fileStorage.read(doprinosi.storageKey)).resolves.toBeInstanceOf(Buffer);
  });

  it("upload DRUGE godine se ne spaja u rezultat (odluka B) - ostaje 'procitano' dok se ne sačuva", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 4");
    const sada = Date.now();
    const drugaGodina = await napraviUpload(biznis.id, { ...POREZ_SAMO, pib: biznis.pib, godina: 2025 }, {
      fileName: "porez-2025.pdf",
      createdAt: new Date(sada - 2000),
    });
    const porez2026 = await napraviUpload(biznis.id, { ...POREZ_SAMO, pib: biznis.pib }, {
      fileName: "porez-2026.pdf",
      createdAt: new Date(sada),
    });

    const spojeno = await spojiNepotvrdjeneUploade(biznis);
    expect(spojeno?.godina).toBe(2026);
    expect(spojeno?.uploadi.map((u) => u.id)).toEqual([porez2026.id]);

    expect((await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: drugaGodina.id } })).status).toBe(
      "procitano",
    );
  });

  it("godina nepročitana na NOVIJEM uploadu - koristi se godina starijeg (odluka B)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 5");
    const sada = Date.now();
    await napraviUpload(biznis.id, { ...POREZ_SAMO, pib: biznis.pib, godina: 2026 }, {
      fileName: "porez.pdf",
      createdAt: new Date(sada - 2000),
    });
    await napraviUpload(biznis.id, { ...DOPRINOSI_SAMO, pib: biznis.pib, godina: null }, {
      fileName: "doprinosi.pdf",
      createdAt: new Date(sada),
    });

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip).toBe("provera");
    if (stanje?.tip !== "provera") return;
    expect(stanje.pregled.parsedResult.godina).toBe(2026);
    expect(stanje.pregled.svePotpuno).toBe(true); // godina JE pročitana (na starijem) - ne blokira čuvanje
  });

  it("PIB nepročitan na JEDNOM uključenom uploadu - spojeni PIB NIJE potvrđen (odluka D)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 6");
    const sada = Date.now();
    await napraviUpload(biznis.id, { ...POREZ_SAMO, pib: biznis.pib }, {
      fileName: "porez.pdf",
      createdAt: new Date(sada - 2000),
    });
    await napraviUpload(biznis.id, { ...DOPRINOSI_SAMO, pib: null }, {
      fileName: "doprinosi.pdf",
      createdAt: new Date(sada),
    });

    const spojeno = await spojiNepotvrdjeneUploade(biznis);
    expect(spojeno?.svePotpuno).toBe(true); // sve 4 stavke su popunjene
    expect(spojeno?.pibPotvrdjen).toBe(false); // doprinosi upload nema pročitan PIB
    expect(spojeno?.spremnoZaCuvanje).toBe(false); // zato se ne nudi čuvanje
  });

  it("jedan dokument sa obe grupe ('oba') - ponašanje identično jednom dokumentu od ranije (tačka H)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 7");
    await napraviUpload(biznis.id, { ...POTPUN_PREGLED, pib: biznis.pib });

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip).toBe("provera");
    if (stanje?.tip !== "provera") return;
    expect(stanje.pregled.svePotpuno).toBe(true);
  });

  it("vlasništvo - spajanje firme A NIKAD ne uključuje uploade firme B", async () => {
    const a = await napraviKorisnikaSaFirmom("Spajanje Firma A");
    const b = await napraviKorisnikaSaFirmom("Spajanje Firma B");
    await napraviUpload(a.biznis.id, POREZ_SAMO, { fileName: "a-porez.pdf" });
    const uploadB = await napraviUpload(b.biznis.id, DOPRINOSI_SAMO, { fileName: "b-doprinosi.pdf" });

    const spojenoA = await spojiNepotvrdjeneUploade(a.biznis);
    expect(spojenoA?.uploadi).toHaveLength(1);
    expect(spojenoA?.faleGrupe).toContain("doprinosi");

    expect(await nadjiSpojenoZaUpload(a.korisnik.id, uploadB.id)).toBeNull();
  });

  it("Rez5 (pogrešna firma) ima prioritet nad starijim valjanim uploadom; posle 'Učitaj drugo rešenje' stariji se vraća (odluka G)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Spajanje Firma 8");
    const sada = Date.now();
    await napraviUpload(biznis.id, { ...POTPUN_PREGLED, pib: biznis.pib }, {
      fileName: "valjan.pdf",
      createdAt: new Date(sada - 2000),
    });

    const storageKeyPogresan = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    const pogresan = await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey: storageKeyPogresan,
        fileName: "pogresan.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "pogresna_firma",
        pibNaResenju: "111111111",
        pibFirme: biznis.pib,
        createdAt: new Date(sada),
      },
    });

    const staneRez5 = await ucitajStanjeDodajResenje(korisnik.id);
    expect(staneRez5).toEqual({
      tip: "pogresna_firma",
      uploadId: pogresan.id,
      pibNaResenju: "111111111",
      pibFirme: biznis.pib,
    });

    await zatvoriPogresnuFirmu(korisnik.id, pogresan.id);

    const staneNakon = await ucitajStanjeDodajResenje(korisnik.id);
    expect(staneNakon?.tip).toBe("provera");
    if (staneNakon?.tip !== "provera") return;
    expect(staneNakon.pregled.svePotpuno).toBe(true);
  });
});

describe("zatvoriPogresnuFirmu", () => {
  it("menja status u 'zatvoreno' SAMO za sopstveni upload", async () => {
    const a = await napraviKorisnikaSaFirmom("Zatvori Firma A");
    const b = await napraviKorisnikaSaFirmom("Zatvori Firma B");
    const storageKeyA = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    const storageKeyB = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    const uploadA = await prisma.taxDocumentUpload.create({
      data: {
        businessId: a.biznis.id,
        storageKey: storageKeyA,
        fileName: "a.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "pogresna_firma",
        pibNaResenju: "111111111",
        pibFirme: "222222222",
      },
    });
    const uploadB = await prisma.taxDocumentUpload.create({
      data: {
        businessId: b.biznis.id,
        storageKey: storageKeyB,
        fileName: "b.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "pogresna_firma",
        pibNaResenju: "333333333",
        pibFirme: "444444444",
      },
    });

    // Korisnik A pokušava da zatvori upload korisnika B preko tuđeg id-a - nema efekta.
    await zatvoriPogresnuFirmu(a.korisnik.id, uploadB.id);
    const bNetaknut = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: uploadB.id } });
    expect(bNetaknut.status).toBe("pogresna_firma");

    await zatvoriPogresnuFirmu(a.korisnik.id, uploadA.id);
    const aZatvoren = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: uploadA.id } });
    expect(aZatvoren.status).toBe("zatvoreno");

    await fileStorage.delete(storageKeyA);
    await fileStorage.delete(storageKeyB);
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

describe("povezujUploadeSaOdlukom (Korak 10e-8)", () => {
  async function napraviOdluku(businessId: string, godina = 2026) {
    return prisma.taxDecision.create({ data: { businessId, year: godina, source: "procitano" } });
  }

  it("povezuje JEDAN upload sa odlukom, postavlja vrstu/datum potvrde i ČUVA fajl (ranije se brisao)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Poveži Test Firma 1");
    const odluka = await napraviOdluku(biznis.id);
    const upload = await napraviUpload(biznis.id, POREZ_SAMO);

    await povezujUploadeSaOdlukom([upload.id], odluka.id);

    const azuriran = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: upload.id } });
    expect(azuriran.status).toBe("potvrdjeno");
    expect(azuriran.parsedResult).toBeNull();
    expect(azuriran.decisionId).toBe(odluka.id);
    expect(azuriran.vrstaDokumenta).toBe("porez");
    expect(azuriran.potvrdjenoDatum).not.toBeNull();
    expect(azuriran.storageKey).toBe(upload.storageKey); // fajl NIJE premešten/zamenjen
    await expect(fileStorage.read(upload.storageKey)).resolves.toBeInstanceOf(Buffer);
  });

  it("povezuje VIŠE uploada odjednom, svaki sa SVOJOM vrstom (Korak 10e-7c)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Poveži Test Firma 2");
    const odluka = await napraviOdluku(biznis.id);
    const porez = await napraviUpload(biznis.id, POREZ_SAMO, { fileName: "porez.pdf" });
    const doprinosi = await napraviUpload(biznis.id, DOPRINOSI_SAMO, { fileName: "doprinosi.pdf" });

    await povezujUploadeSaOdlukom([porez.id, doprinosi.id], odluka.id);

    const azuriranPorez = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: porez.id } });
    expect(azuriranPorez.status).toBe("potvrdjeno");
    expect(azuriranPorez.vrstaDokumenta).toBe("porez");
    const azuriraniDoprinosi = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: doprinosi.id } });
    expect(azuriraniDoprinosi.status).toBe("potvrdjeno");
    expect(azuriraniDoprinosi.vrstaDokumenta).toBe("doprinosi");
    await expect(fileStorage.read(porez.storageKey)).resolves.toBeInstanceOf(Buffer);
    await expect(fileStorage.read(doprinosi.storageKey)).resolves.toBeInstanceOf(Buffer);
  });

  it("pravilo: samo najnoviji potvrđen dokument po (odluka, vrsta) - stari fajl i red ISTE vrste se brišu", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Poveži Test Firma 3");
    const odluka = await napraviOdluku(biznis.id);

    // Stari VEĆ potvrđen dokument (simulira raniju potvrdu) - ista odluka, vrsta "porez".
    const stariStorageKey = await fileStorage.save(Buffer.from("%PDF-1.4\nstari\n"), ".pdf");
    const stari = await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey: stariStorageKey,
        fileName: "porez-stari.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "potvrdjeno",
        decisionId: odluka.id,
        vrstaDokumenta: "porez",
        potvrdjenoDatum: new Date(Date.now() - 86_400_000),
      },
    });

    const novi = await napraviUpload(biznis.id, POREZ_SAMO, { fileName: "porez-novi.pdf" });
    await povezujUploadeSaOdlukom([novi.id], odluka.id);

    expect(await prisma.taxDocumentUpload.findUnique({ where: { id: stari.id } })).toBeNull();
    await expect(fileStorage.read(stariStorageKey)).rejects.toThrow();

    const azuriranNovi = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: novi.id } });
    expect(azuriranNovi.status).toBe("potvrdjeno");
    await expect(fileStorage.read(novi.storageKey)).resolves.toBeInstanceOf(Buffer);
  });

  it("pravilo ne dira potvrđen dokument DRUGE vrste iste odluke (porez i doprinosi su nezavisni)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Poveži Test Firma 4");
    const odluka = await napraviOdluku(biznis.id);

    const doprinosiStorageKey = await fileStorage.save(Buffer.from("%PDF-1.4\ndoprinosi\n"), ".pdf");
    const doprinosiPotvrdjeni = await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey: doprinosiStorageKey,
        fileName: "doprinosi.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "potvrdjeno",
        decisionId: odluka.id,
        vrstaDokumenta: "doprinosi",
        potvrdjenoDatum: new Date(),
      },
    });

    const noviPorez = await napraviUpload(biznis.id, POREZ_SAMO, { fileName: "porez-novi.pdf" });
    await povezujUploadeSaOdlukom([noviPorez.id], odluka.id);

    const netaknut = await prisma.taxDocumentUpload.findUniqueOrThrow({ where: { id: doprinosiPotvrdjeni.id } });
    expect(netaknut.status).toBe("potvrdjeno");
    await expect(fileStorage.read(doprinosiStorageKey)).resolves.toBeInstanceOf(Buffer);
  });
});

describe("nadjiPotvrdjenDokument (Korak 10e-8, /api/porez/dokumenti/[id])", () => {
  it("vraća storageKey/fileName/mimeType za SOPSTVEN potvrđen dokument", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Dokument Test Firma 1");
    const odluka = await prisma.taxDecision.create({
      data: { businessId: biznis.id, year: 2026, source: "procitano" },
    });
    const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    const upload = await prisma.taxDocumentUpload.create({
      data: {
        businessId: biznis.id,
        storageKey,
        fileName: "resenje.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "potvrdjeno",
        decisionId: odluka.id,
        vrstaDokumenta: "porez",
        potvrdjenoDatum: new Date(),
      },
    });

    const nadjeno = await nadjiPotvrdjenDokument(korisnik.id, upload.id);
    expect(nadjeno).toEqual({ storageKey, fileName: "resenje.pdf", mimeType: "application/pdf" });
    await fileStorage.delete(storageKey);
  });

  it("vraća null za TUĐ dokument (druga firma) - ruta to pretvara u 404", async () => {
    const a = await napraviKorisnikaSaFirmom("Dokument Firma A");
    const b = await napraviKorisnikaSaFirmom("Dokument Firma B");
    const odlukaB = await prisma.taxDecision.create({
      data: { businessId: b.biznis.id, year: 2026, source: "procitano" },
    });
    const storageKey = await fileStorage.save(Buffer.from("%PDF-1.4\n"), ".pdf");
    const uploadB = await prisma.taxDocumentUpload.create({
      data: {
        businessId: b.biznis.id,
        storageKey,
        fileName: "tudje.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
        status: "potvrdjeno",
        decisionId: odlukaB.id,
        vrstaDokumenta: "porez",
        potvrdjenoDatum: new Date(),
      },
    });

    expect(await nadjiPotvrdjenDokument(a.korisnik.id, uploadB.id)).toBeNull();
    await fileStorage.delete(storageKey);
  });

  it("vraća null za NEPOTVRĐEN upload (status 'procitano') - ne nudi se preko ove rute dok se ne sačuva", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Dokument Test Firma 2");
    const upload = await napraviUpload(biznis.id, POTPUN_PREGLED);
    expect(await nadjiPotvrdjenDokument(korisnik.id, upload.id)).toBeNull();
  });

  it("vraća null za nepostojeći id", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Dokument Test Firma 3");
    expect(await nadjiPotvrdjenDokument(korisnik.id, "ne-postoji")).toBeNull();
  });
});
