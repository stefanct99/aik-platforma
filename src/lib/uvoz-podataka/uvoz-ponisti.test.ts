// Integracioni testovi (aik_test, isti obrazac kao uvoz-db.test.ts) - "dirano" matrica (tačka 4 zadatka
// "Poništavanje uvoza podataka"): proveravaju TAČNO one puteve koji upisuju `dirano` (markInvoicePaid,
// voidInvoice, updateInvoiceWithItems, promeniBrojFakture, sendReminder, resendInvoice iz invoices.ts;
// ispraviPrihod iz prihodi-db.ts; updateRecurringInvoice/postaviStatusPonavljajuce iz
// recurring-invoices.ts), zavisnost faktura<->uplata, idempotentnost (dupli poziv/Promise.all), IDOR
// (tuđi batch), dry-run (bez izmene), rollback, i tekst (ispravna množina/izostavljene nule).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { markInvoicePaid, voidInvoice, updateInvoiceWithItems, promeniBrojFakture, sendReminder, resendInvoice } from "../invoices";
import { ispraviPrihod } from "../prihodi-db";
import { updateRecurringInvoice, postaviStatusPonavljajuce } from "../recurring-invoices";
import { izracunajPausalniLimit } from "../pausalni-limit";
import { getPrihodiZaKorisnika } from "../prihodi-db";
import {
  pregledajPonistavanjeUvoza,
  izvrsiPonistavanjeUvoza,
  ucitajKarticuUvozaPodataka,
  porukaUvozOd,
  porukaObrisano,
  porukaOstalo,
} from "./uvoz-ponisti";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviFirmu() {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: "Poništi Uvoz Test Firma",
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  return { ...biznis, userId: korisnik.id };
}

async function napraviKlijenta(businessId: string, naziv = "Test klijent") {
  return prisma.client.create({ data: { businessId, name: naziv, address: "Test adresa 1" } });
}

async function napraviZavrsenUvoz(businessId: string, brojFajlova = 1) {
  const batch = await prisma.importBatch.create({
    data: { businessId, status: "zavrsen", committedAt: new Date("2026-12-22T10:00:00.000Z") },
  });
  for (let i = 0; i < brojFajlova; i++) {
    await prisma.importFile.create({
      data: { importBatchId: batch.id, fileName: `fajl-${i}.xlsx`, sizeBytes: 100, status: "procitano" },
    });
  }
  return batch;
}

async function napraviUvezenuFakturu(
  businessId: string,
  clientId: string,
  importBatchId: string,
  opcije: { placena?: boolean } = {},
) {
  const sad = new Date("2026-12-20T00:00:00.000Z");
  return prisma.invoice.create({
    data: {
      businessId,
      clientId,
      number: `${randomUUID().slice(0, 6)}/26-12`,
      currency: "RSD",
      issueDate: sad,
      dueDays: 15,
      status: opcije.placena ? "placena" : "poslata",
      sentAt: sad,
      paidDate: opcije.placena ? sad : null,
      importBatchId,
      items: { create: [{ desc: "Uvezena faktura", qty: 1, price: 100000 }] },
      events: { create: opcije.placena ? [{ tip: "napravljena", datum: sad }, { tip: "poslata", datum: sad }, { tip: "placena", datum: sad }] : [{ tip: "napravljena", datum: sad }, { tip: "poslata", datum: sad }] },
    },
  });
}

async function napraviUvezenuUplatu(
  businessId: string,
  importBatchId: string,
  opcije: { invoiceId?: string | null } = {},
) {
  return prisma.income.create({
    data: {
      businessId,
      invoiceId: opcije.invoiceId ?? null,
      date: new Date("2026-12-20T00:00:00.000Z"),
      currency: "RSD",
      amount: 100000,
      amountRsd: 100000,
      source: "rucno",
      kind: "dinarski",
      importBatchId,
    },
  });
}

async function napravuUvezenuPonavljajucu(businessId: string, clientId: string, importBatchId: string) {
  return prisma.recurringInvoice.create({
    data: {
      businessId,
      clientId,
      amount: 100000,
      dayOfMonth: 20,
      startDate: new Date("2026-12-20T00:00:00.000Z"),
      mode: "ask",
      status: "pauzirana",
      nextDate: new Date("2027-01-20T00:00:00.000Z"),
      importBatchId,
    },
  });
}

