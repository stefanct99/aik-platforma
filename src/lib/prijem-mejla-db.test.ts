// Prijem mejla (Korak 10e-9) - čiste funkcije PA integracioni test za obradiPrijemMejla (aik_test), isti
// obrazac mock-ovanja AI čitanja kao resenje-citanje-db.test.ts (mockProcitajResenje).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { GMAIL_PROSLEDJIVANJE_POSILJALAC } from "./gmail-prosledjivanje";
import { ucitajGmailPotvrdniKod } from "./gmail-prosledjivanje-db";
import { composeInboundAddress } from "./inbound-mail";
import type { PrilogMejla } from "./prijem-mejla-db";

const mockProcitajResenje = vi.fn();
vi.mock("./resenje-citanje", async (importOriginal) => {
  const stvarno = await importOriginal<typeof import("./resenje-citanje")>();
  return { ...stvarno, procitajResenje: mockProcitajResenje };
});

// Korak "Mejlovi banke 2": grana mejlova banke se testira OVDE samo na nivou "da li se poziva i da li se
// njen ishod prenosi" (sama logika klijent/faktura/dedup ima SVOJ integracioni test,
// mejl-banke-obrada-db.test.ts) - zato je ceo mejl-banke-obrada-db.ts mock-ovan, isti princip kao
// resenje-citanje iznad.
const mockObradiMejlBanke = vi.fn();
vi.mock("./mejl-banke-obrada-db", () => ({ obradiMejlBanke: mockObradiMejlBanke }));

const {
  NAJVISE_PRILOGA_PO_MEJLU,
  obradiPrijemMejla,
  oznaciPrilogeZaObradu,
  proveriInboundSecret,
  raspakujTeloPrijemaMejla,
} = await import("./prijem-mejla-db");
const { NAJVISE_CITANJA_DNEVNO, otpremiIProcitajResenje } = await import("./resenje-citanje-db");
const { ucitajStanjeDodajResenje } = await import("./resenje-potvrda-db");

const PDF_B64 = Buffer.from("%PDF-1.4\nprobno\n").toString("base64");
const JPG_B64 = Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0]).toString("base64");
const PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]).toString("base64");
const TEKST_B64 = Buffer.from("ovo je obican tekst, ne resenje").toString("base64");

function prilog(fileName: string, contentBase64: string, mimeType = "application/pdf"): PrilogMejla {
  return { fileName, mimeType, contentBase64 };
}

describe("proveriInboundSecret (Korak 10e-9)", () => {
  it("tačna tajna - true", () => {
    expect(proveriInboundSecret("tajna-123", "tajna-123")).toBe(true);
  });

  it("pogrešna tajna - false", () => {
    expect(proveriInboundSecret("pogresna", "tajna-123")).toBe(false);
  });

  it("nedostajuća tajna (null) - false", () => {
    expect(proveriInboundSecret(null, "tajna-123")).toBe(false);
  });

  it("tajne različite dužine - false (ne baca grešku)", () => {
    expect(proveriInboundSecret("kratko", "tajna-123-mnogo-duza")).toBe(false);
  });
});

describe("raspakujTeloPrijemaMejla (Korak 10e-9)", () => {
  const VALJANO = {
    to: "firma-abcd@prijem.tvojaiknjigovodja.rs",
    from: "vlasnik@primer.rs",
    subject: "Rešenje",
    attachments: [prilog("resenje.pdf", PDF_B64)],
  };

  it("ispravan oblik - vraća telo nepromenjeno", () => {
    expect(raspakujTeloPrijemaMejla(VALJANO)).toEqual(VALJANO);
  });

  it("prazna lista priloga je ispravna", () => {
    expect(raspakujTeloPrijemaMejla({ ...VALJANO, attachments: [] })).toEqual({
      ...VALJANO,
      attachments: [],
    });
  });

  it("nije objekat - null", () => {
    expect(raspakujTeloPrijemaMejla("nije objekat")).toBeNull();
    expect(raspakujTeloPrijemaMejla(null)).toBeNull();
    expect(raspakujTeloPrijemaMejla(42)).toBeNull();
  });

  it("nedostaje obavezno polje - null", () => {
    const bezTo: Record<string, unknown> = { ...VALJANO };
    delete bezTo.to;
    expect(raspakujTeloPrijemaMejla(bezTo)).toBeNull();
  });

  it("attachments nije niz - null", () => {
    expect(raspakujTeloPrijemaMejla({ ...VALJANO, attachments: "nije niz" })).toBeNull();
  });

  it("prilog bez obaveznog polja - null", () => {
    expect(
      raspakujTeloPrijemaMejla({ ...VALJANO, attachments: [{ fileName: "a.pdf", mimeType: "application/pdf" }] }),
    ).toBeNull();
  });
});

