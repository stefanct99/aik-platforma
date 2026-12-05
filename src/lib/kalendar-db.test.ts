// Kalendar (Korak 10f-1) - integracioni test (aik_test), isti obrazac kao porez-novo-resenje-db.test.ts.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { sacuvajRucniUnosPoreza } from "./porez-resenje-db";
import { createInvoiceWithHistory, sendReminder } from "./invoices";
import {
  ucitajPodatkeMeseca,
  ucitajPodatkeGodine,
  ucitajListuDogadjaja,
  ucitajDetaljDrzave,
  ucitajDetaljFakture,
  ucitajDetaljMog,
  kreirajMojDogadjaj,
  izmeniMojDogadjaj,
  obrisiMojDogadjaj,
} from "./kalendar-db";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmomIKlijentom(nazivFirme: string) {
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
  const klijent = await prisma.client.create({
    data: { businessId: biznis.id, name: "Test klijent", address: "Test adresa 1" },
  });
  return { korisnik, biznis, klijent };
}

const IZNOSI = { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };
// Mesec dovoljno daleko u budućnosti da se nikad ne poklopi sa stvarnim "danas" testnog okruženja.
const TEST_GODINA = new Date().getFullYear() + 5;

afterAll(async () => {
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.recurringInvoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("ucitajPodatkeMeseca", () => {
  it("prazan mesec (bez rešenja/faktura/ponavljajućih) - nema događaja", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Prazno");
    const danas = new Date(TEST_GODINA, 10, 15);
    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    expect(podaci!.dogadjajiMeseca).toHaveLength(0);
  });

  it("porez: događaj postoji kad nije plaćen, nestaje kad JESTE plaćen za taj mesec", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Porez");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const danas = new Date(TEST_GODINA, 10, 15);

    const nijePlaceno = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    const drzavaDogadjaj = nijePlaceno!.dogadjajiMeseca.find((d) => d.tip === "drzava");
    expect(drzavaDogadjaj).toBeTruthy();
    expect(drzavaDogadjaj!.tipLabela).toBe("Plaćanje državi");
    expect(drzavaDogadjaj!.iznosPara).toBe(2_292_960);
    // Korak 10f-3: "manual" (podrazumevano) -> automatskoPlacanje:false, dugme "Označi kao plaćeno" se
    // prikazuje (videti KalendarDesktop.tsx/KalendarTelefon.tsx).
    expect(drzavaDogadjaj!.automatskoPlacanje).toBe(false);

    const obligacije = await prisma.taxObligation.findMany({
      where: { decision: { businessId: biznis.id, year: TEST_GODINA } },
    });
    for (const o of obligacije) {
      await prisma.taxPayment.create({
        data: { businessId: biznis.id, obligationId: o.id, year: TEST_GODINA, month: 11, status: "placeno" },
      });
    }
    const jestePlaceno = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    expect(jestePlaceno!.dogadjajiMeseca.find((d) => d.tip === "drzava")).toBeUndefined();
  });

  it("trajni nalog (automatsko plaćanje) - događaj i dalje postoji", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Trajni Nalog");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    await prisma.taxDecision.update({
      where: { businessId_year: { businessId: biznis.id, year: TEST_GODINA } },
      data: { paymentMode: "trajni_nalog" },
    });
    const danas = new Date(TEST_GODINA, 10, 15);
    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    const drzavaDogadjaj = podaci!.dogadjajiMeseca.find((d) => d.tip === "drzava");
    expect(drzavaDogadjaj).toBeTruthy();
    // Korak 10f-3: trajni nalog -> automatskoPlacanje:true, dugme "Označi kao plaćeno" se NE prikazuje.
    expect(drzavaDogadjaj!.automatskoPlacanje).toBe(true);
  });

  it("faktura 'poslata' sa rokom u prikazanom mesecu -> 'dospeva'; rok u prošlosti -> 'kasni'", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Fakture");
    const danas = new Date(TEST_GODINA, 10, 15); // 15. novembar (mesecIndeks 10)

    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 1)),
      dueDays: 10, // rok 11. novembar - PROŠAO u odnosu na danas (15.) -> kasni
      items: [{ desc: "Usluga", qty: 1, price: 90_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 1)),
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 10)),
      dueDays: 20, // rok 30. novembar - u budućnosti u odnosu na danas (15.) -> dospeva
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 10)),
    });

    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    const kasni = podaci!.dogadjajiMeseca.find((d) => d.tip === "kasni");
    const dospeva = podaci!.dogadjajiMeseca.find((d) => d.tip === "dospeva");
    expect(kasni).toBeTruthy();
    expect(kasni!.tipLabela).toBe("Dospelo 11.11., kasni 4 dana");
    expect(dospeva).toBeTruthy();
    expect(dospeva!.celijaTekst).toMatch(/dospeva$/);
  });

  it("'trenutnoKasneFakture' se vidi i kad prikazan mesec NIJE mesec roka fakture", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Kasni Drugi Mesec");
    // Rok u oktobru (mesecIndeks 9), "danas" je 15. novembar - faktura je kasni VEĆ mesec dana.
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "USD",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 9, 1)),
      dueDays: 5,
      items: [{ desc: "Usluga", qty: 1, price: 44_128 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 9, 1)),
    });
    const danas = new Date(TEST_GODINA, 10, 15);

    const podaciNovembar = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    // Rok je bio u oktobru - ne pojavljuje se kao događaj NOVEMBARSKE mreže...
    expect(podaciNovembar!.dogadjajiMeseca.some((d) => d.tip === "kasni")).toBe(false);
    // ...ali JESTE u "trenutno kasne fakture" (nezavisno od prikazanog meseca).
    expect(podaciNovembar!.trenutnoKasneFakture).toHaveLength(1);
  });

  it("nacrt/plaćena/stornirana faktura ne pravi događaj", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Ostali Statusi");
    const danas = new Date(TEST_GODINA, 10, 15);
    for (const status of ["nacrt", "placena", "stornirana"] as const) {
      await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "EUR",
        lang: "sr",
        issueDate: new Date(Date.UTC(TEST_GODINA, 10, 1)),
        dueDays: 10,
        items: [{ desc: "Usluga", qty: 1, price: 90_000 }],
        status,
        ...(status === "placena" ? { sentAt: new Date(Date.UTC(TEST_GODINA, 10, 1)), paidDate: danas } : {}),
        ...(status === "stornirana" ? { voidedAt: danas } : {}),
      });
    }
    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    expect(podaci!.dogadjajiMeseca).toHaveLength(0);
    expect(podaci!.trenutnoKasneFakture).toHaveLength(0);
  });

  it("ponavljajuća faktura: aktivna sa sledećim slanjem u mesecu -> događaj sa nazivom klijenta", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Ponavljajuce");
    await prisma.recurringInvoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        amount: 90_000,
        dayOfMonth: 17,
        startDate: new Date(Date.UTC(TEST_GODINA, 0, 17)),
        nextDate: new Date(Date.UTC(TEST_GODINA, 10, 17)),
        status: "aktivna",
      },
    });
    const danas = new Date(TEST_GODINA, 10, 15);
    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    const dogadjaj = podaci!.dogadjajiMeseca.find((d) => d.tip === "ponavljajuca");
    expect(dogadjaj).toBeTruthy();
    expect(dogadjaj!.celijaTekst).toBe("Test klijent se šalje");
  });

  it("ponavljajuća faktura: pauzirana se ne prikazuje", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Firma Pauzirano");
    await prisma.recurringInvoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        amount: 90_000,
        dayOfMonth: 17,
        startDate: new Date(Date.UTC(TEST_GODINA, 0, 17)),
        nextDate: new Date(Date.UTC(TEST_GODINA, 10, 17)),
        status: "pauzirana",
      },
    });
    const danas = new Date(TEST_GODINA, 10, 15);
    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    expect(podaci!.dogadjajiMeseca.some((d) => d.tip === "ponavljajuca")).toBe(false);
  });
});