afterAll(async () => {
  await prisma.recurringInvoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoiceEvent.deleteMany({ where: { invoice: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.importFile.deleteMany({ where: { importBatch: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.importBatch.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("uvoz-ponisti - ništa dirano", () => {
  it("briše sve (fakture, uplate, ponavljajuće) i poništava batch kad ništa nije dirano posle uvoza", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id, 2);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id, { placena: true });
    await napraviUvezenuUplatu(biznis.id, batch.id, { invoiceId: faktura.id });
    await napraviUvezenuUplatu(biznis.id, batch.id); // "bez fakture"
    await napravuUvezenuPonavljajucu(biznis.id, klijent.id, batch.id);

    const kartica = await ucitajKarticuUvozaPodataka(biznis.userId);
    expect(kartica).not.toBeNull();
    expect(kartica!.upisano).toEqual({ fakture: 1, uplate: 2, ponavljajuce: 1 });
    expect(porukaUvozOd(kartica!.datumZavrsetka, kartica!.brojFajlova)).toBe(
      "Uvoz od 22. decembra 2026. iz 2 fajla",
    );

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled).toEqual({
      ok: true,
      vecPonisteno: false,
      datumZavrsetka: batch.committedAt,
      biceObrisano: { fakture: 1, uplate: 2, ponavljajuce: 1 },
      ostaje: [],
    });

    const rezultat = await izvrsiPonistavanjeUvoza(biznis.userId, batch.id);
    expect(rezultat).toEqual({
      ok: true,
      vecPonisteno: false,
      obrisano: { fakture: 1, uplate: 2, ponavljajuce: 1 },
      ostaloBrojStavki: { fakture: 0, uplate: 0, ponavljajuce: 0 },
    });
    if (rezultat.ok && !rezultat.vecPonisteno) {
      expect(porukaObrisano(rezultat.obrisano)).toBe("Obrisano: 1 faktura, 2 uplate i 1 ponavljajuća faktura.");
      expect(porukaOstalo(rezultat.ostaloBrojStavki)).toBeNull();
    }

    const batchPosle = await prisma.importBatch.findUniqueOrThrow({ where: { id: batch.id } });
    expect(batchPosle.status).toBe("ponisten");
    expect(batchPosle.revertedAt).not.toBeNull();
    expect(batchPosle.revertedByUserId).toBe(biznis.userId);

    expect(await prisma.invoice.count({ where: { importBatchId: batch.id } })).toBe(0);
    expect(await prisma.income.count({ where: { importBatchId: batch.id } })).toBe(0);
    expect(await prisma.recurringInvoice.count({ where: { importBatchId: batch.id } })).toBe(0);

    // Kartica nestaje posle poništaja (batch više nije "zavrsen").
    expect(await ucitajKarticuUvozaPodataka(biznis.userId)).toBeNull();
  });

  it("dry-run (pregled) ne menja bazu", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id);

    await pregledajPonistavanjeUvoza(biznis.userId, batch.id);

    const batchPosle = await prisma.importBatch.findUniqueOrThrow({ where: { id: batch.id } });
    expect(batchPosle.status).toBe("zavrsen");
    expect(await prisma.invoice.count({ where: { importBatchId: batch.id } })).toBe(1);
  });
});

describe("uvoz-ponisti - matrica dirano (faktura)", () => {
  it("markInvoicePaid posle uvoza - faktura i njena 'mejl banke' uplata NE mogu da nastanu (status već placena) - testira 'poslata' uvezenu fakturu", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id, { placena: false });

    const r = await markInvoicePaid(biznis.userId, faktura.id, new Date("2026-12-23T00:00:00.000Z"));
    expect(r.ok).toBe(true);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.biceObrisano).toEqual({ fakture: 0, uplate: 0, ponavljajuce: 0 });
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Faktura označena kao plaćena", broj: 1 }]);

    const rezultat = await izvrsiPonistavanjeUvoza(biznis.userId, batch.id);
    expect(rezultat.ok && !rezultat.vecPonisteno && rezultat.obrisano).toEqual({ fakture: 0, uplate: 0, ponavljajuce: 0 });
    expect(rezultat.ok && !rezultat.vecPonisteno && rezultat.ostaloBrojStavki).toEqual({ fakture: 1, uplate: 0, ponavljajuce: 0 });

    const fakturaPosle = await prisma.invoice.findUniqueOrThrow({ where: { id: faktura.id } });
    expect(fakturaPosle.status).toBe("placena"); // nije obrisana.
  });

  it("voidInvoice (storniranje) čuva fakturu", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id);

    await voidInvoice(biznis.userId, faktura.id, false);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Faktura stornirana", broj: 1 }]);
  });

  it("updateInvoiceWithItems (izmena stavki) čuva fakturu", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const drugiKlijent = await napraviKlijenta(biznis.id, "Drugi klijent");
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id);

    const r = await updateInvoiceWithItems(biznis.userId, faktura.id, {
      clientId: drugiKlijent.id,
      currency: "RSD",
      lang: "sr",
      dueDays: 15,
      items: [{ desc: "Izmenjena stavka", qty: 1, price: 50000 }],
    });
    expect(r.ok).toBe(true);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Faktura izmenjena", broj: 1 }]);
  });

  it("promeniBrojFakture čuva fakturu", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id);

    const r = await promeniBrojFakture(biznis.userId, faktura.id, "5/26-12");
    expect(r.ok).toBe(true);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Broj fakture promenjen", broj: 1 }]);
  });

  it("sendReminder (podsetnik) čuva fakturu iako ne menja status", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id);

    await sendReminder(biznis.userId, faktura.id);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Poslat podsetnik za fakturu", broj: 1 }]);
  });

  it("resendInvoice ('Pošalji ponovo') čuva fakturu I NJENU uplatu (zavisnost)", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id, "Klijent sa mejlom");
    await prisma.client.update({ where: { id: klijent.id }, data: { billingEmail: "klijent@primer.rs" } });
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id, { placena: true });
    await napraviUvezenuUplatu(biznis.id, batch.id, { invoiceId: faktura.id });

    const r = await resendInvoice(biznis.userId, faktura.id);
    expect(r.ok).toBe(true);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno).toBe(true);
    const ostaje = pregled.ok && !pregled.vecPonisteno ? pregled.ostaje : [];
    // Faktura je dirana direktno; uplata ostaje SAMO zato što faktura ostaje (zavisnost, odvojen razlog).
    expect(ostaje.sort((a, b) => a.razlog.localeCompare(b.razlog))).toEqual(
      [
        { razlog: "Faktura ponovo poslata", broj: 1 },
        { razlog: "Uplata je deo fakture koju si menjao", broj: 1 },
      ].sort((a, b) => a.razlog.localeCompare(b.razlog)),
    );
  });
});

