// Kalendar (Korak 10f-1) - DB sloj: čita rešenje+obaveze+uplate (porez), poslate fakture i aktivne
// ponavljajuće fakture, pa poziva ČISTU logiku iz kalendar.ts da ih sastavi u događaje. Ne duplira
// rokPoreza/jeMesecPlacen/jeFakturaKasni/brojDanaKasnjenja/efektivniStatus - samo ih poziva, isti obrazac
// kao porez-pregled-db.ts i obavestenja-db.ts (Korak 10e-13).
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { rokPoreza, nazivMesecaUsluge, jeMesecPlacen, ukupnoMesecno } from "./porez-rokovi";
import { jeFakturaKasni, rokFakture, brojDanaKasnjenja, izracunajUkupno } from "./invoice-status";
import { getInvoiceForUser } from "./invoices";
import { napraviIpsQrPayload } from "./porez-ips-qr";
import { generisiQrSliku } from "./porez-ips-qr-slika";
import { STAVKE_RESENJA, type VrstaStavke, type NacinPlacanja } from "./porez-resenje";
import {
  sastaviDogadjajeMeseca,
  type KalendarDogadjaj,
  type UlazDrzava,
  type UlazFaktura,
  type UlazPonavljajuca,
} from "./kalendar";
import type { Business, TaxDecision, TaxObligation } from "../../generated/prisma/client";

// Datumi fakture/ponavljajuće se čuvaju kao UTC kalendarski dan (isti princip kao formatDatum/
// rokFakture/pocetakDanaUtc) - ovde se SVODE na lokalni kalendarski dan (bez vremena), da mreža meseca
// (kalendar.ts) svuda koristi iste (lokalne) get-ere, bez obzira na izvor događaja.
function naLokalniDan(datumUtc: Date): Date {
  return new Date(datumUtc.getUTCFullYear(), datumUtc.getUTCMonth(), datumUtc.getUTCDate());
}

function uMesecu(datum: Date, godina: number, mesecIndeks: number): boolean {
  return datum.getFullYear() === godina && datum.getMonth() === mesecIndeks;
}

function pocetakDana(datum: Date): Date {
  return new Date(datum.getFullYear(), datum.getMonth(), datum.getDate());
}

type NajnovijaOdluka = (TaxDecision & { obligations: TaxObligation[] }) | null;

// izracunajDrzavuZaMesec - "drzava" ulaz za JEDAN konkretan mesec (ili null ako nema rešenja/stavki) -
// deljeno između ucitajPodatkeMeseca (jedan mesec) i ucitajListuDogadjaja (do 3 meseca u 60-dnevnom
// prozoru), da se upit/logika ne piše dvaput.
async function izracunajDrzavuZaMesec(
  biznis: Business,
  najnovijaOdluka: NajnovijaOdluka,
  godina: number,
  mesecIndeks: number,
): Promise<UlazDrzava | null> {
  if (!najnovijaOdluka || najnovijaOdluka.obligations.length === 0) return null;

  const mesecBroj = mesecIndeks + 1;
  const kljucMeseca = `${godina}-${String(mesecBroj).padStart(2, "0")}`;
  const uplate = await prisma.taxPayment.findMany({
    where: {
      businessId: biznis.id,
      year: godina,
      month: mesecBroj,
      obligationId: { in: najnovijaOdluka.obligations.map((o) => o.id) },
    },
    select: { status: true },
  });

  return {
    rok: rokPoreza(kljucMeseca),
    mesecUslugeNaziv: nazivMesecaUsluge(kljucMeseca),
    ukupnoPara: ukupnoMesecno(najnovijaOdluka.obligations.map((o) => ({ monthlyAmount: o.monthlyAmount }))),
    placeno: jeMesecPlacen(uplate.map((u) => u.status), najnovijaOdluka.obligations.length),
    automatskoPlacanje: najnovijaOdluka.paymentMode === "trajni_nalog",
  };
}

async function ucitajNajnovijuOdluku(businessId: string): Promise<NajnovijaOdluka> {
  return prisma.taxDecision.findFirst({
    where: { businessId },
    orderBy: { year: "desc" },
    include: { obligations: true },
  });
}

async function ucitajFaktureUlaze(businessId: string, danas: Date): Promise<(UlazFaktura & { rokDatum: Date; kasni: boolean })[]> {
  const posataFakture = await prisma.invoice.findMany({
    where: { businessId, status: "poslata" },
    include: { client: true, items: true },
  });
  return posataFakture.map((f) => {
    const kasni = jeFakturaKasni("poslata", f.issueDate, f.dueDays, danas);
    const rokDatum = naLokalniDan(rokFakture(f.issueDate, f.dueDays));
    return {
      id: f.id,
      broj: f.number,
      klijentNaziv: f.client.name,
      rokDatum,
      ukupnoPara: izracunajUkupno(f.items),
      valuta: f.currency,
      kasni,
      brojDanaKasnjenja: kasni ? brojDanaKasnjenja(f.issueDate, f.dueDays, danas) : 0,
      billingEmail: f.client.billingEmail,
      jezik: f.lang === "en" ? "en" : "sr",
    };
  });
}