describe("ucitajPodatkeGodine (pogled Godina, Korak 10f-5)", () => {
  it("vraća 12 meseci (mesecIndeks 0-11), 'drzava' se javlja SAMO u svom mesecu roka", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Godina Firma 1");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const danas = new Date(TEST_GODINA, 10, 15);

    const podaci = await ucitajPodatkeGodine(korisnik.id, TEST_GODINA, danas);
    expect(podaci!.godina).toBe(TEST_GODINA);
    expect(podaci!.meseci).toHaveLength(12);
    expect(podaci!.meseci.map((m) => m.mesecIndeks)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    // Novembar (mesecIndeks 10) - rešenje postoji za CELU godinu, svaki mesec ima svoju "drzava" stavku.
    const novembar = podaci!.meseci[10];
    expect(novembar.dogadjaji.filter((d) => d.tip === "drzava")).toHaveLength(1);
    expect(novembar.dogadjaji[0].iznosPara).toBe(2_292_960);

    // Decembar (mesecIndeks 11) - DRUGA "drzava" stavka (drugi rok), ne ista/duplirana iz novembra.
    const decembar = podaci!.meseci[11];
    expect(decembar.dogadjaji.filter((d) => d.tip === "drzava")).toHaveLength(1);
  });

  it("plaćen mesec se ne prikazuje (isto pravilo kao pogled Mesec) - ostali meseci ostaju netaknuti", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Godina Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const obligacije = await prisma.taxObligation.findMany({
      where: { decision: { businessId: biznis.id, year: TEST_GODINA } },
    });
    for (const o of obligacije) {
      await prisma.taxPayment.create({
        data: { businessId: biznis.id, obligationId: o.id, year: TEST_GODINA, month: 11, status: "placeno" },
      });
    }

    const danas = new Date(TEST_GODINA, 10, 15);
    const podaci = await ucitajPodatkeGodine(korisnik.id, TEST_GODINA, danas);
    expect(podaci!.meseci[10].dogadjaji.some((d) => d.tip === "drzava")).toBe(false); // novembar plaćen
    expect(podaci!.meseci[11].dogadjaji.some((d) => d.tip === "drzava")).toBe(true); // decembar nije
  });

  it("faktura se javlja SAMO u mesecu svog roka", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Godina Firma 3");
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "RSD",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 2, 1)), // mart
      dueDays: 5,
      items: [{ desc: "Usluga", qty: 1, price: 100_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 2, 1)),
    });

    const danas = new Date(TEST_GODINA, 2, 2);
    const podaci = await ucitajPodatkeGodine(korisnik.id, TEST_GODINA, danas);
    expect(podaci!.meseci[2].dogadjaji.some((d) => d.tip === "dospeva")).toBe(true);
    const ostaliMeseci = podaci!.meseci.filter((m) => m.mesecIndeks !== 2);
    expect(ostaliMeseci.every((m) => m.dogadjaji.length === 0)).toBe(true);
  });

  it("nema biznisa -> null", async () => {
    const korisnik = await prisma.user.create({
      data: { id: randomUUID(), name: "Bez firme (godina)", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(korisnik.id);
    expect(await ucitajPodatkeGodine(korisnik.id, TEST_GODINA, new Date(TEST_GODINA, 0, 1))).toBeNull();
  });
});

describe("ucitajListuDogadjaja (Lista - ispravka 10f-1, 60 dana od danas + kasne nezavisno od datuma)", () => {
  it("kasna faktura se vidi bez obzira koliko je stara (van 60-dnevnog prozora)", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Lista Kasni Stari");
    const danas = new Date(TEST_GODINA, 10, 15);
    // Rok pre 200 dana - daleko van prozora od 60 dana, ali i dalje "trenutno kasni".
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "USD",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 15 - 205)),
      dueDays: 5,
      items: [{ desc: "Usluga", qty: 1, price: 44_128 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 15 - 205)),
    });
    const dogadjaji = await ucitajListuDogadjaja(korisnik.id, danas);
    expect(dogadjaji!.filter((d) => d.tip === "kasni")).toHaveLength(1);
  });

  it("događaj unutar 60 dana se uključuje, događaj VAN 60 dana se ne uključuje", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Lista 60 Dana");
    const danas = new Date(TEST_GODINA, 10, 15);
    // Dospeva za 10 dana - unutar prozora.
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 15)),
      dueDays: 10,
      items: [{ desc: "Usluga", qty: 1, price: 90_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 15)),
    });
    // Dospeva za 90 dana - VAN prozora od 60 dana, ne kasni.
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 15)),
      dueDays: 90,
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 15)),
    });
    const dogadjaji = await ucitajListuDogadjaja(korisnik.id, danas);
    expect(dogadjaji).toHaveLength(1);
    expect(dogadjaji![0].iznosPara).toBe(90_000);
  });

  it("'drzava' se pojavljuje ako njen rok pada unutar 60-dnevnog prozora (proverava do 3 meseca unapred)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Lista Drzava");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const danas = new Date(TEST_GODINA, 10, 15);
    const dogadjaji = await ucitajListuDogadjaja(korisnik.id, danas);
    expect(dogadjaji!.some((d) => d.tip === "drzava")).toBe(true);
  });

  it("faktura koja je i dospela i trenutno kasni (u istom momentu) se ne duplira", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Lista Dedup");
    const danas = new Date(TEST_GODINA, 10, 15);
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 1)),
      dueDays: 10, // rok 11.11. - već kasni, a i unutar 60-dnevnog prozora
      items: [{ desc: "Usluga", qty: 1, price: 90_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 1)),
    });
    const dogadjaji = await ucitajListuDogadjaja(korisnik.id, danas);
    expect(dogadjaji).toHaveLength(1);
  });

  it("događaji su sortirani hronološki", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Lista Sortiranje");
    const danas = new Date(TEST_GODINA, 10, 15);
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 15)),
      dueDays: 20,
      items: [{ desc: "Usluga", qty: 1, price: 1 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 15)),
    });
    await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 15)),
      dueDays: 5,
      items: [{ desc: "Usluga", qty: 1, price: 1 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 15)),
    });
    const dogadjaji = await ucitajListuDogadjaja(korisnik.id, danas);
    const datumi = dogadjaji!.map((d) => d.datum.getTime());
    expect(datumi).toEqual([...datumi].sort((a, b) => a - b));
  });
});

