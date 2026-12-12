// Mejlovi banke, Korak 8d (potpis - DB sloj) - integracioni test (aik_test), isti obrazac kao
// resenje-potvrda-db.test.ts. Samo lažni podaci (nasumičan PIB/MB, ime "Test korisnik").
import { randomUUID } from "node:crypto";
import { createCanvas } from "@napi-rs/canvas";
import { afterAll, describe, expect, it } from "vitest";
import { saveOnboardingStep1 } from "./business";
import { prisma } from "./prisma";
import { nadjiPotpisFirme, sacuvajPotpisFirme, ukloniPotpisFirme } from "./potpis-db";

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
  return korisnik;
}

function nacrtanPng(): Buffer {
  const canvas = createCanvas(40, 20);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1F2A6B";
  ctx.fillRect(2, 2, 36, 16);
  return canvas.toBuffer("image/png");
}

afterAll(async () => {
  await prisma.businessSignature.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("potpis-db", () => {
  it("nadjiPotpisFirme vraća null kad potpis ne postoji", async () => {
    const korisnik = await napraviKorisnikaSaFirmom("Nema potpis d.o.o.");
    expect(await nadjiPotpisFirme(korisnik.id)).toBeNull();
  });

  it("sacuvajPotpisFirme čuva potpis, nadjiPotpisFirme ga vraća vlasniku", async () => {
    const korisnik = await napraviKorisnikaSaFirmom("Ima potpis d.o.o.");
    const rezultat = await sacuvajPotpisFirme(korisnik.id, nacrtanPng());
    expect(rezultat.ok).toBe(true);

    const png = await nadjiPotpisFirme(korisnik.id);
    expect(png).not.toBeNull();
    expect(png!.length).toBeGreaterThan(0);
  });

  it("sacuvajPotpisFirme odbija nevalidan PNG", async () => {
    const korisnik = await napraviKorisnikaSaFirmom("Losi podaci d.o.o.");
    const rezultat = await sacuvajPotpisFirme(korisnik.id, Buffer.from("nije png"));
    expect(rezultat.ok).toBe(false);
    expect(await nadjiPotpisFirme(korisnik.id)).toBeNull();
  });

  it("'Promeni' - drugi sacuvajPotpisFirme poziv zamenjuje stari potpis (jedan red po firmi)", async () => {
    const korisnik = await napraviKorisnikaSaFirmom("Menja potpis d.o.o.");
    await sacuvajPotpisFirme(korisnik.id, nacrtanPng());
    const prviPng = await nadjiPotpisFirme(korisnik.id);

    const canvas = createCanvas(80, 40);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1F2A6B";
    ctx.fillRect(4, 4, 70, 30);
    await sacuvajPotpisFirme(korisnik.id, canvas.toBuffer("image/png"));
    const drugiPng = await nadjiPotpisFirme(korisnik.id);

    expect(drugiPng).not.toBeNull();
    expect(Buffer.compare(prviPng!, drugiPng!)).not.toBe(0);

    const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
    const broRedova = await prisma.businessSignature.count({ where: { businessId: biznis.id } });
    expect(broRedova).toBe(1);
  });

  it("'Ukloni' - briše red, nadjiPotpisFirme posle toga vraća null", async () => {
    const korisnik = await napraviKorisnikaSaFirmom("Uklanja potpis d.o.o.");
    await sacuvajPotpisFirme(korisnik.id, nacrtanPng());
    expect(await nadjiPotpisFirme(korisnik.id)).not.toBeNull();

    const rezultat = await ukloniPotpisFirme(korisnik.id);
    expect(rezultat.ok).toBe(true);
    expect(await nadjiPotpisFirme(korisnik.id)).toBeNull();
  });

  it("ukloniPotpisFirme je idempotentno (drugi poziv ne baca grešku)", async () => {
    const korisnik = await napraviKorisnikaSaFirmom("Dupli ukloni d.o.o.");
    await sacuvajPotpisFirme(korisnik.id, nacrtanPng());
    await ukloniPotpisFirme(korisnik.id);
    const rezultat = await ukloniPotpisFirme(korisnik.id);
    expect(rezultat.ok).toBe(true);
  });

  it("nadjiPotpisFirme ne vraća potpis TUĐE firme (vlasništvo preko getBusinessForUser)", async () => {
    const vlasnik = await napraviKorisnikaSaFirmom("Vlasnik d.o.o.");
    const drugiKorisnik = await napraviKorisnikaSaFirmom("Drugi korisnik d.o.o.");
    await sacuvajPotpisFirme(vlasnik.id, nacrtanPng());

    expect(await nadjiPotpisFirme(drugiKorisnik.id)).toBeNull();
    expect(await nadjiPotpisFirme(vlasnik.id)).not.toBeNull();
  });
});
