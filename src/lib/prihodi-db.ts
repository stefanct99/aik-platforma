// Knjiga prihoda (Korak 9a) - deo koji dotiče bazu, odvojen od prihodi.ts (čiste funkcije) iz istog
// razloga kao invoice-templates-db.ts/invoice-templates.ts: KnjigaPrihodaTab.tsx je klijentska komponenta
// i uvozi prihodi.ts direktno - uvoz Prisma klijenta tamo bi slomio build.
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";
import { getBusinessForUser } from "./business";
import { jeFakturaKasni, rokFakture } from "./invoice-status";
import { izracunajIznosRsd, type PrihodRed } from "./prihodi";

// Devizni: Income.amountRsd/rate su null dok kurs nije upisan (ručno, Korak 9b - nema još NBS
// integracije, videti schema.prisma). Dinarski NEMA kurs - RSD protivvrednost je trivijalno jednaka
// iznosu, zato se ovde IZVODI, ne čita se iz baze.
//
// Klijent (Korak 9d-1): kad postoji faktura, klijent se čita preko nje (invoice.client) - isto kao do
// sada. Ručni prihod BEZ fakture ("Dodaj prihod") nema fakturu da bi klijenta izvukao preko nje, zato
// čita direktno Income.clientId/client. Kad nema NI jedno (klijent nepoznat/obrisan), klijentIme je
// tekst "Nije poznat" (zadatak, ne prazno/"–" kao što UI inače prikazuje za null - namerno drugačije:
// ovo NIJE "podatak koji nedostaje" kao kod drugih null polja, nego stvarna, imenovana vrednost iz
// prototipa/okvira AddIncomeModal-a, "Nije poznat" je prva stavka padajućeg menija Klijent).
function uPrihodRed(
  red: {
    id: string;
    date: Date;
    currency: string;
    amount: number;
    rate: number | null;
    amountRsd: number | null;
    source: string;
    kind: string;
    description: string | null;
    status: string;
    invoiceId: string | null;
    invoice: {
      number: string;
      clientId: string;
      client: { name: string };
      status: string;
      issueDate: Date;
      dueDays: number;
    } | null;
    clientId: string | null;
    client: { name: string } | null;
  },
  danas: Date,
): PrihodRed {
  const vrsta = red.kind === "dinarski" ? "dinarski" : "devizni";
  // Korak 9e: SAMO kad je faktura danas "Plaćena" ima smisla pitanje "na šta prelazi ako obrišem ovaj
  // prihod" - inače (nema fakture, ili je npr. "Stornirana") brisanje prihoda ne dira njen status uopšte.
  const fakturaPrelazak: PrihodRed["fakturaPrelazak"] =
    red.invoice && red.invoice.status === "placena"
      ? jeFakturaKasni(
          "poslata",
          red.invoice.issueDate,
          red.invoice.dueDays,
          danas,
        )
        ? "kasni"
        : "poslata"
      : null;
  return {
    id: red.id,
    datumIso: red.date.toISOString(),
    valuta: red.currency,
    vrsta,
    iznos: red.amount,
    kurs: red.rate,
    iznosRsd: vrsta === "dinarski" ? red.amount : red.amountRsd,
    izvor: red.source === "mejl_banke" ? "mejl_banke" : "rucno",
    fakturaId: red.invoiceId,
    brojFakture: red.invoice?.number ?? null,
    klijentId: red.invoice?.clientId ?? red.clientId ?? null,
    klijentIme: red.invoice?.client.name ?? red.client?.name ?? "Nije poznat",
    opis: red.description,
    fakturaPrelazak,
    status: red.status === "na_cekanju" ? "na_cekanju" : "potvrdjen",
    rokUplateIso:
      red.status === "na_cekanju" && red.invoice
        ? rokFakture(red.invoice.issueDate, red.invoice.dueDays).toISOString()
        : null,
  };
}

export async function getPrihodiZaKorisnika(
  userId: string,
  danas: Date = new Date(),
): Promise<PrihodRed[]> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return [];
  const redovi = await prisma.income.findMany({
    where: { businessId: biznis.id },
    include: {
      invoice: {
        select: {
          number: true,
          clientId: true,
          client: { select: { name: true } },
          status: true,
          issueDate: true,
          dueDays: true,
        },
      },
      client: { select: { name: true } },
    },
    orderBy: { date: "desc" },
  });
  return redovi.map((red) => uPrihodRed(red, danas));
}