describe("ucitajDetaljDrzave (drawer Kl4/PhKl4, ispravka 10f-2)", () => {
  it("4 stavke, svaka sa sopstvenim računom/pozivom/QR-om (kad ih ima) - ne izmišlja zajednički par", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Poreza");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI, {
      porez: { racun: "84071112284347", poziv: "97 11-2026-0481" },
      pio: { racun: null, poziv: null }, // namerno bez podataka - bez QR-a za OVU stavku
      zdravstveno: { racun: "84072131184319", poziv: "97 13-2026-0481" },
      nezaposlenost: { racun: "84072141184312", poziv: "97 14-2026-0481" },
    });

    const detalj = await ucitajDetaljDrzave(korisnik.id, TEST_GODINA, 10);
    expect(detalj).not.toBeNull();
    expect(detalj!.stavke).toHaveLength(4);
    expect(detalj!.ukupnoPara).toBe(2_292_960);
    expect(detalj!.placeno).toBe(false);
    expect(detalj!.nacinPlacanja).toBe("manual");

    const porez = detalj!.stavke.find((s) => s.vrsta === "porez")!;
    expect(porez.racun).toBe("84071112284347");
    expect(porez.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    const pio = detalj!.stavke.find((s) => s.vrsta === "pio")!;
    expect(pio.racun).toBeNull();
    expect(pio.qrDataUrl).toBeNull();
  });

  it("placeno=true kad su SVE obaveze plaćene za taj mesec", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Poreza Placeno");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const obligacije = await prisma.taxObligation.findMany({
      where: { decision: { businessId: biznis.id, year: TEST_GODINA } },
    });
    for (const o of obligacije) {
      await prisma.taxPayment.create({
        data: { businessId: biznis.id, obligationId: o.id, year: TEST_GODINA, month: 11, status: "placeno" },
      });
    }
    const detalj = await ucitajDetaljDrzave(korisnik.id, TEST_GODINA, 10);
    expect(detalj!.placeno).toBe(true);
  });

  it("trajni nalog - nacinPlacanja='trajni_nalog'", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Poreza Trajni");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    await prisma.taxDecision.update({
      where: { businessId_year: { businessId: biznis.id, year: TEST_GODINA } },
      data: { paymentMode: "trajni_nalog" },
    });
    const detalj = await ucitajDetaljDrzave(korisnik.id, TEST_GODINA, 10);
    expect(detalj!.nacinPlacanja).toBe("trajni_nalog");
  });

  it("bez rešenja - null", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Poreza Bez Resenja");
    expect(await ucitajDetaljDrzave(korisnik.id, TEST_GODINA, 10)).toBeNull();
  });
});

