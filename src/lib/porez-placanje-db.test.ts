// Plaćanje za mesec (Korak 10c-2) - integracioni test (aik_test), isti obrazac kao
// porez-resenje-db.test.ts: svaki test pravi sopstvenog korisnika/firmu/rešenje, briše sve na kraju.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { sacuvajRucniUnosPoreza } from "./porez-resenje-db";
import {
  getPodaciZaPlacanje,
  oznaciStavkuPlacenom,
  oznaciMesecPlacenim,
  ponistiStavkuPlacenu,
} from "./porez-placanje-db";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmomIResenjem(nazivFirme: string) {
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

  const godina = new Date().getFullYear();
  await sacuvajRucniUnosPoreza(
    korisnik.id,
    godina,
    { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 },
    {
      porez: { racun: "84071112284347", poziv: "97 11-2026-0481" },
      pio: { racun: null, poziv: null }, // namerno bez podataka (test "Dodaj podatke")
      zdravstveno: { racun: "84072131184319", poziv: "97 13-2026-0481" },
      nezaposlenost: { racun: "84072141184312", poziv: "97 14-2026-0481" },
    },
  );
  const resenje = await prisma.taxDecision.findUniqueOrThrow({
    where: { businessId_year: { businessId: biznis.id, year: godina } },
    include: { obligations: true },
  });
  return { korisnik, biznis, resenje, godina };
}

afterAll(async () => {
  await prisma.taxDecision.deleteMany({
    where: { business: { ownerId: { in: napravljeniKorisnici } } },
  });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("getPodaciZaPlacanje", () => {
  it("vraća sve 4 stavke, sa i bez računa/poziva na broj, niko nije plaćen", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Placanje Test Firma 1");
    const mesec = `${godina}-11`;
    const podaci = await getPodaciZaPlacanje(korisnik.id, mesec);
    expect(podaci).not.toBeNull();
    expect(podaci!.stavke).toHaveLength(4);
    expect(podaci!.brojPlacenih).toBe(0);
    expect(podaci!.ukupno).toBe(495_000 + 1_231_128 + 528_359 + 38_473);

    const poVrsti = Object.fromEntries(podaci!.stavke.map((s) => [s.vrsta, s]));
    expect(poVrsti.porez.racun).toBe("84071112284347");
    expect(poVrsti.porez.poziv).toBe("97 11-2026-0481");
    expect(poVrsti.porez.placeno).toBe(false);
    expect(poVrsti.pio.racun).toBeNull();
    expect(poVrsti.pio.poziv).toBeNull();

    // IPS QR (Korak 10c-3) - PNG data URL kad ima račun i poziv, null kad nema (ostaje "Dodaj podatke").
    expect(poVrsti.porez.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(poVrsti.pio.qrDataUrl).toBeNull();

    // Način plaćanja (Korak 10d-1) - podrazumevano "manual" za sveže rešenje.
    expect(podaci!.nacinPlacanja).toBe("manual");
  });

  it("neispravan format meseca vraća null", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Placanje Test Firma 2");
    expect(await getPodaciZaPlacanje(korisnik.id, "nije-mesec")).toBeNull();
    expect(await getPodaciZaPlacanje(korisnik.id, `${godina}-13`)).toBeNull();
  });

  it("nema rešenja za tu godinu vraća null", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez rešenja", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    await saveOnboardingStep1(korisnik.id, {
      ownerName: "Test",
      name: "Placanje Test Firma Bez Resenja",
      pib: nasumicniPib(),
      mb: "11112222",
      delatnostCode: "6201",
      delatnostName: "Računarsko programiranje",
      regDate: new Date("2024-01-01"),
    });
    const mesec = `${new Date().getFullYear()}-11`;
    expect(await getPodaciZaPlacanje(korisnik.id, mesec)).toBeNull();
  });
});

