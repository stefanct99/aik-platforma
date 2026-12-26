import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import { sacuvajRucniUnosPoreza } from "../porez-resenje-db";
import { izvrsi } from "./rokovi-i-porez";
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

const IZNOSI = { porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 };

afterAll(async () => {
  await prisma.taxPayment.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.taxObligation.deleteMany({ where: { decision: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.taxDecision.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("rokovi_i_porez", () => {
  it("bez rešenja za traženu godinu - postojiResenje:false, ne baca", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Rokovi Alat Firma 1");
    const rezultat = await izvrsi({ godina: 2099 }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.podaci).toEqual({ postojiResenje: false, godina: 2099 });
  });

  it("sa rešenjem - vraća stavke i sledeće uplate, isti ukupnoMesecno kao sabir stavki", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Rokovi Alat Firma 2");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);

    const rezultat = await izvrsi({ godina: 2026 }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as {
      postojiResenje: boolean;
      stavke: { naziv: string; iznosMesecno: number }[];
      ukupnoMesecno: number;
      sledeceUplate: unknown[];
    };
    expect(podaci.postojiResenje).toBe(true);
    expect(podaci.stavke).toHaveLength(4);
    expect(podaci.ukupnoMesecno).toBe(
      naGlavnuJedinicu(IZNOSI.porez + IZNOSI.pio + IZNOSI.zdravstveno + IZNOSI.nezaposlenost),
    );
    expect(podaci.sledeceUplate.length).toBeGreaterThan(0);
  });

  it("vraća iznose u glavnoj jedinici valute (dinari), ne u parama", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Rokovi Alat Firma Konverzija");
    await sacuvajRucniUnosPoreza(korisnik.id, 2026, IZNOSI);

    const rezultat = await izvrsi({ godina: 2026 }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as {
      stavke: { naziv: string; iznosMesecno: number }[];
      ukupnoMesecno: number;
      sledeceUplate: { ukupno: number; preostalo: number }[];
    };
    expect(podaci.ukupnoMesecno).toBe(naGlavnuJedinicu(IZNOSI.porez + IZNOSI.pio + IZNOSI.zdravstveno + IZNOSI.nezaposlenost));
    const porezStavka = podaci.stavke.find((s) => s.iznosMesecno === naGlavnuJedinicu(IZNOSI.porez));
    expect(porezStavka).toBeDefined();
    expect(podaci.sledeceUplate[0].ukupno).toBe(naGlavnuJedinicu(IZNOSI.porez + IZNOSI.pio + IZNOSI.zdravstveno + IZNOSI.nezaposlenost));
  });

  it("izolacija - ne vidi poresko rešenje druge firme", async () => {
    const { korisnik: korisnikA } = await napraviKorisnikaSaFirmom("Rokovi Alat Firma A");
    const { korisnik: korisnikB } = await napraviKorisnikaSaFirmom("Rokovi Alat Firma B");
    await sacuvajRucniUnosPoreza(korisnikA.id, 2026, IZNOSI);

    const rezultat = await izvrsi({ godina: 2026 }, { userId: korisnikB.id });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect((rezultat.podaci as { postojiResenje: boolean }).postojiResenje).toBe(false);
  });

  it("neispravna 'godina' vraća {ok:false}, ne baca", async () => {
    const { korisnik } = await napraviKorisnikaSaFirmom("Rokovi Alat Firma Validacija");
    const rezultat = await izvrsi({ godina: "2026" }, { userId: korisnik.id });
    expect(rezultat.ok).toBe(false);
  });
});
