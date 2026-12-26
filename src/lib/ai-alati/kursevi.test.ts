// Kurs za RSD je trivijalan (uvek 1, bez baze/mreže) i "u budućnosti" se nikad ne traži (getSrednjiKurs
// vraća null pre bilo kakvog mrežnog poziva) - testovi ispod NIKAD ne pogađaju pravu mrežu (isti princip
// kao kursevi-db.test.ts: za poznatu valutu/dan, red se upisuje DIREKTNO u keš pre poziva).
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../prisma";
import { izvrsi } from "./kursevi";

const upisaniDatumi: Date[] = [];

afterAll(async () => {
  await prisma.exchangeRate.deleteMany({ where: { rateDate: { in: upisaniDatumi } } });
});

describe("kursevi", () => {
  it("RSD je uvek kurs 1, bez baze", async () => {
    const rezultat = await izvrsi({ valuta: "RSD" });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.podaci).toMatchObject({ valuta: "RSD", poznat: true, kurs: 1 });
  });

  it("devizni kurs iz keša (bez mreže)", async () => {
    const rateDate = new Date("2026-06-15T00:00:00.000Z");
    upisaniDatumi.push(rateDate);
    await prisma.exchangeRate.create({
      data: {
        rateDate,
        currency: "EUR",
        rate: new Prisma.Decimal("117.123456"),
        listNumber: 1,
        listDate: rateDate,
        source: "nbs",
      },
    });

    const rezultat = await izvrsi({ valuta: "eur", datum: "2026-06-15" });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const podaci = rezultat.podaci as { valuta: string; poznat: boolean; kurs: number };
    expect(podaci.valuta).toBe("EUR");
    expect(podaci.poznat).toBe(true);
    expect(podaci.kurs).toBeCloseTo(117.123456, 6);
  });

  it("datum u budućnosti - poznat:false, bez mrežnog poziva", async () => {
    const rezultat = await izvrsi({ valuta: "EUR", datum: "2099-01-01" });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.podaci).toEqual({ valuta: "EUR", poznat: false });
  });

  it("nepodržana valuta vraća {ok:false}, ne baca", async () => {
    const rezultat = await izvrsi({ valuta: "XYZ" });
    expect(rezultat.ok).toBe(false);
  });

  it("nedostaje obavezno polje 'valuta' - {ok:false}, ne baca", async () => {
    const rezultat = await izvrsi({});
    expect(rezultat.ok).toBe(false);
  });
});