async function ucitajPonavljajuceUlaze(businessId: string): Promise<(UlazPonavljajuca & { datum: Date })[]> {
  const ponavljajuce = await prisma.recurringInvoice.findMany({
    where: { businessId, status: "aktivna" },
    include: { client: true },
  });
  return ponavljajuce.map((p) => ({
    id: p.id,
    klijentNaziv: p.client.name,
    datum: naLokalniDan(p.nextDate),
    iznosPara: p.amount,
    // RecurringInvoice nema sopstveno polje valute - stvarna faktura (kad se generiše) nasleđuje
    // klijentovu podrazumevanu valutu (isti princip kao forma Nova faktura, spec 7.4).
    valuta: p.client.defaultCurrency,
  }));
}

export type PodaciMeseca = {
  godina: number;
  mesecIndeks: number; // 0-11 (JS konvencija, isto kao Date.getMonth())
  dogadjajiMeseca: KalendarDogadjaj[]; // SAMO događaji čiji je datum u prikazanom mesecu
  trenutnoKasneFakture: KalendarDogadjaj[]; // SVE trenutno kasne fakture, NEZAVISNO od prikazanog meseca
};

export async function ucitajPodatkeMeseca(
  userId: string,
  godina: number,
  mesecIndeks: number,
  danas: Date,
): Promise<PodaciMeseca | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const najnovijaOdluka = await ucitajNajnovijuOdluku(biznis.id);
  const drzava = await izracunajDrzavuZaMesec(biznis, najnovijaOdluka, godina, mesecIndeks);

  const fakturaUlazi = await ucitajFaktureUlaze(biznis.id, danas);
  const ponavljajuceUlazi = await ucitajPonavljajuceUlaze(biznis.id);

  const dogadjajiMeseca = sastaviDogadjajeMeseca({
    drzava,
    fakture: fakturaUlazi.filter((f) => uMesecu(f.rokDatum, godina, mesecIndeks)),
    ponavljajuce: ponavljajuceUlazi.filter((p) => uMesecu(p.datum, godina, mesecIndeks)),
  });

  const trenutnoKasneFakture = sastaviDogadjajeMeseca({
    drzava: null,
    fakture: fakturaUlazi.filter((f) => f.kasni),
    ponavljajuce: [],
  });

  return { godina, mesecIndeks, dogadjajiMeseca, trenutnoKasneFakture };
}

// Lista (ispravka 10f-1, odluka korisnika): BEZ navigacije meseca - kasne fakture (uvek, nezavisno od
// datuma) + svi događaji od "danas" u narednih 60 dana. "Država" se proverava za do 3 uzastopna meseca
// počev od meseca u kom je "danas" (60 dana nikad ne pokriva više od 3 različita kalendarska meseca).
export async function ucitajListuDogadjaja(userId: string, danas: Date): Promise<KalendarDogadjaj[] | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const danasPocetak = pocetakDana(danas);
  const granica = new Date(danasPocetak);
  granica.setDate(granica.getDate() + 60);

  const najnovijaOdluka = await ucitajNajnovijuOdluku(biznis.id);
  const drzavaKandidati: UlazDrzava[] = [];
  for (let i = 0; i < 3; i++) {
    const mesecDatum = new Date(danasPocetak.getFullYear(), danasPocetak.getMonth() + i, 1);
    const drzava = await izracunajDrzavuZaMesec(biznis, najnovijaOdluka, mesecDatum.getFullYear(), mesecDatum.getMonth());
    if (drzava && drzava.rok.getTime() >= danasPocetak.getTime() && drzava.rok.getTime() <= granica.getTime()) {
      drzavaKandidati.push(drzava);
    }
  }

  const fakturaUlazi = await ucitajFaktureUlaze(biznis.id, danas);
  const ponavljajuceUlazi = await ucitajPonavljajuceUlaze(biznis.id);

  const fakture = fakturaUlazi.filter(
    (f) => f.kasni || (f.rokDatum.getTime() >= danasPocetak.getTime() && f.rokDatum.getTime() <= granica.getTime()),
  );
  const ponavljajuce = ponavljajuceUlazi.filter(
    (p) => p.datum.getTime() >= danasPocetak.getTime() && p.datum.getTime() <= granica.getTime(),
  );

  const dogadjaji: KalendarDogadjaj[] = [
    ...drzavaKandidati.flatMap((drzava) => sastaviDogadjajeMeseca({ drzava, fakture: [], ponavljajuce: [] })),
    ...sastaviDogadjajeMeseca({ drzava: null, fakture, ponavljajuce }),
  ];
  return dogadjaji.sort((a, b) => a.datum.getTime() - b.datum.getTime());
}

