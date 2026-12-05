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
  type UlazMojDogadjaj,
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

// Korak 10f-6 - čita SVE CalendarEvent redove za biznis (isti "pročitaj sve, filtriraj u JS po mesecu"
// obrazac kao ucitajFaktureUlaze/ucitajPonavljajuceUlaze iznad - jedan upit, ne po mesecu).
async function ucitajMojeDogadjajeUlaze(businessId: string): Promise<(UlazMojDogadjaj & { datum: Date })[]> {
  const dogadjaji = await prisma.calendarEvent.findMany({ where: { businessId } });
  return dogadjaji.map((d) => ({ id: d.id, naslov: d.naslov, datum: naLokalniDan(d.datum) }));
}

export type PodaciMeseca = {
  godina: number;
  mesecIndeks: number; // 0-11 (JS konvencija, isto kao Date.getMonth())
  dogadjajiMeseca: KalendarDogadjaj[]; // SAMO događaji čiji je datum u prikazanom mesecu
  trenutnoKasneFakture: KalendarDogadjaj[]; // SVE trenutno kasne fakture, NEZAVISNO od prikazanog meseca
};

// izracunajDrzavuZaGodinu (Korak 10f-5) - ISTA logika kao izracunajDrzavuZaMesec iznad (rokPoreza/
// nazivMesecaUsluge/jeMesecPlacen/ukupnoMesecno - ne duplira se), samo JEDAN upit za taxPayment za CELU
// godinu (grupisano po mesecu u JS) umesto 12 ponovljenih upita - zadatak: "učitaj godinu efikasno".
async function izracunajDrzavuZaGodinu(
  biznis: Business,
  najnovijaOdluka: NajnovijaOdluka,
  godina: number,
): Promise<(UlazDrzava | null)[]> {
  if (!najnovijaOdluka || najnovijaOdluka.obligations.length === 0) return new Array<null>(12).fill(null);

  const uplate = await prisma.taxPayment.findMany({
    where: {
      businessId: biznis.id,
      year: godina,
      obligationId: { in: najnovijaOdluka.obligations.map((o) => o.id) },
    },
    select: { month: true, status: true },
  });
  const statusiPoMesecu = new Map<number, string[]>();
  for (const u of uplate) {
    if (!statusiPoMesecu.has(u.month)) statusiPoMesecu.set(u.month, []);
    statusiPoMesecu.get(u.month)!.push(u.status);
  }

  const ukupnoPara = ukupnoMesecno(najnovijaOdluka.obligations.map((o) => ({ monthlyAmount: o.monthlyAmount })));
  return Array.from({ length: 12 }, (_, mesecIndeks) => {
    const mesecBroj = mesecIndeks + 1;
    const kljucMeseca = `${godina}-${String(mesecBroj).padStart(2, "0")}`;
    return {
      rok: rokPoreza(kljucMeseca),
      mesecUslugeNaziv: nazivMesecaUsluge(kljucMeseca),
      ukupnoPara,
      placeno: jeMesecPlacen(statusiPoMesecu.get(mesecBroj) ?? [], najnovijaOdluka.obligations.length),
      automatskoPlacanje: najnovijaOdluka.paymentMode === "trajni_nalog",
    };
  });
}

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
  const mojiUlazi = await ucitajMojeDogadjajeUlaze(biznis.id);

  const dogadjajiMeseca = sastaviDogadjajeMeseca({
    drzava,
    fakture: fakturaUlazi.filter((f) => uMesecu(f.rokDatum, godina, mesecIndeks)),
    ponavljajuce: ponavljajuceUlazi.filter((p) => uMesecu(p.datum, godina, mesecIndeks)),
    mojiDogadjaji: mojiUlazi.filter((m) => uMesecu(m.datum, godina, mesecIndeks)),
  });

  const trenutnoKasneFakture = sastaviDogadjajeMeseca({
    drzava: null,
    fakture: fakturaUlazi.filter((f) => f.kasni),
    ponavljajuce: [],
  });

  return { godina, mesecIndeks, dogadjajiMeseca, trenutnoKasneFakture };
}

export type PodaciMesecaUGodini = { mesecIndeks: number; dogadjaji: KalendarDogadjaj[] };
export type PodaciGodine = { godina: number; meseci: PodaciMesecaUGodini[] }; // 12 stavki, mesecIndeks 0-11