describe("uvoz-ponisti - matrica dirano (uplata)", () => {
  it("ispraviPrihod (ručna ispravka kursa) čuva uplatu BEZ fakture", async () => {
    const biznis = await napraviFirmu();
    const batch = await napraviZavrsenUvoz(biznis.id);
    const uplata = await prisma.income.create({
      data: {
        businessId: biznis.id,
        date: new Date("2026-12-20T00:00:00.000Z"),
        currency: "EUR",
        amount: 1000,
        rate: null,
        amountRsd: null,
        source: "rucno",
        kind: "devizni",
        importBatchId: batch.id,
      },
    });

    const r = await ispraviPrihod(biznis.userId, uplata.id, { kurs: 117.5, opis: "Ispravljeno ručno" });
    expect(r.ok).toBe(true);

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Uplata ručno ispravljena", broj: 1 }]);
  });

  it("automatsko popunjavanje kursa (deo SAMOG uvoza) NE dira - uplata ostaje brisiva", async () => {
    const biznis = await napraviFirmu();
    const batch = await napraviZavrsenUvoz(biznis.id);
    await prisma.income.create({
      data: {
        businessId: biznis.id,
        date: new Date("2026-12-20T00:00:00.000Z"),
        currency: "EUR",
        amount: 1000,
        rate: 117.5, // uvoz (popuniKurseveKojiNedostaju) ga je VEĆ popunio, bez dirano.
        amountRsd: 117500,
        source: "rucno",
        kind: "devizni",
        importBatchId: batch.id,
      },
    });

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.biceObrisano).toEqual({ fakture: 0, uplate: 1, ponavljajuce: 0 });
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([]);
  });
});

