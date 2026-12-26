import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { createInvoiceWithHistory } from "../invoices";
import { izvrsi } from "./fakture-lista";
import { MAKS_STAVKI_PO_ALATU, naGlavnuJedinicu } from "./tipovi";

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

async function napraviFakturu(
  businessId: string,
  opcije: { klijentIme?: string; status?: "nacrt" | "poslata" | "placena" | "stornirana"; izdata: Date; dueDays?: number; iznos?: number },
) {
  const klijent = await prisma.client.create({
    data: { businessId, name: opcije.klijentIme ?? "Test klijent", address: "Test adresa 1" },
  });
  return createInvoiceWithHistory(businessId, {
    clientId: klijent.id,
    currency: "RSD",
    lang: "sr",
    issueDate: opcije.izdata,
    dueDays: opcije.dueDays ?? 7,
    items: [{ desc: "Test", qty: 1, price: opcije.iznos ?? 100_000 }],
    status: opcije.status ?? "nacrt",
    sentAt: opcije.status === "poslata" || opcije.status === "placena" ? opcije.izdata : undefined,
    paidDate: opcije.status === "placena" ? opcije.izdata : undefined,
  });
}

afterAll(async () => {
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("fakture_lista", () => {
  it("vraća fakture najnovije prvo, sa brojem/klijentom/iznosom/valutom/datumima", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Fakture Alat Firma 1");
    await napraviFakturu(biznis.id, { izdata: new Date("2026-01-10"), klijentIme: "Prva" });
    await napraviFakturu(biznis.id, { izdata: new Date("2026-02-10"), klijentIme: "Druga" });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { fakture: { klijent: string; status: string }[] };
    expect(podaci.fakture.map((f) => f.klijent)).toEqual(["Druga", "Prva"]);
    expect(podaci.fakture[0].status).toBe("nacrt");
  });

  it("vraća iznos u glavnoj jedinici valute (dinari), ne u parama", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Fakture Alat Firma Konverzija");
    await napraviFakturu(biznis.id, { izdata: new Date("2026-01-10"), klijentIme: "Konverzija klijent", iznos: 850_00 });

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { fakture: { iznos: number }[] };
    expect(podaci.fakture[0].iznos).toBe(naGlavnuJedinicu(850_00));
    expect(podaci.fakture[0].iznos).toBe(850);
  });

  it("filter status='kasni' pronalazi poslatu fakturu posle roka (izvedeno, ne upisano polje)", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Fakture Alat Firma 2");
    await napraviFakturu(biznis.id, { izdata: new Date("2000-01-01"), dueDays: 7, status: "poslata", klijentIme: "Kasni klijent" });
    await napraviFakturu(biznis.id, { izdata: new Date("2026-01-01"), dueDays: 3650, status: "poslata", klijentIme: "Na vreme klijent" });

    const rezultat = await izvrsi({ status: "kasni" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { fakture: { klijent: string }[] };
    expect(podaci.fakture).toHaveLength(1);
    expect(podaci.fakture[0].klijent).toBe("Kasni klijent");
  });

  it("filter po klijentu i periodu izdavanja", async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Fakture Alat Firma 3");
    await napraviFakturu(biznis.id, { izdata: new Date("2026-01-10"), klijentIme: "Acme Doo" });
    await napraviFakturu(biznis.id, { izdata: new Date("2026-06-10"), klijentIme: "Acme Doo" });
    await napraviFakturu(biznis.id, { izdata: new Date("2026-01-11"), klijentIme: "Neko drugi" });

    const rezultat = await izvrsi({ klijent: "acme", od: "2026-01-01", do: "2026-03-01" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { fakture: { klijent: string; datum: string }[] };
    expect(podaci.fakture).toHaveLength(1);
    expect(podaci.fakture[0].datum).toBe("2026-01-10");
  });

  it(`seče na ${MAKS_STAVKI_PO_ALATU} stavki i vraća tačan ukupnoStavki`, async () => {
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Fakture Alat Firma 4");
    const brojFaktura = MAKS_STAVKI_PO_ALATU + 3;
    for (let i = 0; i < brojFaktura; i++) {
      await napraviFakturu(biznis.id, { izdata: new Date(2026, 0, i + 1) });
    }

    const rezultat = await izvrsi({}, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { fakture: unknown[]; ukupnoStavki: number };
    expect(podaci.fakture).toHaveLength(MAKS_STAVKI_PO_ALATU);
    expect(podaci.ukupnoStavki).toBe(brojFaktura);
  });

  it("izolacija - ne vidi fakture druge firme", async () => {
    const { biznis: biznisA } = await napraviKorisnikaSaFirmom("Fakture Alat Firma A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Fakture Alat Firma B");
    await napraviFakturu(biznisA.id, { izdata: new Date("2026-01-10") });

    const rezultat = await izvrsi({}, { userId: korisnikB.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { fakture: unknown[] }).fakture).toHaveLength(0);
  });

  it("neispravan 'status' vraća {ok:false}, ne baca", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Fakture Alat Firma Validacija");
    const rezultat = await izvrsi({ status: "nepostojeci" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(false);
  });
});
