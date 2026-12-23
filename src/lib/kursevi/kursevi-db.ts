// Korak 9h - orkestracija servisa za srednji kurs NBS: keš (ExchangeRate) -> NBS javni izvoz -> agregator
// kurs.resenje.org -> null. Nikad ne baca (zadatak: "nikad ne pucaj ceo tok zbog kursa") - svaka greška
// izvora se hvata ovde ili u samom izvoru (nbs.ts/resenje.ts), nikad ne izlazi iz ovog modula.
import { prisma } from "../prisma";
import { Prisma } from "../../../generated/prisma/client";
import { izracunajIznosRsd } from "../prihodi";
import { beogradskiDanKaoUtcDate, jeUBuducnosti } from "./datumi";
import { preuzmiNbsListu } from "./nbs";
import { preuzmiResenjeListu } from "./resenje";
import { jeMockAktivan, ucitajMockListu } from "./mock";
import type { IzvorKursa, RezultatKursa, SirovaLista } from "./tipovi";

const TIMEOUT_PO_IZVORU_MS = 8000;
// Najviše prihoda po pozivu (zadatak tačka 5) - ovo NIJE limit mreže/baze, nego svesna odluka da jedan
// otvoreni panel/jedno odobravanje ne pokrene desetine mrežnih poziva odjednom.
const NAJVISE_PO_POZIVU = 20;

async function preuzmiPrvuDostupnuListu(dan: Date): Promise<{ lista: SirovaLista; source: IzvorKursa } | null> {
  // e2e (zadatak tačka 6): kad je mock fajl prisutan, NIJEDAN pravi izvor se ne zove - čak ni kad mock za
  // traženu valutu vrati null (tako e2e test "izvor padne" ostaje potpuno determinističan, bez ikakvog
  // pokušaja prave mreže). Čita se sveže sa diska (mock.ts) - videti komentar tamo zašto env promenljiva
  // nije pouzdana tokom dugog e2e dev-server procesa.
  if (jeMockAktivan()) {
    const mockLista = ucitajMockListu(dan);
    return mockLista ? { lista: mockLista, source: "mock" } : null;
  }

  const kontrolerNbs = new AbortController();
  const tajmerNbs = setTimeout(() => kontrolerNbs.abort(), TIMEOUT_PO_IZVORU_MS);
  let nbsLista: SirovaLista | null;
  try {
    nbsLista = await preuzmiNbsListu(dan, kontrolerNbs.signal);
  } catch {
    nbsLista = null;
  } finally {
    clearTimeout(tajmerNbs);
  }
  if (nbsLista) return { lista: nbsLista, source: "nbs" };

  const kontrolerResenje = new AbortController();
  const tajmerResenje = setTimeout(() => kontrolerResenje.abort(), TIMEOUT_PO_IZVORU_MS);
  let resenjeLista: SirovaLista | null;
  try {
    resenjeLista = await preuzmiResenjeListu(dan, kontrolerResenje.signal);
  } catch {
    resenjeLista = null;
  } finally {
    clearTimeout(tajmerResenje);
  }
  return resenjeLista ? { lista: resenjeLista, source: "resenje" } : null;
}

// Upisuje SVE valute iz jednom preuzete liste (zadatak: "jedan poziv puni keš za sve valute tog dana"),
// za rateDate = TRAŽENI dan (ne listDate pojedinačne stavke - za neradan dan je to i dalje taj neradni
// dan, listDate/listNumber po stavci pamte NA KOJU listu se stvarno oslanja). skipDuplicates - druga,
// istovremena potraga za isti dan je mogla u međuvremenu već upisati isti red (rateDate,currency) je
// jedinstven ključ.
async function upisiCeluListuUKes(rateDate: Date, lista: SirovaLista, source: IzvorKursa): Promise<void> {
  await prisma.exchangeRate.createMany({
    data: lista.stavke.map((stavka) => ({
      rateDate,
      currency: stavka.currency,
      rate: new Prisma.Decimal(stavka.rate.toFixed(6)),
      listNumber: stavka.listNumber,
      listDate: stavka.listDate,
      source,
    })),
    skipDuplicates: true,
  });
}

// getSrednjiKurs (zadatak tačka 2) - RSD je uvek 1 (nema liste/izvora za to), budućnost se nikad ne
// kešira niti traži (Europe/Belgrade), inače: keš, pa NBS, pa agregator, pa null.
export async function getSrednjiKurs(valuta: string, datum: Date): Promise<RezultatKursa | null> {
  const danTrazeni = beogradskiDanKaoUtcDate(datum);

  if (valuta === "RSD") {
    return { rate: 1, listNumber: 0, listDate: danTrazeni, source: "rsd" };
  }
  if (jeUBuducnosti(datum)) return null;

  const uKesu = await prisma.exchangeRate.findUnique({
    where: { rateDate_currency: { rateDate: danTrazeni, currency: valuta } },
  });
  if (uKesu) {
    return {
      rate: uKesu.rate.toNumber(),
      listNumber: uKesu.listNumber,
      listDate: uKesu.listDate,
      source: uKesu.source as IzvorKursa,
    };
  }

  const preuzeto = await preuzmiPrvuDostupnuListu(datum).catch(() => null);
  if (!preuzeto) return null;

  await upisiCeluListuUKes(danTrazeni, preuzeto.lista, preuzeto.source).catch(() => {});

  const stavka = preuzeto.lista.stavke.find((s) => s.currency === valuta);
  if (!stavka) return null;
  return { rate: stavka.rate, listNumber: stavka.listNumber, listDate: stavka.listDate, source: preuzeto.source };
}

// Dopuna za nedostajuće kurseve (zadatak tačka 5) - SAMO redovi sa rate==null (zato nikad ne pregazi
// prihod koji je korisnik ručno ispravio preko "Ispravi", niti red kome je kurs već upisan pri
// odobravanju - oba slučaja već imaju rate != null). Idempotentno (sledeći poziv prosto više ne nalazi te
// redove), greške po redu se gutaju i ne prekidaju ostale.
//
// "Prihod na čekanju" (zadatak, bug nađen punim e2e paketom): status="na_cekanju" TAKOĐE ima rate==null
// (namerno, dok uplata nije potvrđena - videti komentar na Income.status u schema.prisma), ali to NIJE
// "kurs nedostaje" slučaj - ovde ne sme da se upisuje (inače amountRsd postane != null dok je status i
// dalje "na_cekanju", pa izracunajPausalniLimit (koji filtrira SAMO po iznosRsd != null, ne po statusu)
// tiho uračuna neprihvaćenu uplatu u limit). Potvrda (potvrdiUplatuAction/pripremiKursZaPotvrdu) upisuje
// rate/amountRsd SAMO zajedno sa status="potvrdjen", nikad odvojeno - zato isključivanje ovde.
export async function popuniKurseveKojiNedostaju(businessId: string): Promise<void> {
  const prihodi = await prisma.income.findMany({
    where: { businessId, kind: "devizni", rate: null, status: { not: "na_cekanju" } },
    take: NAJVISE_PO_POZIVU,
    orderBy: { date: "asc" },
  });

  for (const red of prihodi) {
    try {
      const kurs = await getSrednjiKurs(red.currency, red.date);
      if (!kurs) continue;
      const amountRsd = izracunajIznosRsd(red.amount, kurs.rate);
      await prisma.income.updateMany({
        where: { id: red.id, rate: null },
        data: { rate: kurs.rate, amountRsd },
      });
    } catch {
      // Zadatak: greška jednog reda se guta, nastavlja se sledeći.
    }
  }
}