describe("oznaciPrilogeZaObradu (Korak 10e-9)", () => {
  it("prepoznaje PDF/JPG/PNG preko STVARNOG sadržaja, ne deklarisanog mimeType", () => {
    const oznaceni = oznaciPrilogeZaObradu([
      prilog("a.pdf", PDF_B64, "application/pdf"),
      prilog("b.jpg", JPG_B64, "image/jpeg"),
      prilog("c.png", PNG_B64, "image/png"),
    ]);
    expect(oznaceni.every((o) => o.stanje === "zaObradu")).toBe(true);
  });

  it("pogrešan mimeType sa PRAVIM PDF sadržajem - i dalje 'zaObradu' (sadržaj odlučuje, ne mimeType)", () => {
    const oznaceni = oznaciPrilogeZaObradu([prilog("a.pdf", PDF_B64, "image/png")]);
    expect(oznaceni[0].stanje).toBe("zaObradu");
  });

  it("prilog čiji sadržaj NIJE PDF/JPG/PNG (npr. potpis/.docx) - 'preskoceno'", () => {
    const oznaceni = oznaciPrilogeZaObradu([prilog("potpis.docx", TEKST_B64, "application/pdf")]);
    expect(oznaceni[0].stanje).toBe("preskoceno");
  });

  it(`najviše ${NAJVISE_PRILOGA_PO_MEJLU} priloga po mejlu - dodatni se ne pojavljuju uopšte`, () => {
    const sest = Array.from({ length: 6 }, (_, i) => prilog(`r${i}.pdf`, PDF_B64));
    const oznaceni = oznaciPrilogeZaObradu(sest);
    expect(oznaceni).toHaveLength(NAJVISE_PRILOGA_PO_MEJLU);
    expect(oznaceni.map((o) => o.prilog.fileName)).toEqual(["r0.pdf", "r1.pdf", "r2.pdf", "r3.pdf"]);
  });
});

