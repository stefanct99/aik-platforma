import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { izvrsi } from "./mejlovi-banke";
import { naGlavnuJedinicu } from "./tipovi";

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

function napraviMejl(
  businessId: string,
  opcije: { posiljaocNaziv?: string; subject?: string; amount?: number; currency?: string; status?: string; receivedAt: Date; body?: string },
) {
  return prisma.bankEmail.create({
    data: {
      businessId,
      senderName: "Erste Bank",
      senderEmail: "obavestenja@erstebank.rs",
      posiljaocNaziv: opcije.posiljaocNaziv ?? null,
      subject: opcije.subject ?? "Obaveštenje o prilivu",
      // Namerno sadrži tekst koji LIČI na broj računa/IBAN - test "bez punih brojeva računa" dole proverava
      // da ovo polje (body) NIKAD ne izađe iz alata, bez obzira šta sadrži.
      body: opcije.body ?? "Uplata na račun RS35123456789012345678, IBAN RS35123456789012345678.",
      receivedAt: opcije.receivedAt,
      kind: "priliv",
      amount: opcije.amount ?? 100_000,
      currency: opcije.currency ?? "EUR",
      status: opcije.status ?? "ceka_odobrenje",
      replyTo: "devizni.dokumenta@erstebank.rs",
    },
  });
}

afterAll(async () => {
  await prisma.bankEmail.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("mejlovi_banke", () => {
  it("vraća mejlove najnovije prvo, kompaktna polja", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma 1");
    await napraviMejl(biznis.id, { posiljaocNaziv: "Acme Inc.", receivedAt: new Date("2026-01-10"), amount: 50_000 });
    await napraviMejl(biznis.id, { posiljaocNaziv: "Druga Firma", receivedAt: new Date("2026-02-10"), amount: 70_000 });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { mejlovi: { posiljalac: string; iznos: number }[] };
    expect(podaci.mejlovi.map((m) => m.posiljalac)).toEqual(["Druga Firma", "Acme Inc."]);
  });

  it("vraća iznos u glavnoj jedinici valute, ne u parama/centima", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma Konverzija");
    await napraviMejl(biznis.id, { receivedAt: new Date("2026-01-10"), amount: 85_000 });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { mejlovi: { iznos: number | null }[] };
    expect(podaci.mejlovi[0].iznos).toBe(naGlavnuJedinicu(85_000));
    expect(podaci.mejlovi[0].iznos).toBe(850);
  });

  it("NIKAD ne vraća sadržaj mejla (body) ni brojeve računa/IBAN", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma 2");
    await napraviMejl(biznis.id, { receivedAt: new Date("2026-01-10") });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const tekstIzlaza = JSON.stringify(rezultat.podaci);
    expect(tekstIzlaza).not.toContain("RS35123456789012345678");
    expect(tekstIzlaza).not.toContain("Uplata na račun");
    expect(tekstIzlaza).not.toMatch(/\bbody\b/i);
  });

  it("naslov sa izmišljenim brojem računa/IBAN-om izlazi maskiran", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma 3");
    await napraviMejl(biznis.id, {
      subject: "Priliv na račun 160-0000000000000-00",
      receivedAt: new Date("2026-01-10"),
    });
    await napraviMejl(biznis.id, {
      subject: "IBAN RS35123456789012345678 verifikovan",
      receivedAt: new Date("2026-01-11"),
    });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { mejlovi: { naslov: string }[] };
    expect(podaci.mejlovi.map((m) => m.naslov)).toEqual([
      "IBAN [sakriveno] verifikovan",
      "Priliv na račun [sakriveno]",
    ]);
  });

  it("dugačak naslov (200+ karaktera) biva isečen na 120, kratak iznos ostaje, novi redovi nestaju", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma 4");
    await napraviMejl(biznis.id, {
      subject: `Obaveštenje o prilivu 150000 din\ni drugi red${"x".repeat(200)}`,
      receivedAt: new Date("2026-01-10"),
    });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { mejlovi: { naslov: string }[] };
    const [naslov] = podaci.mejlovi.map((m) => m.naslov);
    expect(naslov.length).toBe(120);
    expect(naslov).toContain("150000 din");
    expect(naslov).not.toContain("\n");
  });

  it("izolacija - ne vidi mejlove druge firme", async () => {
    const { biznis: biznisA } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Mejlovi Alat Firma B");
    await napraviMejl(biznisA.id, { receivedAt: new Date("2026-01-10") });

    const rezultat = await izvrsi({}, { userId: korisnikB.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { mejlovi: unknown[] }).mejlovi).toHaveLength(0);
  });
});