describe("ucitajDetaljFakture (drawer Kl5/PhKl5, ispravka 10f-2)", () => {
  it("faktura koja kasni - tip 'kasni', billingEmail/jezik/datumi tačni", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Faktura Kasni");
    await prisma.client.update({ where: { id: klijent.id }, data: { billingEmail: "klijent@primer.rs" } });
    const danas = new Date(TEST_GODINA, 10, 15);
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "USD",
      lang: "en",
      issueDate: new Date(Date.UTC(TEST_GODINA, 9, 20)),
      dueDays: 5, // rok 25.10 - prošao u odnosu na 15.11 -> kasni
      items: [{ desc: "Usluga", qty: 1, price: 44_128 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 9, 20)),
    });

    const detalj = await ucitajDetaljFakture(korisnik.id, faktura.id, danas);
    expect(detalj).not.toBeNull();
    expect(detalj!.tip).toBe("kasni");
    expect(detalj!.billingEmail).toBe("klijent@primer.rs");
    expect(detalj!.jezik).toBe("en");
    expect(detalj!.brojDanaKasnjenja).toBeGreaterThan(0);
    expect(detalj!.poslednjiPodsetnik).toBeNull();

    await sendReminder(korisnik.id, faktura.id);
    const posleSlanja = await ucitajDetaljFakture(korisnik.id, faktura.id, danas);
    expect(posleSlanja!.poslednjiPodsetnik).not.toBeNull();
  });

  it("faktura koja dospeva (rok u budućnosti) - tip 'dospeva', brojDanaKasnjenja 0", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Faktura Dospeva");
    const danas = new Date(TEST_GODINA, 10, 15);
    const faktura = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 10)),
      dueDays: 20, // rok 30.11 - u budućnosti
      items: [{ desc: "Usluga", qty: 1, price: 50_000 }],
      status: "poslata",
      sentAt: new Date(Date.UTC(TEST_GODINA, 10, 10)),
    });

    const detalj = await ucitajDetaljFakture(korisnik.id, faktura.id, danas);
    expect(detalj!.tip).toBe("dospeva");
    expect(detalj!.brojDanaKasnjenja).toBe(0);
  });

  it("nacrt/plaćena/stornirana - null (nema šta da se prikaže u ovom drawer-u)", async () => {
    const { korisnik, biznis, klijent } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Detalj Faktura Ostalo");
    const danas = new Date(TEST_GODINA, 10, 15);
    const nacrt = await createInvoiceWithHistory(biznis.id, {
      clientId: klijent.id,
      currency: "EUR",
      lang: "sr",
      issueDate: new Date(Date.UTC(TEST_GODINA, 10, 1)),
      dueDays: 10,
      items: [{ desc: "Usluga", qty: 1, price: 1 }],
      status: "nacrt",
    });
    expect(await ucitajDetaljFakture(korisnik.id, nacrt.id, danas)).toBeNull();
  });
});