describe("uvoz-ponisti - matrica dirano (ponavljajuća faktura)", () => {
  it("aktiviranje čuva predlog", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const ponavljajuca = await napravuUvezenuPonavljajucu(biznis.id, klijent.id, batch.id);

    await postaviStatusPonavljajuce(biznis.userId, ponavljajuca.id, "aktivna");

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Ponavljajuća faktura aktivirana", broj: 1 }]);
  });

  it("aktiviranje pa ponovo pauziranje I DALJE čuva predlog (korisnik je interagovao)", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const ponavljajuca = await napravuUvezenuPonavljajucu(biznis.id, klijent.id, batch.id);

    await postaviStatusPonavljajuce(biznis.userId, ponavljajuca.id, "aktivna");
    await postaviStatusPonavljajuce(biznis.userId, ponavljajuca.id, "pauzirana");

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Ponavljajuća faktura ponovo pauzirana", broj: 1 }]);
  });

  it("izmena (Uredi) čuva predlog iako ostaje pauzirana", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const ponavljajuca = await napravuUvezenuPonavljajucu(biznis.id, klijent.id, batch.id);

    await updateRecurringInvoice(biznis.userId, ponavljajuca.id, {
      clientId: klijent.id,
      desc: "Izmenjen opis",
      amount: 200000,
      dayOfMonth: 20,
      startDate: new Date("2026-12-20T00:00:00.000Z"),
      endDate: null,
      mode: "ask",
    });

    const pregled = await pregledajPonistavanjeUvoza(biznis.userId, batch.id);
    expect(pregled.ok && !pregled.vecPonisteno && pregled.ostaje).toEqual([{ razlog: "Ponavljajuća faktura izmenjena", broj: 1 }]);
  });
});

describe("uvoz-ponisti - zaštita i trka", () => {
  it("tuđi batch (druga firma) - greška, ništa se ne menja", async () => {
    const biznisA = await napraviFirmu();
    const klijentA = await napraviKlijenta(biznisA.id);
    const batchA = await napraviZavrsenUvoz(biznisA.id);
    await napraviUvezenuFakturu(biznisA.id, klijentA.id, batchA.id);

    const biznisB = await napraviFirmu();

    const pregled = await pregledajPonistavanjeUvoza(biznisB.userId, batchA.id);
    expect(pregled).toEqual({ ok: false, razlog: "Uvoz ne postoji." });

    const rezultat = await izvrsiPonistavanjeUvoza(biznisB.userId, batchA.id);
    expect(rezultat).toEqual({ ok: false, razlog: "Uvoz ne postoji." });

    const batchAPosle = await prisma.importBatch.findUniqueOrThrow({ where: { id: batchA.id } });
    expect(batchAPosle.status).toBe("zavrsen"); // netaknuto.
    expect(await prisma.invoice.count({ where: { importBatchId: batchA.id } })).toBe(1);
  });

  it("dupli klik / dva paralelna zahteva (Promise.all) brišu TAČNO JEDNOM", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id);

    const [prvi, drugi] = await Promise.all([
      izvrsiPonistavanjeUvoza(biznis.userId, batch.id),
      izvrsiPonistavanjeUvoza(biznis.userId, batch.id),
    ]);

    const rezultati = [prvi, drugi];
    const stvarni = rezultati.filter((r) => r.ok && !r.vecPonisteno);
    const vecPonisteno = rezultati.filter((r) => r.ok && r.vecPonisteno);
    expect(stvarni).toHaveLength(1);
    expect(vecPonisteno).toHaveLength(1);
    expect((stvarni[0] as { obrisano: { fakture: number } }).obrisano.fakture).toBe(1);

    expect(await prisma.invoice.count({ where: { importBatchId: batch.id } })).toBe(0);

    // Treći (direktan) pokušaj posle - ne radi ništa, "već poništeno".
    const treci = await izvrsiPonistavanjeUvoza(biznis.userId, batch.id);
    expect(treci).toEqual({ ok: true, vecPonisteno: true });
  });

  it("greška usred transakcije (brisanje fakture pukne) vraća SVE na staro - uplata ostaje, batch ostaje 'zavrsen'", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id, { placena: true });
    await napraviUvezenuUplatu(biznis.id, batch.id, { invoiceId: faktura.id });

    const originalnaTransakcija = prisma.$transaction.bind(prisma);
    const spijun = vi
      .spyOn(prisma, "$transaction")
      .mockImplementationOnce(async (fn) => {
        return originalnaTransakcija(async (tx) => {
          // @ts-expect-error - namerno "kvarimo" JEDAN korak, posle uplata.deleteMany koji je VEĆ prošao.
          tx.invoice.deleteMany = async () => {
            throw new Error("simuliran pad");
          };
          return fn(tx);
        });
      });

    await expect(izvrsiPonistavanjeUvoza(biznis.userId, batch.id)).rejects.toThrow("simuliran pad");
    spijun.mockRestore();

    const batchPosle = await prisma.importBatch.findUniqueOrThrow({ where: { id: batch.id } });
    expect(batchPosle.status).toBe("zavrsen"); // updateMany na "ponisten" je TAKOĐE vraćen nazad.
    expect(await prisma.invoice.count({ where: { importBatchId: batch.id } })).toBe(1);
    expect(await prisma.income.count({ where: { importBatchId: batch.id } })).toBe(1); // nije obrisana ni ona.
  });
});