// Detalj "Porez i doprinosi" (ispravka 10f-2, drawer Kl4/PhKl4) - zadatak pokazuje JEDAN red
// Primalac/Račun/Poziv na broj/Svrha, ali svaka od 4 stavke rešenja (porez/PIO/zdravstveno/
// nezaposlenost) ima SVOJ račun/poziv na broj (TaxObligation.recipientAccount/referenceNumber, uneti na
// /porez/unos) - ne postoji jedan zajednički par za ceo mesec. Zato drawer prikazuje PO JEDNU grupu
// (naziv/račun/poziv/QR) za svaku stavku koja ima podatke, isti princip kao /porez/placanje (ne
// izmišljam kombinovani račun koji ne postoji u podacima) - prijavljeno u izveštaju.
export type DetaljPoreskeStavke = {
  vrsta: VrstaStavke;
  naziv: string;
  iznosPara: number;
  racun: string | null;
  poziv: string | null;
  qrDataUrl: string | null;
};

export type DetaljDrzave = {
  mesecUslugeNaziv: string;
  rok: Date;
  ukupnoPara: number;
  placeno: boolean;
  nacinPlacanja: NacinPlacanja;
  stavke: DetaljPoreskeStavke[];
};

export async function ucitajDetaljDrzave(
  userId: string,
  godina: number,
  mesecIndeks: number,
): Promise<DetaljDrzave | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const najnovijaOdluka = await ucitajNajnovijuOdluku(biznis.id);
  if (!najnovijaOdluka || najnovijaOdluka.obligations.length === 0) return null;

  const mesecBroj = mesecIndeks + 1;
  const kljucMeseca = `${godina}-${String(mesecBroj).padStart(2, "0")}`;

  const placeniRedovi = await prisma.taxPayment.findMany({
    where: {
      businessId: biznis.id,
      year: godina,
      month: mesecBroj,
      obligationId: { in: najnovijaOdluka.obligations.map((o) => o.id) },
    },
    select: { status: true },
  });

  const stavkeIliNull = await Promise.all(
    STAVKE_RESENJA.map(async (s): Promise<DetaljPoreskeStavke | null> => {
      const obligation = najnovijaOdluka.obligations.find((o) => o.kind === s.vrsta);
      if (!obligation) return null;
      const payload = napraviIpsQrPayload({
        vrsta: s.vrsta,
        racun: obligation.recipientAccount,
        poziv: obligation.referenceNumber,
        iznosPara: obligation.monthlyAmount,
        godinaResenja: najnovijaOdluka.year,
      });
      const qrDataUrl = payload.ok ? await generisiQrSliku(payload.payload) : null;
      return {
        vrsta: s.vrsta,
        naziv: s.naziv,
        iznosPara: obligation.monthlyAmount,
        racun: obligation.recipientAccount,
        poziv: obligation.referenceNumber,
        qrDataUrl,
      };
    }),
  );
  const stavke = stavkeIliNull.filter((s): s is DetaljPoreskeStavke => s !== null);

  return {
    mesecUslugeNaziv: nazivMesecaUsluge(kljucMeseca),
    rok: rokPoreza(kljucMeseca),
    ukupnoPara: ukupnoMesecno(najnovijaOdluka.obligations.map((o) => ({ monthlyAmount: o.monthlyAmount }))),
    placeno: jeMesecPlacen(placeniRedovi.map((u) => u.status), najnovijaOdluka.obligations.length),
    nacinPlacanja: najnovijaOdluka.paymentMode as NacinPlacanja,
    stavke,
  };
}

// Detalj fakture (ispravka 10f-2, drawer Kl5/PhKl5 - "Faktura"/"Kasna faktura") - ponovo koristi
// getInvoiceForUser (isti upit kao /fakture/[id], uključuje client+events) umesto da duplira Prisma upit.
export type DetaljFakture = {
  invoiceId: string;
  tip: "dospeva" | "kasni";
  broj: string;
  klijentNaziv: string;
  billingEmail: string | null;
  jezik: "sr" | "en";
  izdata: Date; // lokalni kalendarski dan
  rokDatum: Date; // lokalni kalendarski dan
  iznosPara: number;
  valuta: string;
  brojDanaKasnjenja: number;
  poslednjiPodsetnik: Date | null;
};

export async function ucitajDetaljFakture(
  userId: string,
  invoiceId: string,
  danas: Date,
): Promise<DetaljFakture | null> {
  const faktura = await getInvoiceForUser(userId, invoiceId);
  if (!faktura || faktura.status !== "poslata") return null;

  const kasni = jeFakturaKasni("poslata", faktura.issueDate, faktura.dueDays, danas);
  const poslednjiDogadjajPodsetnika = faktura.events.filter((e) => e.tip === "podsetnik_poslat").at(-1);

  return {
    invoiceId: faktura.id,
    tip: kasni ? "kasni" : "dospeva",
    broj: faktura.number,
    klijentNaziv: faktura.client.name,
    billingEmail: faktura.client.billingEmail,
    jezik: faktura.lang === "en" ? "en" : "sr",
    izdata: naLokalniDan(faktura.issueDate),
    rokDatum: naLokalniDan(rokFakture(faktura.issueDate, faktura.dueDays)),
    iznosPara: izracunajUkupno(faktura.items),
    valuta: faktura.currency,
    brojDanaKasnjenja: kasni ? brojDanaKasnjenja(faktura.issueDate, faktura.dueDays, danas) : 0,
    poslednjiPodsetnik: poslednjiDogadjajPodsetnika?.datum ?? null,
  };
}
