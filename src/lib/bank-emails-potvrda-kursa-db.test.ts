// Mejlovi banke, Korak "Mejlovi banke 7c" ("Potvrdi i upiši") - integracioni test (aik_test), isti obrazac
// kao bank-emails-odobri-db.test.ts: STVARNA baza, bez mock-a.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import { potvrdiKurs } from "./bank-emails-potvrda-kursa-db";

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

const napravljeniKorisnici: string[] = [];

async function napraviFirmu(naziv: string) {
  const email = `test-${randomUUID()}@primer.rs`;
  const korisnik = await prisma.user.create({ data: { id: randomUUID(), name: "Test korisnik", email } });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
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

afterAll(async () => {
  await prisma.bankEmail.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

async function napraviNalogZaProdaju(
  businessId: string,
  delimicno?: Partial<{ status: string; fxKurs: number | null; fxProdatoAmount: number | null }>,
) {
  return prisma.bankEmail.create({
    data: {
      businessId,
      senderName: "Erste Bank",
      senderEmail: "obavestenja@erstebank.rs",
      subject: "Priliv 2.400,00 EUR",
      body: "",
      receivedAt: new Date("2026-11-15T10:00:00.000Z"),
      kind: "priliv",
      amount: 240000,
      currency: "EUR",
      status: delimicno?.status ?? "poslato_banci",
      replyTo: "obavestenja@erstebank.rs",
      sentAt: new Date("2026-11-15T10:01:00.000Z"),
      staSamUradio: ["Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs."],
      istorija: [{ label: "Poslato banci", at: "2026-11-15T10:01:00.000Z" }],
      fxProdatoAmount: delimicno && "fxProdatoAmount" in delimicno ? delimicno.fxProdatoAmount : 240000,
      fxKurs: delimicno?.fxKurs ?? null,
    },
  });
}

describe("potvrdiKurs (DB, Korak 7c)", () => {
  it("atomski upisuje fxKurs/fxDobijenoRsd/fxKursZabelezenAt i dopisuje 'Kurs upisan' u Istoriju", async () => {
    const { korisnik, biznis } = await napraviFirmu("Potvrda Kursa DB 1");
    const nalog = await napraviNalogZaProdaju(biznis.id);

    const sada = new Date("2026-11-16T08:00:00.000Z");
    const rezultat = await potvrdiKurs(korisnik.id, nalog.id, { kurs: 117.2, dinariPara: 28128000, sada });
    expect(rezultat).toEqual({ ishod: "upisano" });

    const upisan = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalog.id } });
    expect(upisan.fxKurs).toBe(117.2);
    expect(upisan.fxDobijenoRsd).toBe(28128000);
    expect(upisan.fxKursZabelezenAt?.toISOString()).toBe(sada.toISOString());
    const istorija = upisan.istorija as { label: string; at: string }[];
    expect(istorija.find((s) => s.label === "Kurs upisan")?.at).toBe(sada.toISOString());
    expect(upisan.staSamUradio.at(-1)).toBe(
      "Banka je odgovorila. Upisao sam kurs 117,20 i 281.280,00 RSD koje si potvrdio.",
    );
  });

  it("dupli upis (drugi klik/tab): drugi poziv ne upisuje drugi događaj, vraća 'vec_upisano'", async () => {
    const { korisnik, biznis } = await napraviFirmu("Potvrda Kursa DB 2");
    const nalog = await napraviNalogZaProdaju(biznis.id);

    const prvi = await potvrdiKurs(korisnik.id, nalog.id, { kurs: 117.2, dinariPara: 28128000, sada: new Date() });
    expect(prvi).toEqual({ ishod: "upisano" });

    const drugi = await potvrdiKurs(korisnik.id, nalog.id, { kurs: 999, dinariPara: 999, sada: new Date() });
    expect(drugi).toEqual({ ishod: "vec_upisano" });

    const upisan = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalog.id } });
    // Drugi poziv NIJE promenio vrednosti upisane prvim pozivom.
    expect(upisan.fxKurs).toBe(117.2);
    expect(upisan.fxDobijenoRsd).toBe(28128000);
    const istorija = upisan.istorija as { label: string }[];
    expect(istorija.filter((s) => s.label === "Kurs upisan")).toHaveLength(1);
  });

  it("pogrešna firma (drugi korisnik ne može da potvrdi tuđ nalog)", async () => {
    const { biznis } = await napraviFirmu("Potvrda Kursa DB 3 Vlasnik");
    const { korisnik: drugiKorisnik } = await napraviFirmu("Potvrda Kursa DB 3 Napadac");
    const nalog = await napraviNalogZaProdaju(biznis.id);

    const rezultat = await potvrdiKurs(drugiKorisnik.id, nalog.id, { kurs: 117.2, dinariPara: 28128000, sada: new Date() });
    expect(rezultat).toEqual({ ishod: "nije_moguce" });

    const nepromenjen = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalog.id } });
    expect(nepromenjen.fxKurs).toBeNull();
  });

  it("kurs već upisan (pre poziva) - vraća 'vec_upisano', ne diže grešku", async () => {
    const { korisnik, biznis } = await napraviFirmu("Potvrda Kursa DB 4");
    const nalog = await napraviNalogZaProdaju(biznis.id, { fxKurs: 100 });

    const rezultat = await potvrdiKurs(korisnik.id, nalog.id, { kurs: 117.2, dinariPara: 28128000, sada: new Date() });
    expect(rezultat).toEqual({ ishod: "vec_upisano" });

    const nepromenjen = await prisma.bankEmail.findUniqueOrThrow({ where: { id: nalog.id } });
    expect(nepromenjen.fxKurs).toBe(100); // NIJE prepisano novom vrednošću.
  });

  it("nalog ne postoji - vraća 'nije_moguce'", async () => {
    const { korisnik } = await napraviFirmu("Potvrda Kursa DB 5");
    const rezultat = await potvrdiKurs(korisnik.id, "ne-postoji-id", { kurs: 117.2, dinariPara: 28128000, sada: new Date() });
    expect(rezultat).toEqual({ ishod: "nije_moguce" });
  });

  it("nalog bez fxProdatoAmount (dinarski priliv) - vraća 'nije_moguce'", async () => {
    const { korisnik, biznis } = await napraviFirmu("Potvrda Kursa DB 6");
    const nalog = await napraviNalogZaProdaju(biznis.id, { fxProdatoAmount: null });

    const rezultat = await potvrdiKurs(korisnik.id, nalog.id, { kurs: 117.2, dinariPara: 28128000, sada: new Date() });
    expect(rezultat).toEqual({ ishod: "nije_moguce" });
  });
});