describe("oznaciStavkuPlacenom / ponistiStavkuPlacenu", () => {
  it("označi menja brojPlacenih, poništi ga vraća na 0 (BRIŠE red, ne menja status)", async () => {
    const { korisnik, resenje, godina } = await napraviKorisnikaSaFirmomIResenjem(
      "Placanje Test Firma 3",
    );
    const mesec = `${godina}-11`;
    const porezObligacija = resenje.obligations.find((o) => o.kind === "porez")!;

    const oznaka = await oznaciStavkuPlacenom(korisnik.id, porezObligacija.id, godina, 11);
    expect(oznaka).toEqual({ ok: true });

    const posleOznake = await getPodaciZaPlacanje(korisnik.id, mesec);
    expect(posleOznake!.brojPlacenih).toBe(1);
    expect(posleOznake!.stavke.find((s) => s.vrsta === "porez")!.placeno).toBe(true);

    const redUBazi = await prisma.taxPayment.findUnique({
      where: { obligationId_year_month: { obligationId: porezObligacija.id, year: godina, month: 11 } },
    });
    expect(redUBazi?.status).toBe("placeno");
    expect(redUBazi?.method).toBe("rucno");

    const ponisteno = await ponistiStavkuPlacenu(korisnik.id, porezObligacija.id, godina, 11);
    expect(ponisteno).toEqual({ ok: true });

    const posleResetovanja = await prisma.taxPayment.findUnique({
      where: { obligationId_year_month: { obligationId: porezObligacija.id, year: godina, month: 11 } },
    });
    expect(posleResetovanja).toBeNull(); // red obrisan, ne samo status promenjen

    const konacno = await getPodaciZaPlacanje(korisnik.id, mesec);
    expect(konacno!.brojPlacenih).toBe(0);
  });

  it("kad su SVE 4 stavke plaćene, ekran i dalje radi normalno (Korak 10c-2 popravka - ne redirect)", async () => {
    const { korisnik, resenje, godina } = await napraviKorisnikaSaFirmomIResenjem(
      "Placanje Test Firma 4",
    );
    for (const o of resenje.obligations) {
      await oznaciStavkuPlacenom(korisnik.id, o.id, godina, 11);
    }
    const podaci = await getPodaciZaPlacanje(korisnik.id, `${godina}-11`);
    expect(podaci).not.toBeNull();
    expect(podaci!.brojPlacenih).toBe(4);
    expect(podaci!.stavke.every((s) => s.placeno)).toBe(true);

    // Poništavanje JEDNE stavke iz potpuno plaćenog meseca vraća mesec u "nije u celini plaćeno".
    const porezObligacija = resenje.obligations.find((o) => o.kind === "porez")!;
    await ponistiStavkuPlacenu(korisnik.id, porezObligacija.id, godina, 11);
    const posle = await getPodaciZaPlacanje(korisnik.id, `${godina}-11`);
    expect(posle!.brojPlacenih).toBe(3);
    expect(posle!.stavke.find((s) => s.vrsta === "porez")!.placeno).toBe(false);
  });

  it("izolacija: korisnik A ne može da označi obavezu korisnika B kao plaćenu", async () => {
    const a = await napraviKorisnikaSaFirmomIResenjem("Placanje Firma A");
    const b = await napraviKorisnikaSaFirmomIResenjem("Placanje Firma B");
    const obligacijaB = b.resenje.obligations[0];

    const rezultat = await oznaciStavkuPlacenom(a.korisnik.id, obligacijaB.id, b.godina, 11);
    expect(rezultat).toEqual({ ok: false, razlog: "Obaveza ne postoji." });

    const redUBazi = await prisma.taxPayment.findUnique({
      where: { obligationId_year_month: { obligationId: obligacijaB.id, year: b.godina, month: 11 } },
    });
    expect(redUBazi).toBeNull();
  });
});