describe("izolacija po firmi", () => {
  it("događaji jedne firme ne dotiču drugu", async () => {
    const { korisnik: korisnikA } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Izolacija A");
    const { korisnik: korisnikB, biznis: biznisB } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Izolacija B");
    await sacuvajRucniUnosPoreza(korisnikA.id, TEST_GODINA, IZNOSI);
    const danas = new Date(TEST_GODINA, 10, 15);

    const zaB = await ucitajPodatkeMeseca(korisnikB.id, TEST_GODINA, 10, danas);
    expect(zaB!.dogadjajiMeseca).toHaveLength(0);

    const brojKodB = await prisma.taxDecision.count({ where: { businessId: biznisB.id } });
    expect(brojKodB).toBe(0);
  });
});

describe("'Moj događaj' (Korak 10f-6) - prikaz u Mesecu/Listi", () => {
  it("ucitajPodatkeMeseca uključuje 'moj' događaj iz CalendarEvent, bez iznosa", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj Dogadjaj Mesec");
    const danas = new Date(TEST_GODINA, 10, 15);
    await kreirajMojDogadjaj(korisnik.id, { naslov: "Sastanak", datum: new Date(Date.UTC(TEST_GODINA, 10, 20)), napomena: null });

    const podaci = await ucitajPodatkeMeseca(korisnik.id, TEST_GODINA, 10, danas);
    const moj = podaci!.dogadjajiMeseca.find((d) => d.tip === "moj");
    expect(moj).toBeTruthy();
    expect(moj!.naslov).toBe("Sastanak");
    expect(moj!.iznosPara).toBeNull();
    expect(moj!.datum.getDate()).toBe(20);
  });

  it("ucitajListuDogadjaja uključuje 'moj' događaj u narednih 60 dana, ne one van prozora", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj Dogadjaj Lista");
    const danas = new Date(TEST_GODINA, 10, 15);
    await kreirajMojDogadjaj(korisnik.id, { naslov: "U prozoru", datum: new Date(Date.UTC(TEST_GODINA, 10, 20)), napomena: null });
    await kreirajMojDogadjaj(korisnik.id, { naslov: "Van prozora", datum: new Date(Date.UTC(TEST_GODINA + 1, 5, 1)), napomena: null });

    const lista = await ucitajListuDogadjaja(korisnik.id, danas);
    const naslovi = lista!.filter((d) => d.tip === "moj").map((d) => d.naslov);
    expect(naslovi).toContain("U prozoru");
    expect(naslovi).not.toContain("Van prozora");
  });
});