// Pogled Godina (Korak 10f-5, Kl8/PhKl8) - ISTA logika kao ucitajPodatkeMeseca (sastaviDogadjajeMeseca se
// samo POZIVA 12 puta, ne duplira), ali efikasno: ucitajFaktureUlaze/ucitajPonavljajuceUlaze VEĆ čitaju
// SVE redove odjednom (ne filtriraju po mesecu u samom upitu, isto kao i danas za Mesec pogled) - filter
// po mesecu je ovde samo JS .filter(), bez ponovnih upita; drzava koristi izracunajDrzavuZaGodinu (jedan
// upit za celu godinu) umesto 12x izracunajDrzavuZaMesec. Ukupno: ~4 upita bez obzira na godinu (biznis,
// najnovija odluka, taxPayment cele godine, fakture+ponavljajuće), ne 12x ponovljeno.
export async function ucitajPodatkeGodine(userId: string, godina: number, danas: Date): Promise<PodaciGodine | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const najnovijaOdluka = await ucitajNajnovijuOdluku(biznis.id);
  const drzavaPoMesecu = await izracunajDrzavuZaGodinu(biznis, najnovijaOdluka, godina);

  const fakturaUlazi = await ucitajFaktureUlaze(biznis.id, danas);
  const ponavljajuceUlazi = await ucitajPonavljajuceUlaze(biznis.id);
  const mojiUlazi = await ucitajMojeDogadjajeUlaze(biznis.id);

  const meseci: PodaciMesecaUGodini[] = Array.from({ length: 12 }, (_, mesecIndeks) => ({
    mesecIndeks,
    dogadjaji: sastaviDogadjajeMeseca({
      drzava: drzavaPoMesecu[mesecIndeks],
      fakture: fakturaUlazi.filter((f) => uMesecu(f.rokDatum, godina, mesecIndeks)),
      ponavljajuce: ponavljajuceUlazi.filter((p) => uMesecu(p.datum, godina, mesecIndeks)),
      mojiDogadjaji: mojiUlazi.filter((m) => uMesecu(m.datum, godina, mesecIndeks)),
    }),
  }));

  return { godina, meseci };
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
  const mojiUlazi = await ucitajMojeDogadjajeUlaze(biznis.id);

  const fakture = fakturaUlazi.filter(
    (f) => f.kasni || (f.rokDatum.getTime() >= danasPocetak.getTime() && f.rokDatum.getTime() <= granica.getTime()),
  );
  const ponavljajuce = ponavljajuceUlazi.filter(
    (p) => p.datum.getTime() >= danasPocetak.getTime() && p.datum.getTime() <= granica.getTime(),
  );
  // "Moj događaj" u Listi (odluka, zadatak ne navodi izričito): ISTI 60-dnevni prozor kao ponavljajuće -
  // nema koncept "kasni" (ponavljajuca i drzava ga imaju preko odvojenih grana iznad), zato se ovde ne
  // prikazuju PROŠLI "moj" događaji van prozora (dosledno sa ponavljajuce, koja takođe nema "kasni" granu).
  const mojiDogadjaji = mojiUlazi.filter(
    (m) => m.datum.getTime() >= danasPocetak.getTime() && m.datum.getTime() <= granica.getTime(),
  );

  const dogadjaji: KalendarDogadjaj[] = [
    ...drzavaKandidati.flatMap((drzava) => sastaviDogadjajeMeseca({ drzava, fakture: [], ponavljajuce: [] })),
    ...sastaviDogadjajeMeseca({ drzava: null, fakture, ponavljajuce, mojiDogadjaji }),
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

// "Moj događaj" (Korak 10f-6, zadatak B/C) - detalj za prefil obrasca za izmenu (vlasništvo se provera
// preko businessId poslovnog korisnika, isti princip kao ucitajDetaljFakture preko getInvoiceForUser).
// "datum" OSTAJE sirova UTC-ponoćna vrednost iz baze (BEZ naLokalniDan) - jedini potrošač je
// formatDatumSrpski (PanelDogadjaj.tsx, preko polja "Datum" za prefil), koji (kao i svaki drugi prikaz
// datuma u aplikaciji, videti formatDatum u datum.ts) čita UTC getter-e. naLokalniDan bi ovde pomerio dan
// unazad kad je server u vremenskoj zoni ISPRED UTC (npr. CET) - bio je stvaran bag, uhvaćen ručnom
// proverom obrasca za izmenu.
export type DetaljMog = { id: string; naslov: string; datum: Date; napomena: string | null };

export async function ucitajDetaljMog(userId: string, id: string): Promise<DetaljMog | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const dogadjaj = await prisma.calendarEvent.findFirst({ where: { id, businessId: biznis.id } });
  if (!dogadjaj) return null;

  return { id: dogadjaj.id, naslov: dogadjaj.naslov, datum: dogadjaj.datum, napomena: dogadjaj.napomena };
}

export type RezultatMogDogadjaja =
  | { ok: true; id: string; datum: Date }
  | { ok: false; razlog: string };

// kreirajMojDogadjaj/izmeniMojDogadjaj/obrisiMojDogadjaj (Korak 10f-6, zadatak B) - "biznis" se izvodi
// SAMO iz ulogovanog korisnika (isti princip kao oznaciMesecPlacenim, porez-placanje-db.ts) - izmena/
// brisanje dodatno provere da traženi "id" PRIPADA tom biznisu (findFirst sa businessId, ne findUnique
// po id-u samom) - to je "svaka provera da događaj pripada ulogovanom biznisu" iz zadatka.
export async function kreirajMojDogadjaj(
  userId: string,
  podaci: { naslov: string; datum: Date; napomena: string | null },
): Promise<RezultatMogDogadjaja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma nije pronađena." };

  const dogadjaj = await prisma.calendarEvent.create({
    data: { businessId: biznis.id, naslov: podaci.naslov, datum: podaci.datum, napomena: podaci.napomena },
  });
  return { ok: true, id: dogadjaj.id, datum: naLokalniDan(dogadjaj.datum) };
}

export async function izmeniMojDogadjaj(
  userId: string,
  id: string,
  podaci: { naslov: string; datum: Date; napomena: string | null },
): Promise<RezultatMogDogadjaja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma nije pronađena." };

  const postojeci = await prisma.calendarEvent.findFirst({ where: { id, businessId: biznis.id } });
  if (!postojeci) return { ok: false, razlog: "Događaj ne postoji." };

  const dogadjaj = await prisma.calendarEvent.update({
    where: { id },
    data: { naslov: podaci.naslov, datum: podaci.datum, napomena: podaci.napomena },
  });
  return { ok: true, id: dogadjaj.id, datum: naLokalniDan(dogadjaj.datum) };
}

export type RezultatBrisanjaMog = { ok: true } | { ok: false; razlog: string };

export async function obrisiMojDogadjaj(userId: string, id: string): Promise<RezultatBrisanjaMog> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma nije pronađena." };

  const postojeci = await prisma.calendarEvent.findFirst({ where: { id, businessId: biznis.id } });
  if (!postojeci) return { ok: false, razlog: "Događaj ne postoji." };

  await prisma.calendarEvent.delete({ where: { id } });
  return { ok: true };
}