describe("oznaciMesecPlacenim (Korak 10f-3, Kalendar - dugme 'Označi kao plaćeno' za CEO mesec)", () => {
  it("označava SVE 4 stavke odjednom, u jednom pozivu", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma 1");
    const mesec = `${godina}-11`;

    const rezultat = await oznaciMesecPlacenim(korisnik.id, godina, 11);
    expect(rezultat).toEqual({ ok: true });

    const podaci = await getPodaciZaPlacanje(korisnik.id, mesec);
    expect(podaci!.brojPlacenih).toBe(4);
    expect(podaci!.stavke.every((s) => s.placeno)).toBe(true);
  });

  it("upisuje DATUM iz dijaloga (10f-3b), ne 'sada' - podrazumevano 'sada' kad nije dat (10f-3)", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma Datum");
    const mesec = `${godina}-11`;
    const datumIzDijaloga = new Date(Date.UTC(godina, 10, 10));

    const rezultat = await oznaciMesecPlacenim(korisnik.id, godina, 11, datumIzDijaloga);
    expect(rezultat).toEqual({ ok: true });

    const podaci = await getPodaciZaPlacanje(korisnik.id, mesec);
    expect(podaci!.brojPlacenih).toBe(4);
    const uplate = await prisma.taxPayment.findMany({
      where: { businessId: (await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } })).id, year: godina, month: 11 },
    });
    expect(uplate.every((u) => u.paidDate?.getTime() === datumIzDijaloga.getTime())).toBe(true);
  });

  it("preskače stavku koja je VEĆ plaćena - ne prepisuje joj paidDate/method, ne duplira red", async () => {
    const { korisnik, resenje, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma 2");
    const porezObligacija = resenje.obligations.find((o) => o.kind === "porez")!;
    await oznaciStavkuPlacenom(korisnik.id, porezObligacija.id, godina, 11);
    const pre = await prisma.taxPayment.findUniqueOrThrow({
      where: { obligationId_year_month: { obligationId: porezObligacija.id, year: godina, month: 11 } },
    });

    const rezultat = await oznaciMesecPlacenim(korisnik.id, godina, 11);
    expect(rezultat).toEqual({ ok: true });

    const posle = await prisma.taxPayment.findUniqueOrThrow({
      where: { obligationId_year_month: { obligationId: porezObligacija.id, year: godina, month: 11 } },
    });
    expect(posle.paidDate?.getTime()).toBe(pre.paidDate?.getTime()); // nije prepisano

    const sveZaMesec = await prisma.taxPayment.findMany({
      where: { businessId: resenje.businessId, year: godina, month: 11 },
    });
    expect(sveZaMesec).toHaveLength(4); // ni jedan duplikat
    expect(sveZaMesec.every((p) => p.status === "placeno")).toBe(true);
  });

  it("odbija mesec koji je VEĆ u celosti plaćen (ne dozvoljava ponovno plaćanje)", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma 3");
    const prvi = await oznaciMesecPlacenim(korisnik.id, godina, 11);
    expect(prvi).toEqual({ ok: true });

    const drugi = await oznaciMesecPlacenim(korisnik.id, godina, 11);
    expect(drugi).toEqual({ ok: false, razlog: "Mesec je već u celosti plaćen." });
  });

  // Decembar (usluga) - deadline mesec je januar SLEDEĆE kalendarske godine (isto kao Kalendar/Lista za
  // decembarsku uslugu - videti kalendar-db.ts/izracunajDrzavuZaMesec). Rešenje kojem obaveza pripada je
  // UVEK rešenje godine USLUGE (godina, ne godina+1) - izvedeno iz perioda obaveze (godinaResenjaZaMesec),
  // NIKAD iz "danas" (ranija, nedovoljna popravka koristila je "danas.getFullYear()", što bi pokvarilo
  // scenario (b) i (c) ispod - pokriveno da se ne vrati).
  it("(a) danas je decembar, plaća se decembarska obaveza (rok januar) - rešenje godine usluge se nalazi", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma Decembar A");
    const rezultat = await oznaciMesecPlacenim(korisnik.id, godina + 1, 1);
    expect(rezultat).toEqual({ ok: true });

    const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
    const uplate = await prisma.taxPayment.findMany({
      where: { businessId: biznis.id, year: godina + 1, month: 1 },
    });
    expect(uplate).toHaveLength(4); // upisano pod DEADLINE (godina+1, januar), rešenje nađeno preko godine usluge
  });

  it("(b) danas je već januar, rešenje za NOVU (januarsku) godinu JOŠ NE postoji - staro rešenje i dalje pokriva decembarsku obavezu", async () => {
    const { korisnik, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma Decembar B");
    // Namerno se NE pravi rešenje za godina+1 - ovo je tačno slučaj koji bi "danas.getFullYear()" (januar)
    // pogrešno tražio i vratio "Obaveza ne postoji.", iako staro (ispravno) rešenje postoji.
    const rezultat = await oznaciMesecPlacenim(korisnik.id, godina + 1, 1);
    expect(rezultat).toEqual({ ok: true });
  });

  it("(c) danas je već januar, rešenje za NOVU godinu POSTOJI i razlikuje se od starog - mora se uzeti STARO (godina usluge), ne novo", async () => {
    const { korisnik, biznis, godina } = await napraviKorisnikaSaFirmomIResenjem("Mesec Plac Firma Decembar C");
    // Novo (drugačije) rešenje za SLEDEĆU godinu, kao da ga je korisnik već uneo u januaru.
    await sacuvajRucniUnosPoreza(korisnik.id, godina + 1, {
      porez: 999_000,
      pio: 999_000,
      zdravstveno: 999_000,
      nezaposlenost: 999_000,
    });
    const novoResenje = await prisma.taxDecision.findUniqueOrThrow({
      where: { businessId_year: { businessId: biznis.id, year: godina + 1 } },
      include: { obligations: true },
    });

    const rezultat = await oznaciMesecPlacenim(korisnik.id, godina + 1, 1);
    expect(rezultat).toEqual({ ok: true });

    const uplate = await prisma.taxPayment.findMany({
      where: { businessId: biznis.id, year: godina + 1, month: 1 },
    });
    expect(uplate).toHaveLength(4);
    // Mora biti označeno STARO (godina usluge) rešenje - da je pogrešno uzeto novo (godina+1), ovde bi
    // stajali ID-evi NJEGOVIH obaveza (999_000 stavke), ne starog rešenja.
    const novihObligationIda = new Set(novoResenje.obligations.map((o) => o.id));
    expect(uplate.every((u) => !novihObligationIda.has(u.obligationId))).toBe(true);
  });

  it("nema rešenja za tu godinu - greška, ništa se ne upisuje", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez rešenja (mesec)", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    await saveOnboardingStep1(korisnik.id, {
      ownerName: "Test",
      name: "Mesec Plac Firma Bez Resenja",
      pib: nasumicniPib(),
      mb: "11112222",
      delatnostCode: "6201",
      delatnostName: "Računarsko programiranje",
      regDate: new Date("2024-01-01"),
    });
    const rezultat = await oznaciMesecPlacenim(korisnik.id, new Date().getFullYear(), 11);
    expect(rezultat).toEqual({ ok: false, razlog: "Obaveza ne postoji." });
  });
});