describe("uvoz-ponisti - limit pre/posle", () => {
  it("limit posle poništaja je IDENTIČAN limitu pre uvoza", async () => {
    const biznis = await napraviFirmu();
    const klijent = await napraviKlijenta(biznis.id);
    const danas = new Date("2026-12-25T00:00:00.000Z");

    // Postojeći prihod OD PRE uvoza (ostaje netaknut).
    await prisma.income.create({
      data: {
        businessId: biznis.id,
        date: new Date("2026-12-01T00:00:00.000Z"),
        currency: "RSD",
        amount: 500000,
        amountRsd: 500000,
        source: "rucno",
        kind: "dinarski",
      },
    });

    const limitPre = izracunajPausalniLimit(
      (await getPrihodiZaKorisnika(biznis.userId, danas)).map((u) => ({ datum: new Date(u.datumIso), iznosRsd: u.iznosRsd })),
      danas,
    );

    const batch = await napraviZavrsenUvoz(biznis.id);
    const faktura = await napraviUvezenuFakturu(biznis.id, klijent.id, batch.id, { placena: true });
    await napraviUvezenuUplatu(biznis.id, batch.id, { invoiceId: faktura.id });
    await napraviUvezenuUplatu(biznis.id, batch.id);

    await izvrsiPonistavanjeUvoza(biznis.userId, batch.id);

    const limitPosle = izracunajPausalniLimit(
      (await getPrihodiZaKorisnika(biznis.userId, danas)).map((u) => ({ datum: new Date(u.datumIso), iznosRsd: u.iznosRsd })),
      danas,
    );
    expect(limitPosle).toEqual(limitPre);
  });
});

describe("uvoz-ponisti - tekst (množina, izostavljene nule)", () => {
  it("porukaUvozOd - jednina fajla", () => {
    expect(porukaUvozOd(new Date("2026-12-22T00:00:00.000Z"), 1)).toBe("Uvoz od 22. decembra 2026. iz 1 fajla");
  });

  it("porukaObrisano - izostavlja kategorije sa 0", () => {
    expect(porukaObrisano({ fakture: 0, uplate: 2, ponavljajuce: 0 })).toBe("Obrisano: 2 uplate.");
    expect(porukaObrisano({ fakture: 0, uplate: 0, ponavljajuce: 0 })).toBe(
      "Ništa nije obrisano - sve je već bilo izmenjeno posle uvoza.",
    );
  });

  it("porukaOstalo - jednina/množina i null kad nema ničega", () => {
    expect(porukaOstalo({ fakture: 1, uplate: 0, ponavljajuce: 0 })).toBe(
      "1 faktura je ostala, jer si je menjao posle uvoza.",
    );
    expect(porukaOstalo({ fakture: 3, uplate: 2, ponavljajuce: 1 })).toBe(
      "3 fakture, 2 uplate i 1 ponavljajuća faktura su ostale, jer si ih menjao posle uvoza.",
    );
    expect(porukaOstalo({ fakture: 0, uplate: 0, ponavljajuce: 0 })).toBeNull();
  });
});