export type IspraviPrihodRezultat =
  { ok: true } | { ok: false; razlog: string };

// "Ispravi" (Korak 9c, bočni panel Kp4): menja SAMO kurs (devizni, preračunava iznosRsd preko
// izracunajIznosRsd iz Koraka 9b) i opis - datum/iznos/klijent/faktura su zaključani (odluka zadatka).
// Dinarski prihod nema kurs, kurs se tad ignoriše čak i ako je nekako poslat (red.kind je AUTORITATIVAN,
// ne ono što klijent pošalje). Provera firme (businessId) je ISTA izolacija kao markInvoicePaid/
// obrisiIliArhivirajKlijenta - findFirst sa businessId umesto findUnique sa samo id.
export async function ispraviPrihod(
  userId: string,
  incomeId: string,
  podaci: { kurs: number | null; opis: string | null },
): Promise<IspraviPrihodRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Prihod ne postoji." };

  const red = await prisma.income.findFirst({
    where: { id: incomeId, businessId: biznis.id },
  });
  if (!red) return { ok: false, razlog: "Prihod ne postoji." };
  // "Prihod na čekanju" (zadatak, završna runda) - IZRIČITA zaštita (ne samo "UI ga ne prikazuje za
  // na_cekanju redove", videti grupisiPoGodini): "Ispravi" sme da piše kurs/amountRsd SAMO na već
  // potvrđen prihod. Potvrda ide isključivo preko potvrdiUplatu/potvrdiIliKreirajPrihodZaFakturu (koji
  // atomski upisuju status+amountRsd ZAJEDNO) - ovde bi pisanje amountRsd na "na_cekanju" red tiho uvuklo
  // neprihvaćenu uplatu u limit (isti bag kao popuniKurseveKojiNedostaju, videti izveštaj).
  if (red.status === "na_cekanju") {
    return { ok: false, razlog: "Uplata još nije potvrđena - potvrdi je pre izmene kursa." };
  }

  if (red.kind === "devizni") {
    let amountRsd: number;
    try {
      amountRsd = izracunajIznosRsd(red.amount, podaci.kurs as number);
    } catch {
      return { ok: false, razlog: "Kurs mora biti broj veći od 0." };
    }
    // dirano (Poništavanje uvoza, uvoz-podataka/uvoz-ponisti.ts): ručna ispravka kursa - RAZLIČITO od
    // popuniKurseveKojiNedostaju (kursevi-db.ts), koji je deo SAMOG uvoza (deferred FX dopuna), ne
    // korisnikova izmena, i zato namerno NE upisuje dirano.
    await prisma.income.update({
      where: { id: red.id },
      data: { rate: podaci.kurs, amountRsd, description: podaci.opis, dirano: "ispravljen" },
    });
  } else {
    await prisma.income.update({
      where: { id: red.id },
      data: { description: podaci.opis, dirano: "ispravljen" },
    });
  }
  return { ok: true };
}

// Isti spisak kao AccountPanel.tsx VALUTE (devizni računi) - prototip (js/knjiga.js AddIncomeModal) nudi
// iste četiri valute za devizni ručni prihod. Izvezeno (Prvi ulaz deo 2, uvoz podataka) - isti spisak
// "podržanih valuta" koristi i validacija uvoznih redova (uvoz-podataka/tipovi.ts), bez dupliranja.
export const DOZVOLJENE_VALUTE = ["EUR", "USD", "GBP", "CHF"];

export type DodajPrihodPodaci = {
  vrsta: "dinarski" | "devizni";
  datum: Date;
  clientId: string | null;
  valuta: string; // ignoriše se za dinarski (uvek RSD)
  iznos: number; // VEĆ u najmanjoj jedinici valute (para/cent) - konverzija je na akciji (actions.ts)
  kurs: number | null; // samo za devizni
  opis: string | null;
};

export type DodajPrihodRezultat = { ok: true } | { ok: false; razlog: string };

