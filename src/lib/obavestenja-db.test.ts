// Obaveštenja u zvoncu (Korak 10e-13) - integracioni test (aik_test), isti obrazac kao
// porez-novo-resenje-db.test.ts. "Mark all read" akcija (actions.ts) sama nema test - isti razlog kao
// svaki actions.ts u projektu (next/headers, testirano E2E - videti izveštaj).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { sacuvajRucniUnosPoreza } from "./porez-resenje-db";
import { oznaciStavkuPlacenom, oznaciMesecPlacenim } from "./porez-placanje-db";
import { rokPoreza } from "./porez-rokovi";
import { setNotification } from "./notification-settings";
import {
  azurirajPodsetnikeZaKorisnika,
  azurirajUplataPodsetnike,
  oznaciSveKaoProcitano,
  ucitajObavestenjaZaZvonce,
} from "./obavestenja-db";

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

// Godina dovoljno daleko u budućnosti da "sledeca uplata" (prvi NEPLAĆEN mesec, počev od DANAS u pravom
// kalendaru) uvek bude baš PRVI mesec rešenja (januar), bez obzira kad se test paket pokreće - isti
// razlog kao "GODINA = new Date().getFullYear()" u e2e testovima, ali ovde unapred fiksirano da rok
// (rokPoreza) sigurno NIJE već prošao u odnosu na stvarno "danas".
const TEST_GODINA = new Date().getFullYear() + 5;

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxPayment.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  // "Prihod na čekanju" (zadatak tačka 3, testovi za azurirajUplataPodsetnike ispod) - Income/Invoice/
  // Client koje ti testovi prave.
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("azurirajPodsetnikeZaKorisnika (Korak 10e-13)", () => {
  it("pravi 'sedam_dana'/'tri_dana'/'na_dan' tačno na te dane, idempotentno (bez dupliranja)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 1");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    const danPre = (n: number) => {
      const d = new Date(rok);
      d.setDate(d.getDate() - n);
      return d;
    };

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(7));
    let { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, danPre(7));
    expect(obavestenja).toHaveLength(1);
    expect(obavestenja[0].naslov).toBe("Rok za akontaciju je za 7 dana");

    // Isti dan ponovo - ne pravi drugi red (idempotentnost).
    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(7));
    ({ obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, danPre(7)));
    expect(obavestenja).toHaveLength(1);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(3));
    ({ obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, danPre(3)));
    expect(obavestenja).toHaveLength(2);
    expect(obavestenja.map((o) => o.naslov)).toContain("Rok za akontaciju je za 3 dana");

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    ({ obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok));
    expect(obavestenja).toHaveLength(3);
    expect(obavestenja.map((o) => o.naslov)).toContain("Rok za akontaciju je danas");
  });

  it("tekst sadrži mesec usluge i ukupan iznos, dugme 'Plati' vodi na /porez/placanje/<mesec>", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok);

    expect(obavestenja).toHaveLength(1);
    expect(obavestenja[0].tekst).toBe("Akontacija za decembar, 22.929,60 din.");
    expect(obavestenja[0].akcija).toEqual({ naziv: "Plati", href: `/porez/placanje/${TEST_GODINA}-01` });
  });

  it("plaćena obaveza ne dobija podsetnik", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 3");
    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    if (!rezultat.ok) throw new Error("setup nije uspeo");
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    const obligacije = await prisma.taxObligation.findMany({ where: { decisionId: rezultat.decisionId } });
    for (const o of obligacije) {
      await oznaciStavkuPlacenom(korisnik.id, o.id, TEST_GODINA, 1);
    }

    // Da nije plaćeno, ovaj "danas" bi tačno pogodio "na_dan" za januar - umesto toga, "sledeća uplata"
    // postaje februar (sledeći neplaćen mesec), čiji je rok mnogo dalje, pa se ništa ne pravi.
    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(obavestenja).toHaveLength(0);
  });

  it("rok već prošao (firma nije otvorila aplikaciju na vreme) - bez podsetnika", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 4");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);
    const mnogoKasnije = new Date(rok);
    mnogoKasnije.setDate(mnogoKasnije.getDate() + 10);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, mnogoKasnije);
    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, mnogoKasnije);
    expect(obavestenja).toHaveLength(0);
  });

  it("dugme 'Plati' nestaje kad se obaveza plati NAKON što je obaveštenje napravljeno, obaveštenje ostaje", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 5");
    const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    if (!rezultat.ok) throw new Error("setup nije uspeo");
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    let ucitano = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(ucitano.obavestenja).toHaveLength(1);
    expect(ucitano.obavestenja[0].akcija).not.toBeNull();
    const id = ucitano.obavestenja[0].id;

    const obligacije = await prisma.taxObligation.findMany({ where: { decisionId: rezultat.decisionId } });
    for (const o of obligacije) {
      await oznaciStavkuPlacenom(korisnik.id, o.id, TEST_GODINA, 1);
    }

    ucitano = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(ucitano.obavestenja).toHaveLength(1);
    expect(ucitano.obavestenja[0].id).toBe(id);
    expect(ucitano.obavestenja[0].akcija).toBeNull();
  });

  it("Korak 10f-3 (Kalendar 'Označi kao plaćeno' za ceo mesec): dugme 'Plati' nestaje, obaveštenje ostaje, ponovljen poziv ne pravi novi red", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 7");
    // "TEST_GODINA-01" je DEADLINE mesec (januar) - rešenje kojem ta obaveza pripada je rešenje godine
    // USLUGE, tj. TEST_GODINA - 1 (decembar prethodne godine), ne TEST_GODINA (videti
    // godinaResenjaZaMesec/oznaciMesecPlacenim u porez-placanje-db.ts).
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA - 1, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    let ucitano = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(ucitano.obavestenja).toHaveLength(1);
    expect(ucitano.obavestenja[0].akcija).not.toBeNull();
    const id = ucitano.obavestenja[0].id;

    const rezultat = await oznaciMesecPlacenim(korisnik.id, TEST_GODINA, 1);
    expect(rezultat).toEqual({ ok: true });

    // Ponovljen poziv (kao kad korisnik ponovo otvori aplikaciju) - generator je idempotentan: ne pravi
    // NOVI red za isti (već plaćen) mesec, stari ostaje u istoriji, bez dugmeta "Plati".
    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    ucitano = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(ucitano.obavestenja).toHaveLength(1);
    expect(ucitano.obavestenja[0].id).toBe(id);
    expect(ucitano.obavestenja[0].akcija).toBeNull();
  });

  it("trajni nalog (automatsko plaćanje) - podsetnik postoji, ali bez dugmeta 'Plati' (isto kao kartica 'Sledeća uplata')", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Zvonce Firma 6");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    await prisma.taxDecision.update({
      where: { businessId_year: { businessId: biznis.id, year: TEST_GODINA } },
      data: { paymentMode: "trajni_nalog" },
    });
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(obavestenja).toHaveLength(1);
    expect(obavestenja[0].akcija).toBeNull();
  });

  it("Korak 10f-4: isključeno 'Obaveštenje u aplikaciji' (rokoviPush) - generator ne pravi NIJEDAN podsetnik", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 7");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await setNotification(korisnik.id, "rokovi", "push", false);
    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);

    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(obavestenja).toHaveLength(0);
  });

  it("Korak 10f-4: već napravljen podsetnik OSTAJE kad se 'Obaveštenje u aplikaciji' naknadno isključi (ponovljen poziv ne briše istoriju)", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 8");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    let ucitano = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(ucitano.obavestenja).toHaveLength(1);
    const id = ucitano.obavestenja[0].id;

    await setNotification(korisnik.id, "rokovi", "push", false);
    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok); // poziva se ponovo (npr. korisnik otvori app)

    ucitano = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(ucitano.obavestenja).toHaveLength(1);
    expect(ucitano.obavestenja[0].id).toBe(id);
  });

  it("Korak 10f-4: uključeno (podrazumevano) - generator i dalje pravi podsetnik kao pre", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 9");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await setNotification(korisnik.id, "rokovi", "push", true);
    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);

    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok);
    expect(obavestenja).toHaveLength(1);
  });

  // Korak 10f-4 (ispravka) - polja PO PONUDI (migracija korak_10f4_rokovi_po_ponudi): isključena SAMO ta
  // jedna ponuda se ne generiše, ostale dve rade normalno (ostala dva naslova i dalje nastaju).
  it("Korak 10f-4 (ispravka): isključeno 'rokoviSedamDana' - generator PRESKAČE samo 'sedam_dana', 'tri_dana'/'na_dan' i dalje rade", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 10");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);
    const danPre = (n: number) => {
      const d = new Date(rok);
      d.setDate(d.getDate() - n);
      return d;
    };

    await prisma.notificationSettings.upsert({
      where: { userId: korisnik.id },
      create: { userId: korisnik.id, rokoviSedamDana: false },
      update: { rokoviSedamDana: false },
    });

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(7));
    expect((await ucitajObavestenjaZaZvonce(korisnik.id, danPre(7))).obavestenja).toHaveLength(0);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(3));
    let { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, danPre(3));
    expect(obavestenja.map((o) => o.naslov)).toEqual(["Rok za akontaciju je za 3 dana"]);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    ({ obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, rok));
    expect(obavestenja.map((o) => o.naslov).sort()).toEqual(
      ["Rok za akontaciju je danas", "Rok za akontaciju je za 3 dana"].sort(),
    );
  });

  it("Korak 10f-4 (ispravka): isključeno 'rokoviTriDana' - generator preskače samo 'tri_dana'", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 11");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);
    const danPre = (n: number) => {
      const d = new Date(rok);
      d.setDate(d.getDate() - n);
      return d;
    };

    await prisma.notificationSettings.upsert({
      where: { userId: korisnik.id },
      create: { userId: korisnik.id, rokoviTriDana: false },
      update: { rokoviTriDana: false },
    });

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(3));
    expect((await ucitajObavestenjaZaZvonce(korisnik.id, danPre(3))).obavestenja).toHaveLength(0);

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(7));
    const { obavestenja } = await ucitajObavestenjaZaZvonce(korisnik.id, danPre(7));
    expect(obavestenja.map((o) => o.naslov)).toEqual(["Rok za akontaciju je za 7 dana"]);
  });

  it("Korak 10f-4 (ispravka): isključeno 'rokoviNaDan' - generator preskače samo 'na_dan'", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 12");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await prisma.notificationSettings.upsert({
      where: { userId: korisnik.id },
      create: { userId: korisnik.id, rokoviNaDan: false },
      update: { rokoviNaDan: false },
    });

    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);
    expect((await ucitajObavestenjaZaZvonce(korisnik.id, rok)).obavestenja).toHaveLength(0);
  });

  it("Korak 10f-4 (ispravka): sva tri polja po ponudi isključena - generator ne pravi NIJEDAN od tri podsetnika, nijedan dan", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Zvonce Firma 13");
    await sacuvajRucniUnosPoreza(korisnik.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);
    const danPre = (n: number) => {
      const d = new Date(rok);
      d.setDate(d.getDate() - n);
      return d;
    };

    await prisma.notificationSettings.upsert({
      where: { userId: korisnik.id },
      create: { userId: korisnik.id, rokoviSedamDana: false, rokoviTriDana: false, rokoviNaDan: false },
      update: { rokoviSedamDana: false, rokoviTriDana: false, rokoviNaDan: false },
    });

    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(7));
    await azurirajPodsetnikeZaKorisnika(korisnik.id, danPre(3));
    await azurirajPodsetnikeZaKorisnika(korisnik.id, rok);

    expect((await ucitajObavestenjaZaZvonce(korisnik.id, rok)).obavestenja).toHaveLength(0);
  });
});

