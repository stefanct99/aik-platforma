// AI knjigovođa, Korak 1 od 3 - CRUD razgovora i izolacija po firmi/korisniku. Isti obrazac testova kao
// porez-pregled-db.test.ts (napraviKorisnikaSaFirmom, afterAll briše sve preko ownerId).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { saveOnboardingStep1 } from "./business";
import {
  kreirajRazgovor,
  listaRazgovora,
  citajRazgovor,
  dodajPoruku,
  preimenujRazgovor,
  obrisiRazgovor,
} from "./ai-razgovori-db";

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

afterAll(async () => {
  await prisma.aiMessage.deleteMany({ where: { conversation: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.aiConversation.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("CRUD razgovora", () => {
  it("kreira razgovor, dodaje poruke hronološki, čita ih nazad", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Razgovor Firma 1");
    const razgovor = await kreirajRazgovor(korisnik.id);
    expect(razgovor).not.toBeNull();
    expect(razgovor?.title).toBeNull();

    const p1 = await dodajPoruku(korisnik.id, razgovor!.id, {
      role: "user",
      content: [{ type: "text", text: "Koliko mi je ostalo do limita?" }],
    });
    expect(p1.ok).toBe(true);
    const p2 = await dodajPoruku(korisnik.id, razgovor!.id, {
      role: "assistant",
      content: [{ type: "text", text: "Ostalo ti je 1.225.700 din." }],
      toolsUsed: ["Limit za paušalce"],
    });
    expect(p2.ok).toBe(true);

    const procitan = await citajRazgovor(korisnik.id, razgovor!.id);
    expect(procitan?.poruke.map((p) => p.role)).toEqual(["user", "assistant"]);
    expect(procitan?.poruke[1].toolsUsed).toEqual(["Limit za paušalce"]);
  });

  it("lista razgovora - najnoviji prvo, dodavanje poruke pomera razgovor na vrh", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Razgovor Firma 2");
    const prvi = await kreirajRazgovor(korisnik.id);
    await new Promise((r) => setTimeout(r, 5));
    const drugi = await kreirajRazgovor(korisnik.id);

    let lista = await listaRazgovora(korisnik.id);
    expect(lista.map((r) => r.id)).toEqual([drugi!.id, prvi!.id]);

    // Dodavanje poruke na STARIJI razgovor ga vraća na vrh (sortirano po updatedAt, ne createdAt).
    await dodajPoruku(korisnik.id, prvi!.id, { role: "user", content: [{ type: "text", text: "Zdravo" }] });
    lista = await listaRazgovora(korisnik.id);
    expect(lista.map((r) => r.id)).toEqual([prvi!.id, drugi!.id]);
  });

  it("preimenovanje - prazan naslov je greška, ispravan naslov se čuva", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Razgovor Firma 3");
    const razgovor = await kreirajRazgovor(korisnik.id);

    const prazno = await preimenujRazgovor(korisnik.id, razgovor!.id, "   ");
    expect(prazno.ok).toBe(false);

    const ok = await preimenujRazgovor(korisnik.id, razgovor!.id, "Limit za paušalce");
    expect(ok.ok).toBe(true);
    const procitan = await citajRazgovor(korisnik.id, razgovor!.id);
    expect(procitan?.title).toBe("Limit za paušalce");
  });

  it("brisanje je trajno (hard delete) i briše poruke kaskadno", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Razgovor Firma 4");
    const razgovor = await kreirajRazgovor(korisnik.id);
    await dodajPoruku(korisnik.id, razgovor!.id, { role: "user", content: [{ type: "text", text: "Zdravo" }] });

    const rezultat = await obrisiRazgovor(korisnik.id, razgovor!.id);
    expect(rezultat.ok).toBe(true);

    expect(await citajRazgovor(korisnik.id, razgovor!.id)).toBeNull();
    const poruke = await prisma.aiMessage.findMany({ where: { conversationId: razgovor!.id } });
    expect(poruke).toHaveLength(0);
  });

  it("pogrešan id i tuđi razgovor vraćaju 'nije pronađeno' - nikad podatke druge firme", async () => {
    const { korisnik: korisnikA } = await napraviKorisnikaSaFirmom("Razgovor Firma Izolacija A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Razgovor Firma Izolacija B");
    const razgovorA = await kreirajRazgovor(korisnikA.id);
    await dodajPoruku(korisnikA.id, razgovorA!.id, { role: "user", content: [{ type: "text", text: "Tajna A" }] });

    // Nepostojeći id.
    expect(await citajRazgovor(korisnikA.id, "ne-postoji")).toBeNull();

    // Razgovor korisnika A - korisnik B (druga firma) ga ne vidi ni pročitati ni izlistati.
    expect(await citajRazgovor(korisnikB.id, razgovorA!.id)).toBeNull();
    expect(await listaRazgovora(korisnikB.id)).toHaveLength(0);
    expect((await dodajPoruku(korisnikB.id, razgovorA!.id, { role: "user", content: [] })).ok).toBe(false);
    expect((await preimenujRazgovor(korisnikB.id, razgovorA!.id, "Preoteto")).ok).toBe(false);
    expect((await obrisiRazgovor(korisnikB.id, razgovorA!.id)).ok).toBe(false);

    // Razgovor A je i dalje netaknut posle svih pokušaja korisnika B.
    const josUvekPostoji = await citajRazgovor(korisnikA.id, razgovorA!.id);
    expect(josUvekPostoji?.poruke).toHaveLength(1);
  });

  it("razgovor drugog korisnika U ISTOJ firmi (buduć višekorisnički pristup) - vlasnik ga ne vidi", async () => {
    // Odbrana unapred (vidi komentar na schema.prisma/ai-razgovori-db.ts): userId se proverava uvek, ne
    // samo businessId - simulira se direktnim upisom u bazu, jer v1 aplikacije dozvoljava samo jednog
    // vlasnika po firmi (getBusinessForUser nema drugi način da dva userId-a vode do iste firme).
    const { korisnik, biznis } = await napraviKorisnikaSaFirmom("Razgovor Deljena Firma");
    const drugiNalog = await prisma.user.create({
      data: { id: randomUUID(), name: "Drugi korisnik", email: `test-${randomUUID()}@primer.rs` },
    });
    napravljeniKorisnici.push(drugiNalog.id);
    const tudjiRazgovor = await prisma.aiConversation.create({
      data: { businessId: biznis.id, userId: drugiNalog.id, title: "Tuđe" },
    });

    expect(await citajRazgovor(korisnik.id, tudjiRazgovor.id)).toBeNull();
    expect((await listaRazgovora(korisnik.id)).some((r) => r.id === tudjiRazgovor.id)).toBe(false);
  });
});