describe("obradiPrijemMejla (Korak 10e-9, integracioni test)", () => {
  const napravljeniKorisnici: string[] = [];

  function nasumicniPib() {
    return String(Math.floor(100000000 + Math.random() * 899999999));
  }

  async function napraviKorisnikaSaFirmom(nazivFirme: string) {
    const email = `test-${randomUUID()}@primer.rs`;
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Test korisnik", email },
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
    return { korisnik, biznis, vlasnikEmail: email };
  }

  afterAll(async () => {
    await prisma.taxDocumentUpload.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
    await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
    await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
    await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
  });

  const POREZ_SAMO = (pib: string) => ({
    godina: 2026,
    pib,
    vrstaDokumenta: "porez",
    stavke: {
      porez: { mesecniIznosPara: 495_000, racunPrimaoca: "84071112284347", pozivNaBroj: "97 11", trebaRucnuProveru: false },
      pio: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
      zdravstveno: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
      nezaposlenost: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
    },
  });
  const DOPRINOSI_SAMO = (pib: string) => ({
    godina: 2026,
    pib,
    vrstaDokumenta: "doprinosi",
    stavke: {
      porez: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
      pio: { mesecniIznosPara: 1_231_128, racunPrimaoca: "84072121184326", pozivNaBroj: "97 12", trebaRucnuProveru: false },
      zdravstveno: { mesecniIznosPara: 528_359, racunPrimaoca: "84072121184326", pozivNaBroj: "97 13", trebaRucnuProveru: false },
      nezaposlenost: { mesecniIznosPara: 38_473, racunPrimaoca: "84072121184326", pozivNaBroj: "97 14", trebaRucnuProveru: false },
    },
  });

  it("ispravan mejl, jedno rešenje - 'procitano', upload pripada TAČNO toj firmi", async () => {
    const { biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 1");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: POREZ_SAMO(biznis.pib) });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: `Vlasnik <${vlasnikEmail}>`,
      subject: "Rešenje",
      attachments: [prilog("resenje.pdf", PDF_B64)],
    });

    expect(rezultat).toEqual({ ok: true, rezultati: [{ ishod: "procitano", fileName: "resenje.pdf" }] });
    const upload = await prisma.taxDocumentUpload.findFirstOrThrow({ where: { businessId: biznis.id } });
    expect(upload.status).toBe("procitano");
    // Korak 10e-10: izvor="mejl" - obaveštenje "Rešenje je stiglo mejlom" se oslanja TAČNO na ovo polje.
    expect(upload.izvor).toBe("mejl");
  });

  it("nepoznata adresa (ne postoji firma sa tim slug-om/kodom) - ok:false, ništa se ne čuva", async () => {
    const rezultat = await obradiPrijemMejla({
      to: "ne-postoji-xyzw@prijem.tvojaiknjigovodja.rs",
      from: "bilo-ko@primer.rs",
      subject: "Rešenje",
      attachments: [prilog("resenje.pdf", PDF_B64)],
    });
    expect(rezultat).toEqual({ ok: false, razlog: "nepoznata_adresa" });
    expect(mockProcitajResenje).not.toHaveBeenCalled();
  });

  // Korak "Mejlovi banke 2" (IZMENA postojećeg testa, videti izveštaj): pošiljalac koji NIJE vlasnik
  // firme više se ne odbija kao "nepoznat_posiljalac" - sad ide u NOVI tok (mejl banke), isto kao mejl
  // od banke. Stari naziv testa je zadržan (opisuje isti ulaz), ali je ishod ažuriran na novo ponašanje -
  // stari tok (resenje-citanje/taxDocumentUpload) se i dalje NE troši/upisuje, to ostaje nepromenjeno.
  it("tuđ pošiljalac (from != mejl vlasnika firme) - ide u NOVI tok (mejl banke), stari tok se ne troši", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Mejl Test Firma 2");
    mockObradiMejlBanke.mockResolvedValueOnce({ ishod: "sacuvano", bankEmailId: "bemail1", status: "treba_pomoc" });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: "neko-drugi@primer.rs",
      subject: "Rešenje",
      attachments: [prilog("resenje.pdf", PDF_B64)],
    });

    expect(rezultat).toEqual({
      ok: true,
      mejlBanke: { ishod: "sacuvano", bankEmailId: "bemail1", status: "treba_pomoc" },
    });
    expect(mockProcitajResenje).not.toHaveBeenCalled();
    expect(mockObradiMejlBanke).toHaveBeenCalledTimes(1);
    const broj = await prisma.taxDocumentUpload.count({ where: { businessId: biznis.id } });
    expect(broj).toBe(0);
  });

  // Korak 9j, zadatak tačka 3: Gmail-ov potvrdni mejl za prosleđivanje NIKAD ne sme da uđe u
  // obradiMejlBanke (ne mejlovi banke, ne AI čitanje, ne "Treba pomoć") - prepoznaje se SAMO preko
  // pošiljaoca (gmail-prosledjivanje.ts), pre bilo kakve druge grane.
  it("Gmail potvrdni mejl (ispravan pošiljalac, kod u telu) - upisuje kod, NE poziva obradiMejlBanke", async () => {
    const { biznis, korisnik } = await napraviKorisnikaSaFirmom("Mejl Test Firma Gmail 1");

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: `Gmail Team <${GMAIL_PROSLEDJIVANJE_POSILJALAC}>`,
      subject: "Gmail Forwarding Confirmation - Receive Mail from neko@primer.rs",
      text: "neko@primer.rs has requested to automatically forward mail to your address. Confirmation code: 481592. If you aren't able to access the link, you can send the confirmation code 481592 to neko@primer.rs.",
      attachments: [],
    });

    expect(rezultat).toEqual({ ok: true, gmailPotvrda: true });
    expect(mockObradiMejlBanke).not.toHaveBeenCalled();
    expect(mockProcitajResenje).not.toHaveBeenCalled();

    const upisano = await ucitajGmailPotvrdniKod(korisnik.id, new Date());
    expect(upisano?.kod).toBe("481592");

    const brojBankEmail = await prisma.bankEmail.count({ where: { businessId: biznis.id } });
    expect(brojBankEmail).toBe(0);
  });

  it("Gmail potvrdni mejl BEZ koda u telu - tiho se odbacuje, ništa se ne upisuje, ne ide u mejlove banke", async () => {
    const { biznis, korisnik } = await napraviKorisnikaSaFirmom("Mejl Test Firma Gmail 2");

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: GMAIL_PROSLEDJIVANJE_POSILJALAC,
      subject: "Gmail Forwarding Confirmation",
      text: "Nema nijedan broj u ovoj poruci.",
      attachments: [],
    });

    expect(rezultat).toEqual({ ok: true, gmailPotvrda: true });
    expect(mockObradiMejlBanke).not.toHaveBeenCalled();

    const upisano = await ucitajGmailPotvrdniKod(korisnik.id, new Date());
    expect(upisano).toBeNull();
  });

  it("pošiljalac LIČI na Gmail ali nije tačna adresa - ide u normalan tok (mejlovi banke), ne gmailPotvrda", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Mejl Test Firma Gmail 3");
    mockObradiMejlBanke.mockResolvedValueOnce({ ishod: "sacuvano", bankEmailId: "bemail-gmail-lookalike", status: "treba_pomoc" });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: "forwarding-noreply@google.com.evil.com",
      subject: "Gmail Forwarding Confirmation",
      text: "Confirmation code: 481592",
      attachments: [],
    });

    expect(rezultat).toEqual({
      ok: true,
      mejlBanke: { ishod: "sacuvano", bankEmailId: "bemail-gmail-lookalike", status: "treba_pomoc" },
    });
    expect(mockObradiMejlBanke).toHaveBeenCalledTimes(1);
  });

  it("obradiMejlBanke vrati 'previse_mejlova' - prevodi se u TOP-LEVEL ok:false (ne u mejlBanke)", async () => {
    const { biznis } = await napraviKorisnikaSaFirmom("Mejl Test Firma 2a");
    mockObradiMejlBanke.mockResolvedValueOnce({ ishod: "previse_mejlova" });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: "neko-drugi@primer.rs",
      subject: "Mejl banke preko limita",
      attachments: [],
    });

    expect(rezultat).toEqual({ ok: false, razlog: "previse_mejlova" });
  });

  it("vlasnik firme, ALI bez PDF priloga (samo JPG) - ide u NOVI tok (mejl banke), ne stari", async () => {
    const { biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 2b");
    mockObradiMejlBanke.mockResolvedValueOnce({ ishod: "sacuvano", bankEmailId: "bemail2", status: "ceka_odobrenje" });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: vlasnikEmail,
      subject: "Slika, ne rešenje",
      attachments: [prilog("slika.jpg", JPG_B64, "image/jpeg")],
    });

    expect(rezultat).toEqual({
      ok: true,
      mejlBanke: { ishod: "sacuvano", bankEmailId: "bemail2", status: "ceka_odobrenje" },
    });
    expect(mockProcitajResenje).not.toHaveBeenCalled();
    expect(mockObradiMejlBanke).toHaveBeenCalledTimes(1);
  });

  it("vlasnik firme sa PDF prilogom MEĐU više priloga - i dalje stari tok (ima bar jedan PDF)", async () => {
    const { biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 2c");
    const procitanoRezultat = {
      ok: true,
      rezultat: {
        godina: 2026,
        pib: biznis.pib,
        vrstaDokumenta: "porez",
        stavke: {
          porez: { mesecniIznosPara: 495_000, racunPrimaoca: "84071112284347", pozivNaBroj: "97 11", trebaRucnuProveru: false },
          pio: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
          zdravstveno: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
          nezaposlenost: { mesecniIznosPara: null, racunPrimaoca: null, pozivNaBroj: null, trebaRucnuProveru: false },
        },
      },
    };
    // Dva priloga koja prolaze sniffing (jpg i pdf) = DVA poziva procitajResenje.
    mockProcitajResenje.mockResolvedValueOnce(procitanoRezultat).mockResolvedValueOnce(procitanoRezultat);

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: vlasnikEmail,
      subject: "Slika i rešenje",
      attachments: [prilog("slika.jpg", JPG_B64, "image/jpeg"), prilog("resenje.pdf", PDF_B64)],
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect("rezultati" in rezultat).toBe(true);
    expect(mockObradiMejlBanke).not.toHaveBeenCalled();
  });

  it("poređenje 'from' je bez razlike velikih/malih slova", async () => {
    const { biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 3");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: POREZ_SAMO(biznis.pib) });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: vlasnikEmail.toUpperCase(),
      subject: "Rešenje",
      attachments: [prilog("resenje.pdf", PDF_B64)],
    });
    expect(rezultat.ok).toBe(true);
  });

  it("pogrešan PIB na rešenju - 'pogresna_firma'", async () => {
    const { biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 4");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: POREZ_SAMO("999999999") });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: vlasnikEmail,
      subject: "Rešenje",
      attachments: [prilog("resenje.pdf", PDF_B64)],
    });

    expect(rezultat).toEqual({ ok: true, rezultati: [{ ishod: "pogresna_firma", fileName: "resenje.pdf" }] });
  });

  it(`dnevni limit (${NAJVISE_CITANJA_DNEVNO}) - prilog preko limita je 'greska'`, async () => {
    const { korisnik, biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 5");
    for (let i = 0; i < NAJVISE_CITANJA_DNEVNO; i++) {
      mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: POREZ_SAMO(biznis.pib) });
      await otpremiIProcitajResenje(korisnik.id, { ime: `r${i}.pdf`, velicina: 10, bajtovi: Buffer.from("%PDF-1.4\n") });
    }

    mockProcitajResenje.mockClear();
    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: vlasnikEmail,
      subject: "Rešenje",
      attachments: [prilog("preko-limita.pdf", PDF_B64)],
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok || !("rezultati" in rezultat)) return;
    expect(rezultat.rezultati).toHaveLength(1);
    expect(rezultat.rezultati[0].ishod).toBe("greska");
    expect(mockProcitajResenje).not.toHaveBeenCalled();
  });

  it("dva priloga (porez pa doprinosi) - oba se spoje na ekranu provere (potpuno, kao i ručno otpremanje)", async () => {
    const { korisnik, biznis, vlasnikEmail } = await napraviKorisnikaSaFirmom("Mejl Test Firma 6");
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: POREZ_SAMO(biznis.pib) });
    mockProcitajResenje.mockResolvedValueOnce({ ok: true, rezultat: DOPRINOSI_SAMO(biznis.pib) });

    const rezultat = await obradiPrijemMejla({
      to: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
      from: vlasnikEmail,
      subject: "Rešenja",
      attachments: [prilog("porez.pdf", PDF_B64), prilog("doprinosi.pdf", PDF_B64)],
    });

    expect(rezultat).toEqual({
      ok: true,
      rezultati: [
        { ishod: "procitano", fileName: "porez.pdf" },
        { ishod: "procitano", fileName: "doprinosi.pdf" },
      ],
    });

    const stanje = await ucitajStanjeDodajResenje(korisnik.id);
    expect(stanje?.tip).toBe("provera");
    if (stanje?.tip !== "provera") return;
    expect(stanje.pregled.svePotpuno).toBe(true);
    expect(stanje.pregled.uploadi.map((u) => u.fileName).sort()).toEqual(["doprinosi.pdf", "porez.pdf"]);
  });
});
