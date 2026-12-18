// Korak 9i-2 ("Prodaj devize", Mb27-30, zadatak tačka 3) - integracioni testovi za prodaja-deviza-db.ts
// (aik_test, isti princip kao obrasci-banke-slanje.test.ts). Pokriva: firma bez deviznog/dinarskog računa,
// predlog adrese iz poslednjeg deviznog priliva te banke, EUR/USD računi (popunjava se račun/valuta
// izabranog), i da upisiSamostalnuProdaju upisuje FxProdaja (izvor "samostalno") i pamti adresu za
// sledeći put.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { addAccount } from "./bank-accounts";
import { ucitajPodatkeZaProdajuDeviza, upisiSamostalnuProdaju } from "./prodaja-deviza-db";

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

const napravljeniKorisnici: string[] = [];

afterAll(async () => {
  if (napravljeniKorisnici.length > 0) await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

async function napraviFirmu(naziv: string) {
  const email = `test-${randomUUID()}@primer.rs`;
  const korisnik = await prisma.user.create({ data: { id: randomUUID(), name: "Test korisnik", email } });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test Vlasnik",
    name: naziv,
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  return { korisnik, biznis };
}

async function napraviDevizniPrilivMejl(businessId: string, podaci: { senderName: string; currency: string; replyTo: string }) {
  return prisma.bankEmail.create({
    data: {
      businessId,
      senderName: podaci.senderName,
      senderEmail: `obavestenja@${podaci.senderName.toLowerCase().replace(/\s+/g, "")}.rs`,
      replyTo: podaci.replyTo,
      subject: "Obaveštenje o prilivu",
      body: "",
      receivedAt: new Date(),
      kind: "priliv",
      amount: 100_000,
      currency: podaci.currency,
      status: "ceka_odobrenje",
    },
  });
}

describe("ucitajPodatkeZaProdajuDeviza", () => {
  it("firma bez ijednog deviznog računa - ok:false, nema_deviznog_racuna", async () => {
    const { korisnik } = await napraviFirmu("Prodaja Bez Deviznog DOO");
    const rezultat = await ucitajPodatkeZaProdajuDeviza(korisnik.id);
    expect(rezultat).toEqual({ ok: false, razlog: "nema_deviznog_racuna" });
  });

  it("firma ima devizni račun ali nema nijedan dinarski - ok:false, nema_dinarskog_racuna", async () => {
    const { korisnik } = await napraviFirmu("Prodaja Bez Dinarskog DOO");
    await addAccount(korisnik.id, {
      type: "devizni",
      currency: "EUR",
      bank: "Test Banka",
      iban: "RS35123456789012340001",
      swift: "TESTRS22",
      isDefault: true,
    });
    const rezultat = await ucitajPodatkeZaProdajuDeviza(korisnik.id);
    expect(rezultat).toEqual({ ok: false, razlog: "nema_dinarskog_racuna" });
  });

  it("EUR i USD računi - svaki predlaže adresu iz poslednjeg deviznog priliva SVOJE banke, ne tuđe", async () => {
    const { korisnik, biznis } = await napraviFirmu("Prodaja Dve Banke DOO");
    await addAccount(korisnik.id, {
      type: "devizni",
      currency: "EUR",
      bank: "Erste Bank",
      iban: "RS35123456789012340002",
      swift: "TESTRS22",
      isDefault: true,
    });
    await addAccount(korisnik.id, {
      type: "devizni",
      currency: "USD",
      bank: "Raiffeisen Banka",
      iban: "RS35123456789012340003",
      swift: "TESTRS33",
      isDefault: false,
    });
    await addAccount(korisnik.id, { type: "RSD", currency: "RSD", bank: "Erste Bank", number: "160000001234567890", isDefault: true });

    const rsdRacun = await addAccount(korisnik.id, {
      type: "RSD",
      currency: "RSD",
      bank: "Erste Bank",
      number: "160000001234567890",
      isDefault: true,
    });

    await napraviDevizniPrilivMejl(biznis.id, { senderName: "Erste Bank", currency: "EUR", replyTo: "devizniprilivi@erstebank.rs" });
    await napraviDevizniPrilivMejl(biznis.id, { senderName: "Raiffeisen Banka", currency: "USD", replyTo: "fx@raiffeisenbank.rs" });

    const rezultat = await ucitajPodatkeZaProdajuDeviza(korisnik.id);
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const eur = rezultat.devizniRacuni.find((r) => r.currency === "EUR");
    const usd = rezultat.devizniRacuni.find((r) => r.currency === "USD");
    expect(eur?.predlozenaAdresa).toBe("devizniprilivi@erstebank.rs");
    expect(usd?.predlozenaAdresa).toBe("fx@raiffeisenbank.rs");
    // Tekući račun je uvek podrazumevani dinarski (zadatak tačka 2) - isti broj kao u bazi, bilo kako
    // normalizujDinarskiRacun ga formatirao pri upisu (nije ovde predmet testa).
    expect(rezultat.tekuciRacunBroj).toBe(rsdRacun.number);
  });

  it("devizni račun banke koja NIKAD nije slala mejl i nema zapamćenu adresu - predlozenaAdresa je prazan string (Mb29)", async () => {
    const { korisnik } = await napraviFirmu("Prodaja Nepoznata Banka DOO");
    await addAccount(korisnik.id, {
      type: "devizni",
      currency: "EUR",
      bank: "Banka Koja Nikad Nije Pisala",
      iban: "RS35123456789012340004",
      swift: "TESTRS22",
      isDefault: true,
    });
    await addAccount(korisnik.id, { type: "RSD", currency: "RSD", bank: "Test Banka", number: "160000001234567891", isDefault: true });

    const rezultat = await ucitajPodatkeZaProdajuDeviza(korisnik.id);
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.devizniRacuni[0].predlozenaAdresa).toBe("");
  });
});

describe("upisiSamostalnuProdaju", () => {
  it("upisuje FxProdaja (izvor 'samostalno') i pamti adresu na računu za sledeći put", async () => {
    const { korisnik, biznis } = await napraviFirmu("Prodaja Upis DOO");
    const racun = await addAccount(korisnik.id, {
      type: "devizni",
      currency: "EUR",
      bank: "Banka Koja Nikad Nije Pisala",
      iban: "RS35123456789012340005",
      swift: "TESTRS22",
      isDefault: true,
    });
    await addAccount(korisnik.id, { type: "RSD", currency: "RSD", bank: "Test Banka", number: "160000001234567892", isDefault: true });

    const sada = new Date();
    const upis = await upisiSamostalnuProdaju(korisnik.id, {
      bankAccountId: racun.id,
      iznos: 50_000,
      valuta: "EUR",
      adresa: "upisana@banka.rs",
      sada,
    });
    expect(upis.ok).toBe(true);

    const fxProdaja = await prisma.fxProdaja.findFirst({ where: { businessId: biznis.id } });
    expect(fxProdaja?.izvor).toBe("samostalno");
    expect(fxProdaja?.bankAccountId).toBe(racun.id);
    expect(fxProdaja?.iznos).toBe(50_000);
    expect(fxProdaja?.valuta).toBe("EUR");
    expect(fxProdaja?.adresa).toBe("upisana@banka.rs");

    const azuriranRacun = await prisma.bankAccount.findUniqueOrThrow({ where: { id: racun.id } });
    expect(azuriranRacun.zapamcenaAdresaZaProdajuDeviza).toBe("upisana@banka.rs");

    // Sledeći put (ista banka, nikad nije slala mejl) - predlozenaAdresa sad koristi ZAPAMĆENU vrednost.
    const sledeciPut = await ucitajPodatkeZaProdajuDeviza(korisnik.id);
    expect(sledeciPut.ok).toBe(true);
    if (!sledeciPut.ok) return;
    expect(sledeciPut.devizniRacuni[0].predlozenaAdresa).toBe("upisana@banka.rs");
  });
});