// "Dodaj prihod" (Korak 9d-1, frejm Kp5): ručni prihod BEZ fakture - invoiceId uvek null, izvor uvek
// "rucno", businessId UVEK iz sesije (nikad iz ulaza). Ulazi normalno u zbir i limit (odluka zadatka) -
// nema posebnog tretmana kao "uplata bez fakture preko mejla banke" (ta siva/neuračunata logika je za
// NEPOVEZANE mejl-banke uplate, vidi izveštaj Koraka 9d - potpuno druga stvar).
export async function dodajPrihod(
  userId: string,
  podaci: DodajPrihodPodaci,
): Promise<DodajPrihodRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  if (!podaci.datum || Number.isNaN(podaci.datum.getTime())) {
    return { ok: false, razlog: "Unesi ispravan datum uplate." };
  }
  if (!Number.isFinite(podaci.iznos) || podaci.iznos <= 0) {
    return { ok: false, razlog: "Iznos mora biti broj veći od 0." };
  }
  if (podaci.clientId) {
    const klijent = await prisma.client.findFirst({
      where: { id: podaci.clientId, businessId: biznis.id },
    });
    if (!klijent) return { ok: false, razlog: "Klijent ne postoji." };
  }

  if (podaci.vrsta === "devizni") {
    if (!DOZVOLJENE_VALUTE.includes(podaci.valuta)) {
      return { ok: false, razlog: "Izaberi valutu." };
    }
    let amountRsd: number;
    try {
      amountRsd = izracunajIznosRsd(podaci.iznos, podaci.kurs as number);
    } catch {
      return { ok: false, razlog: "Kurs mora biti broj veći od 0." };
    }
    await prisma.income.create({
      data: {
        businessId: biznis.id,
        clientId: podaci.clientId,
        date: podaci.datum,
        currency: podaci.valuta,
        amount: podaci.iznos,
        rate: podaci.kurs,
        amountRsd,
        source: "rucno",
        kind: "devizni",
        description: podaci.opis,
      },
    });
  } else {
    await prisma.income.create({
      data: {
        businessId: biznis.id,
        clientId: podaci.clientId,
        date: podaci.datum,
        currency: "RSD",
        amount: podaci.iznos,
        rate: null,
        amountRsd: podaci.iznos,
        source: "rucno",
        kind: "dinarski",
        description: podaci.opis,
      },
    });
  }
  return { ok: true };
}

export type ObrisiPrihodRezultat =
  { ok: true; fakturaId: string | null } | { ok: false; razlog: string };

// "Obriši prihod" (Korak 9e, dijalog Kp8): TRAJNO brisanje, jedna transakcija. Ako je faktura (kad
// postoji) "Plaćena", vraća se na "poslata" (DB nema poseban "kasni" status - to je UVEK samo izvedeno iz
// poslata+rok, videti invoice-status.ts, pa se ovde ni ne upisuje "kasni" bukvalno) i upisuje se događaj
// "uplata_obrisana". Faktura u BILO KOM DRUGOM statusu (npr. stornirana) se ne dira - samo prihod nestaje.
// businessId UVEK iz sesije (findFirst sa businessId, ista izolacija kao ispraviPrihod/markInvoicePaid).
export async function obrisiPrihod(
  userId: string,
  incomeId: string,
): Promise<ObrisiPrihodRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Prihod ne postoji." };

  const red = await prisma.income.findFirst({
    where: { id: incomeId, businessId: biznis.id },
    include: { invoice: true },
  });
  if (!red) return { ok: false, razlog: "Prihod ne postoji." };

  const operacije: Prisma.PrismaPromise<unknown>[] = [
    prisma.income.delete({ where: { id: red.id } }),
  ];

  if (red.invoice && red.invoice.status === "placena") {
    const sad = new Date();
    operacije.push(
      prisma.invoice.update({
        where: { id: red.invoice.id },
        data: { status: "poslata", paidDate: null },
      }),
      prisma.invoiceEvent.create({
        data: { invoiceId: red.invoice.id, tip: "uplata_obrisana", datum: sad },
      }),
    );
  }

  await prisma.$transaction(operacije);
  return { ok: true, fakturaId: red.invoiceId };
}
