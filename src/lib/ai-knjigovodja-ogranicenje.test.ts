import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { saveOnboardingStep1 } from "./business";
import {
  NAJVISE_PORUKA_DNEVNO,
  NAJVISE_PORUKA_U_10_MIN,
  proveriOgranicenjePoruka,
} from "./ai-knjigovodja-ogranicenje";
import { prisma } from "./prisma";

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmomIRazgovorom() {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: "Ogranicenje Test Firma",
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  const razgovor = await prisma.aiConversation.create({ data: { businessId: biznis.id, userId: korisnik.id } });
  return { korisnik, razgovor };
}

function napraviPorukaRedove(conversationId: string, broj: number, role: "user" | "assistant", createdAt: Date) {
  return prisma.aiMessage.createMany({
    data: Array.from({ length: broj }, () => ({
      conversationId,
      role,
      content: { type: "text", text: "x" },
      createdAt,
    })),
  });
}

afterAll(async () => {
  await prisma.aiConversation.deleteMany({ where: { userId: { in: napravljeniKorisnici } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("proveriOgranicenjePoruka", () => {
  it("dozvoljava kad je ispod oba limita", async () => {
    const { korisnik, razgovor } = await napraviKorisnikaSaFirmomIRazgovorom();
    await napraviPorukaRedove(razgovor.id, 5, "user", new Date());

    expect(await proveriOgranicenjePoruka(korisnik.id)).toEqual({ ok: true });
  });

  it("odbija kad je dostignut limit od 20 poruka u poslednjih 10 minuta", async () => {
    const { korisnik, razgovor } = await napraviKorisnikaSaFirmomIRazgovorom();
    await napraviPorukaRedove(razgovor.id, NAJVISE_PORUKA_U_10_MIN, "user", new Date());

    const rezultat = await proveriOgranicenjePoruka(korisnik.id);
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.poruka).toContain("10 minuta");
  });

  it("poruke starije od 10 minuta se NE računaju u taj limit", async () => {
    const { korisnik, razgovor } = await napraviKorisnikaSaFirmomIRazgovorom();
    await napraviPorukaRedove(razgovor.id, NAJVISE_PORUKA_U_10_MIN, "user", new Date(Date.now() - 11 * 60 * 1000));

    expect(await proveriOgranicenjePoruka(korisnik.id)).toEqual({ ok: true });
  });

  it("asistentove poruke se NE računaju ni u jedan limit", async () => {
    const { korisnik, razgovor } = await napraviKorisnikaSaFirmomIRazgovorom();
    await napraviPorukaRedove(razgovor.id, NAJVISE_PORUKA_U_10_MIN, "assistant", new Date());

    expect(await proveriOgranicenjePoruka(korisnik.id)).toEqual({ ok: true });
  });

  it("odbija kad je dostignut dnevni limit od 100 poruka (čak i van 10-minutnog prozora)", async () => {
    const { korisnik, razgovor } = await napraviKorisnikaSaFirmomIRazgovorom();
    await napraviPorukaRedove(razgovor.id, NAJVISE_PORUKA_DNEVNO, "user", new Date(Date.now() - 20 * 60 * 1000));

    const rezultat = await proveriOgranicenjePoruka(korisnik.id);
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.poruka).toContain("dnevni limit");
  });

  it("izolacija - poruke drugog korisnika se ne računaju", async () => {
    const { razgovor: razgovorA } = await napraviKorisnikaSaFirmomIRazgovorom();
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmomIRazgovorom();
    await napraviPorukaRedove(razgovorA.id, NAJVISE_PORUKA_DNEVNO, "user", new Date());

    expect(await proveriOgranicenjePoruka(korisnikB.id)).toEqual({ ok: true });
  });
});