describe("kreirajMojDogadjaj/izmeniMojDogadjaj/obrisiMojDogadjaj/ucitajDetaljMog (Korak 10f-6, zadatak B)", () => {
  it("kreiranje pa učitavanje detalja vraća tačne podatke (naslov/datum/napomena)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj CRUD Kreiranje");
    const rezultat = await kreirajMojDogadjaj(korisnik.id, {
      naslov: "Sastanak sa knjigovođom",
      datum: new Date(Date.UTC(TEST_GODINA, 10, 20)),
      napomena: "Poneti dokumentaciju",
    });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const detalj = await ucitajDetaljMog(korisnik.id, rezultat.id);
    expect(detalj).toMatchObject({ naslov: "Sastanak sa knjigovođom", napomena: "Poneti dokumentaciju" });
  });

  it("izmena menja naslov/datum/napomenu postojećeg događaja", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj CRUD Izmena");
    const kreiran = await kreirajMojDogadjaj(korisnik.id, {
      naslov: "Staro",
      datum: new Date(Date.UTC(TEST_GODINA, 10, 5)),
      napomena: null,
    });
    expect(kreiran.ok).toBe(true);
    if (!kreiran.ok) return;

    const izmenjen = await izmeniMojDogadjaj(korisnik.id, kreiran.id, {
      naslov: "Novo",
      datum: new Date(Date.UTC(TEST_GODINA, 11, 1)),
      napomena: "Dodata napomena",
    });
    expect(izmenjen.ok).toBe(true);

    const detalj = await ucitajDetaljMog(korisnik.id, kreiran.id);
    expect(detalj).toMatchObject({ naslov: "Novo", napomena: "Dodata napomena" });
    // UTC getter, ne lokalni (ucitajDetaljMog vraća sirovu UTC-ponoćnu vrednost, isto kao formatDatum -
    // videti komentar uz DetaljMog u kalendar-db.ts).
    expect(detalj!.datum.getUTCMonth()).toBe(11);
  });

  it("brisanje uklanja događaj - naknadno učitavanje detalja vraća null", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj CRUD Brisanje");
    const kreiran = await kreirajMojDogadjaj(korisnik.id, {
      naslov: "Za brisanje",
      datum: new Date(Date.UTC(TEST_GODINA, 10, 5)),
      napomena: null,
    });
    expect(kreiran.ok).toBe(true);
    if (!kreiran.ok) return;

    const obrisan = await obrisiMojDogadjaj(korisnik.id, kreiran.id);
    expect(obrisan.ok).toBe(true);
    expect(await ucitajDetaljMog(korisnik.id, kreiran.id)).toBeNull();
  });

  it("zaštita vlasništva: tuđ korisnik ne može da učita/izmeni/obriše događaj druge firme", async () => {
    const { korisnik: vlasnik } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj Zastita Vlasnik");
    const { korisnik: tudinac } = await napraviKorisnikaSaFirmomIKlijentom("Kalendar Moj Zastita Tudinac");
    const kreiran = await kreirajMojDogadjaj(vlasnik.id, {
      naslov: "Tuđi događaj",
      datum: new Date(Date.UTC(TEST_GODINA, 10, 5)),
      napomena: null,
    });
    expect(kreiran.ok).toBe(true);
    if (!kreiran.ok) return;

    expect(await ucitajDetaljMog(tudinac.id, kreiran.id)).toBeNull();

    const izmena = await izmeniMojDogadjaj(tudinac.id, kreiran.id, {
      naslov: "Preuzeto",
      datum: new Date(Date.UTC(TEST_GODINA, 10, 6)),
      napomena: null,
    });
    expect(izmena.ok).toBe(false);

    const brisanje = await obrisiMojDogadjaj(tudinac.id, kreiran.id);
    expect(brisanje.ok).toBe(false);

    // Događaj je i dalje tamo, neizmenjen, za pravog vlasnika.
    const detalj = await ucitajDetaljMog(vlasnik.id, kreiran.id);
    expect(detalj!.naslov).toBe("Tuđi događaj");
  });
});