describe("izolacija po firmi", () => {
  it("azurirajPodsetnikeZaKorisnika za firmu A ne pravi red za firmu B", async () => {
    const { korisnik: korisnikA } = await napraviKorisnikaSaFirmom("Zvonce Izolacija A1");
    const { biznis: biznisB } = await napraviKorisnikaSaFirmom("Zvonce Izolacija B1");
    await sacuvajRucniUnosPoreza(korisnikA.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    // Firma B nema rešenje (ne otvara se njena panel/generator) - čisto provera da A ništa ne upiše kod B.
    await azurirajPodsetnikeZaKorisnika(korisnikA.id, rok);
    const kodB = await prisma.notification.count({ where: { businessId: biznisB.id } });
    expect(kodB).toBe(0);
  });

  it("'označi sve kao pročitano' menja samo obaveštenja firme koja je pozvala akciju", async () => {
    const { korisnik: korisnikA } = await napraviKorisnikaSaFirmom("Zvonce Izolacija A2");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Zvonce Izolacija B2");
    await sacuvajRucniUnosPoreza(korisnikA.id, TEST_GODINA, IZNOSI);
    await sacuvajRucniUnosPoreza(korisnikB.id, TEST_GODINA, IZNOSI);
    const rok = rokPoreza(`${TEST_GODINA}-01`);

    await azurirajPodsetnikeZaKorisnika(korisnikA.id, rok);
    await azurirajPodsetnikeZaKorisnika(korisnikB.id, rok);
    await oznaciSveKaoProcitano(korisnikA.id);

    const zaA = await ucitajObavestenjaZaZvonce(korisnikA.id, rok);
    const zaB = await ucitajObavestenjaZaZvonce(korisnikB.id, rok);
    expect(zaA.obavestenja[0].procitano).toBe(true);
    expect(zaA.imaNeprocitanih).toBe(false);
    expect(zaB.obavestenja[0].procitano).toBe(false);
    expect(zaB.imaNeprocitanih).toBe(true);
  });
});

describe("azurirajUplataPodsetnike (zadatak 'Prihod na čekanju', tačka 3)", () => {
  async function napraviFakturuSaPrihodomNaCekanju(biznisId: string, dueDays: number, issueDate: Date) {
    const klijent = await prisma.client.create({
      data: { businessId: biznisId, name: "Bluebird GmbH", address: "" },
    });
    const faktura = await prisma.invoice.create({
      data: {
        businessId: biznisId,
        clientId: klijent.id,
        number: "25/26-15",
        currency: "EUR",
        issueDate,
        dueDays,
        status: "poslata",
        sentAt: issueDate,
      },
    });
    const prihod = await prisma.income.create({
      data: {
        businessId: biznisId,
        invoiceId: faktura.id,
        date: issueDate,
        currency: "EUR",
        amount: 240_000,
        kind: "devizni",
        source: "rucno",
        status: "na_cekanju",
      },
    });
    return { klijent, faktura, prihod };
  }

  it("rok stigao (danas) - pravi tačno jedno obaveštenje tip='uplata'", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Na čekanju Zvonce 1");
    const danas = new Date("2026-06-15T00:00:00.000Z");
    await napraviFakturuSaPrihodomNaCekanju(biznis.id, 7, new Date("2026-06-08T00:00:00.000Z"));

    await azurirajUplataPodsetnike(korisnik.id, danas);

    const notifikacije = await prisma.notification.findMany({ where: { businessId: biznis.id, tip: "uplata" } });
    expect(notifikacije).toHaveLength(1);
    expect(notifikacije[0].naslov).toBe("Da li je stigla uplata?");
    expect(notifikacije[0].akcijaNaziv).toBe("Potvrdi");
  });

  it("rok nije stigao - ne pravi obaveštenje", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Na čekanju Zvonce 2");
    const danas = new Date("2026-06-01T00:00:00.000Z");
    await napraviFakturuSaPrihodomNaCekanju(biznis.id, 30, new Date("2026-06-01T00:00:00.000Z"));

    await azurirajUplataPodsetnike(korisnik.id, danas);

    const notifikacije = await prisma.notification.findMany({ where: { businessId: biznis.id, tip: "uplata" } });
    expect(notifikacije).toHaveLength(0);
  });

  it("poziv dva puta je idempotentan - ne pravi duplikat (unique businessId+obavezaKljuc+vrstaPodsetnika)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Na čekanju Zvonce 3");
    const danas = new Date("2026-06-15T00:00:00.000Z");
    await napraviFakturuSaPrihodomNaCekanju(biznis.id, 7, new Date("2026-06-08T00:00:00.000Z"));

    await azurirajUplataPodsetnike(korisnik.id, danas);
    await azurirajUplataPodsetnike(korisnik.id, danas);

    const notifikacije = await prisma.notification.findMany({ where: { businessId: biznis.id, tip: "uplata" } });
    expect(notifikacije).toHaveLength(1);
  });

  it("ucitajObavestenjaZaZvonce: kad se prihod potvrdi (status->potvrdjen), akcija nestaje ali obaveštenje ostaje u istoriji", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Na čekanju Zvonce 4");
    const danas = new Date("2026-06-15T00:00:00.000Z");
    const { prihod } = await napraviFakturuSaPrihodomNaCekanju(biznis.id, 7, new Date("2026-06-08T00:00:00.000Z"));

    const pre = await ucitajObavestenjaZaZvonce(korisnik.id, danas);
    const redPre = pre.obavestenja.find((o) => o.naslov === "Da li je stigla uplata?");
    expect(redPre?.akcija).toEqual({ naziv: "Potvrdi", incomeId: prihod.id });

    await prisma.income.update({ where: { id: prihod.id }, data: { status: "potvrdjen", date: danas } });

    const posle = await ucitajObavestenjaZaZvonce(korisnik.id, danas);
    const redPosle = posle.obavestenja.find((o) => o.naslov === "Da li je stigla uplata?");
    expect(redPosle).toBeDefined(); // obaveštenje samo ostaje u istoriji.
    expect(redPosle?.akcija).toBeNull(); // ali dugme nestaje.
  });
});
