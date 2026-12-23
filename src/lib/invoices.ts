// Fakture (Korak 8a, spec 3.4, 7.3, 7.5). Firma se, kao svuda, uzima ISKLJUČIVO preko
// getBusinessForUser(userId), nikad preko id-a iz forme/URL-a, da korisnik A ne može da vidi ni menja
// fakture korisnika B.

import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";
import { getBusinessForUser } from "./business";
import { formatBrojFakture, parseBrojFakture } from "./invoice-numbering";
import { izracunajUkupno, rokFakture } from "./invoice-status";
import { pocetakDanaUtc } from "./datum";
import { posaljiRazvojniMejl } from "./mail";
import { ucitajSablonZaFakturu } from "./invoice-templates-db";
import { izracunajIznosRsd } from "./prihodi";
import { getSrednjiKurs } from "./kursevi/kursevi-db";

export type StavkaUnos = { desc: string; qty: number; price: number };

// Pregled sledećeg broja PRE čuvanja (Korak 8b, forma Nova faktura): čita brojač bez pisanja, da forma
// odmah prikaže predlog broja (frejmovi Fak3/9/20 ga uvek prikazuju popunjenog) - broj se STVARNO
// rezerviše tek pri prvom čuvanju nacrta ili slanju (createInvoiceWithHistory), kao do sada.
export async function pogledajSledeciBroj(businessId: string, datumIzdavanja: Date): Promise<string> {
  const godina = datumIzdavanja.getUTCFullYear();
  const brojac = await prisma.invoiceCounter.findUnique({ where: { businessId_year: { businessId, year: godina } } });
  return formatBrojFakture((brojac?.lastNumber ?? 0) + 1, datumIzdavanja);
}

export type GreskeFaktureForme = Partial<Record<"clientId" | "items" | "dueDays", string>>;

// Validacija forme Nova faktura (Korak 8b, spec 7.4, frejm Fak19) - zajedničko za čuvanje nacrta (gde se
// NE primenjuje, nacrt sme da bude nepotpun) i slanje (gde MORA da prođe bez grešaka).
export function validirajFakturuPolja(podaci: {
  clientId: string | null;
  items: StavkaUnos[];
  dueDays: number;
}): GreskeFaktureForme {
  const errors: GreskeFaktureForme = {};
  if (!podaci.clientId) errors.clientId = "Izaberi klijenta kome šalješ fakturu.";
  if (!podaci.items.some((st) => st.desc.trim() && st.price > 0)) {
    errors.items = "Upiši opis stavke i iznos veći od 0.";
  }
  if (!Number.isFinite(podaci.dueDays) || podaci.dueDays < 1) {
    errors.dueDays = "Rok plaćanja mora biti bar 1 dan.";
  }
  return errors;
}

// Atomski sledeći broj za firmu i GODINU IZDAVANJA (ne "danas") - jedna SQL izjava (INSERT ... ON
// CONFLICT DO UPDATE ... RETURNING), pa dve istovremene fakture ne mogu dobiti isti broj (@@id na
// InvoiceCounter je jedinstveno ograničenje iz zadatka). Mora da se zove UNUTAR iste transakcije u kojoj
// se faktura upisuje, inače rezervisan broj može ostati "vezan" ni za šta ako upis fakture posle pukne.
async function rezervisiSledeciBroj(
  tx: Pick<typeof prisma, "$queryRaw">,
  businessId: string,
  datumIzdavanja: Date,
): Promise<string> {
  const godina = datumIzdavanja.getUTCFullYear();
  const red = await tx.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "invoice_counter" ("businessId", "year", "lastNumber")
    VALUES (${businessId}, ${godina}, 1)
    ON CONFLICT ("businessId", "year")
    DO UPDATE SET "lastNumber" = "invoice_counter"."lastNumber" + 1
    RETURNING "lastNumber"`;
  return formatBrojFakture(red[0].lastNumber, datumIzdavanja);
}

export async function proveriJedinstvenostBroja(
  businessId: string,
  broj: string,
  excludeInvoiceId?: string,
): Promise<boolean> {
  const postojeca = await prisma.invoice.findFirst({
    where: { businessId, number: broj, ...(excludeInvoiceId ? { id: { not: excludeInvoiceId } } : {}) },
  });
  return !postojeca;
}

export type NovaFakturaPodaci = {
  clientId: string;
  currency: string;
  lang: "sr" | "en";
  issueDate: Date;
  dueDays: number;
  accountId?: string | null;
  note?: string | null;
  items: StavkaUnos[];
  // Status i istorijski datumi: za seed podatke (razvojni seed pravi fakture koje su "oduvek" u datom
  // stanju) i za buduću formu (Korak 8b), koja uvek počinje od "nacrt".
  status: "nacrt" | "poslata" | "placena" | "stornirana";
  sentAt?: Date;
  paidDate?: Date;
  voidedAt?: Date;
  // "Prvi ulaz" deo 2 (uvoz podataka) - oznaka uvoza na fakturi I na Income koji ovaj poziv eventualno
  // napravi (grana status:"placena" ispod) - normalni pozivaoci je nikad ne prosleđuju (ostaje null).
  importBatchId?: string | null;
};

// Pravi fakturu SA ODGOVARAJUĆOM istorijom (InvoiceEvent) za zadati status - koristi i buduća forma
// (8b, uvek status:"nacrt") i razvojni seed (scripts/seed-fakture.ts, svi statusi odjednom).
//
// tx (opciono, "Prvi ulaz" deo 2 - uvoz podataka): kad je prosleđen, NE otvara se nova
// prisma.$transaction (ne mogu da se ugnezde) - koristi se DATA transakcija pozivaoca, da ceo uvoz (više
// faktura odjednom) ostane JEDNA transakcija (zadatak: "jedna transakcija po uvozu"), bez dupliranja ovog
// upisa na drugom mestu.
export async function createInvoiceWithHistory(
  businessId: string,
  podaci: NovaFakturaPodaci,
  tx?: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
) {
  if (tx) return upisiFakturuSaIstorijom(tx, businessId, podaci);
  return prisma.$transaction((noviTx) => upisiFakturuSaIstorijom(noviTx, businessId, podaci));
}

type TxKlijent = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function upisiFakturuSaIstorijom(tx: TxKlijent, businessId: string, podaci: NovaFakturaPodaci) {
  const broj = await rezervisiSledeciBroj(tx, businessId, podaci.issueDate);

  const faktura = await tx.invoice.create({
    data: {
      businessId,
      clientId: podaci.clientId,
      number: broj,
      currency: podaci.currency,
      lang: podaci.lang,
      issueDate: podaci.issueDate,
      dueDays: podaci.dueDays,
      accountId: podaci.accountId ?? null,
      note: podaci.note ?? null,
      status: podaci.status,
      sentAt: podaci.sentAt ?? null,
      paidDate: podaci.paidDate ?? null,
      voidedAt: podaci.voidedAt ?? null,
      importBatchId: podaci.importBatchId ?? null,
      items: {
        create: podaci.items.map((st, i) => ({
          desc: st.desc,
          qty: st.qty,
          price: st.price,
          redosled: i,
        })),
      },
    },
  });

  const dogadjaji: { tip: string; datum: Date }[] = [{ tip: "napravljena", datum: podaci.issueDate }];
  if (podaci.status !== "nacrt") dogadjaji.push({ tip: "poslata", datum: podaci.sentAt ?? podaci.issueDate });
  if (podaci.status === "placena") dogadjaji.push({ tip: "placena", datum: podaci.paidDate! });
  if (podaci.status === "stornirana") dogadjaji.push({ tip: "stornirana", datum: podaci.voidedAt! });
  await tx.invoiceEvent.createMany({
    data: dogadjaji.map((d) => ({ invoiceId: faktura.id, tip: d.tip, datum: d.datum })),
  });

  if (podaci.status === "placena") {
    const ukupno = podaci.items.reduce((z, st) => z + (st.qty || 1) * (st.price || 0), 0);
    await tx.income.create({
      data: {
        businessId,
        invoiceId: faktura.id,
        date: podaci.paidDate!,
        currency: podaci.currency,
        amount: ukupno,
        kind: podaci.currency === "RSD" ? "dinarski" : "devizni",
        source: "rucno",
        importBatchId: podaci.importBatchId ?? null,
      },
    });
  }

  return faktura;
}

function ukljuciSve() {
  return {
    client: true,
    account: true,
    items: { orderBy: { redosled: "asc" as const } },
    events: { orderBy: { datum: "asc" as const } },
    incomes: true,
  };
}

export async function getInvoicesForUser(userId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return [];
  return prisma.invoice.findMany({
    where: { businessId: biznis.id },
    include: { client: true, items: true },
    orderBy: { issueDate: "desc" },
  });
}

export async function getInvoiceForUser(userId: string, invoiceId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: biznis.id },
    include: ukljuciSve(),
  });
}

export type OtvorenaFakturaZaPovezivanje = {
  id: string;
  number: string;
  clientName: string;
  currency: string;
  amount: number;
  issueDate: Date;
};

// Fakture koje "čekaju uplatu" (Korak 8e, lista za ručno povezivanje priliva, Mb20-23) - SAMO status
// "poslata" (zadatak, dopuna: nacrt se ovde ne nudi - klijent još ne zna za nju, čeka na editovanje/slanje,
// ne na uplatu), SVE VALUTE (za razliku od dosadašnjeg getUnpaidInvoicesForCurrency koji je ovo zamenilo i
// filtrirao samo istu valutu - sada se druga valuta prikazuje uz upozorenje, ne izostavlja,
// rasporediFaktureZaPovezivanje je ta logika). amount je zbir stavki (izracunajUkupno), u najmanjoj
// jedinici valute fakture.
export async function getOtvoreneFaktureZaPovezivanje(userId: string): Promise<OtvorenaFakturaZaPovezivanje[]> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return [];
  const fakture = await prisma.invoice.findMany({
    where: { businessId: biznis.id, status: "poslata" },
    include: { client: { select: { name: true } }, items: true },
    orderBy: { issueDate: "desc" },
  });
  return fakture.map((f) => ({
    id: f.id,
    number: f.number,
    clientName: f.client.name,
    currency: f.currency,
    amount: izracunajUkupno(f.items),
    issueDate: f.issueDate,
  }));
}

async function nadjiFakturuKorisnika(userId: string, invoiceId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return prisma.invoice.findFirst({ where: { id: invoiceId, businessId: biznis.id } });
}

export type OznaciPlacenomRezultat = { ok: true } | { ok: false; razlog: string };

// Kurs NBS na dan uplate (zadatak tačka 2, ista logika kao dijalog "Stigla je uplata?") - mrežni poziv,
// zato se zove PRE prisma.$transaction (isti obrazac kao izvrsiOznacavanjePoslatim: network call ne sme
// da drži transakciju otvorenu). null za dinarski (nema kurs - RSD protivvrednost je sam iznos) i kad NBS
// kurs nije dostupan (nikad ne baca, ista odluka kao predloziKursAction).
export async function pripremiKursZaPotvrdu(
  currency: string,
  kind: "devizni" | "dinarski",
  amount: number,
  datumUplate: Date,
): Promise<{ rate: number | null; amountRsd: number | null }> {
  if (kind !== "devizni") return { rate: null, amountRsd: amount };
  const kurs = await getSrednjiKurs(currency, datumUplate).catch(() => null);
  if (!kurs) return { rate: null, amountRsd: null };
  return { rate: kurs.rate, amountRsd: izracunajIznosRsd(amount, kurs.rate) };
}

// "Prihod na čekanju" (zadatak tačka 4) - deljeno između markInvoicePaid (ispod) i bank-emails-odobri-db.ts
// (mejl banke koji odgovara fakturi): AKO faktura već ima prihod "na_cekanju" (nastao pri slanju, režim
// "na_cekanju" ili "odmah"), OVAJ put ga potvrđuje umesto da pravi drugi (nema duplog prihoda, zadatak).
// AKO je prihod već "potvrdjen" (upisan odmah pri slanju, režim "odmah"), ništa se ne pravi - faktura se
// samo zatvara. Jedino kad prihoda UOPŠTE nema (režim "rucno", ili dinarska faktura) se pravi nov, kao do
// sada. Poziva se UNUTAR iste transakcije kao i promena statusa fakture (tx, ne prisma direktno) - isti
// razlog kao rezervisiSledeciBroj (sve ili ništa) - zato rate/amountRsd dolaze VEĆ izračunati
// (pripremiKursZaPotvrdu iznad, pozvano PRE $transaction), ova funkcija ne radi mrežne pozive.
export async function potvrdiIliKreirajPrihodZaFakturu(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    invoiceId: string;
    currency: string;
    amount: number;
    kind: "devizni" | "dinarski";
    source: "rucno" | "mejl_banke";
    datumUplate: Date;
    rate: number | null;
    amountRsd: number | null;
    // Samo za granu "pravi nov" ispod (mejl banke bez postojećeg prihoda na čekanju) - izostavljeno (null)
    // se ignoriše na potvrdi postojećeg (ta dva polja se tamo ne diraju, videti schema.prisma Income).
    clientId?: string | null;
    partijaKnjizenja?: string | null;
  },
): Promise<void> {
  const postojeci = await tx.income.findFirst({ where: { invoiceId: params.invoiceId } });
  if (postojeci?.status === "potvrdjen") return;

  if (postojeci?.status === "na_cekanju") {
    // updateMany uslovljen status="na_cekanju" (isti obrazac kao potvrdiUvoz) - race (dupli klik/dva taba)
    // ovde ionako ne može da napravi DRUGI prihod, count=0 samo znači da je neko drugi stigao prvi.
    await tx.income.updateMany({
      where: { id: postojeci.id, status: "na_cekanju" },
      data: { status: "potvrdjen", date: params.datumUplate, rate: params.rate, amountRsd: params.amountRsd },
    });
    return;
  }

  await tx.income.create({
    data: {
      businessId: params.businessId,
      invoiceId: params.invoiceId,
      clientId: params.clientId ?? null,
      date: params.datumUplate,
      currency: params.currency,
      amount: params.amount,
      rate: params.rate,
      amountRsd: params.amountRsd,
      kind: params.kind,
      source: params.source,
      partijaKnjizenja: params.partijaKnjizenja ?? null,
      status: "potvrdjen",
    },
  });
}

// Ručno "Označi kao plaćenu" (spec 6.7, tačka 4): dozvoljeno kad uplata nije stigla preko mejla banke.
// Potvrđuje prihod "na čekanju" ako postoji (zadatak "Prihod na čekanju"), inače pravi nov sa izvorom
// "rucno" (kao do sada).
export async function markInvoicePaid(
  userId: string,
  invoiceId: string,
  datumUplate: Date,
): Promise<OznaciPlacenomRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "Faktura ne postoji." };
  if (faktura.status === "stornirana") return { ok: false, razlog: "Stornirana faktura ne može da se označi kao plaćena." };
  if (faktura.status === "placena") return { ok: false, razlog: "Faktura je već plaćena." };

  const stavke = await prisma.invoiceItem.findMany({ where: { invoiceId: faktura.id } });
  const ukupno = stavke.reduce((z, st) => z + st.qty * st.price, 0);
  const kind = faktura.currency === "RSD" ? "dinarski" : "devizni";

  // Kurs se traži SAMO kad stvarno postoji prihod "na čekanju" da se potvrdi (zadatak tačka 2/4) - obična
  // nova ("rucno") kreacija zadržava postojeće ponašanje (rate/amountRsd null za devizni, videti komentar
  // na Income.rate u schema.prisma) - ovaj task ne menja TO ponašanje, samo dodaje potvrdu postojećeg.
  const postojeciPrihod = await prisma.income.findFirst({ where: { invoiceId: faktura.id } });
  const { rate, amountRsd } =
    postojeciPrihod?.status === "na_cekanju"
      ? await pripremiKursZaPotvrdu(faktura.currency, kind, ukupno, datumUplate)
      : { rate: null, amountRsd: null };

  await prisma.$transaction(async (tx) => {
    // dirano (Poništavanje uvoza, uvoz-podataka/uvoz-ponisti.ts): "placena" ručno POSLE uvoza - različito
    // od uvoza koji fakturu upisuje direktno kao "placena" (tad se ovaj kod uopšte ne poziva).
    await tx.invoice.update({
      where: { id: faktura.id },
      data: { status: "placena", paidDate: datumUplate, dirano: "placena" },
    });
    await tx.invoiceEvent.create({ data: { invoiceId: faktura.id, tip: "placena", datum: datumUplate } });
    await potvrdiIliKreirajPrihodZaFakturu(tx, {
      businessId: faktura.businessId,
      invoiceId: faktura.id,
      currency: faktura.currency,
      amount: ukupno,
      kind,
      source: "rucno",
      datumUplate,
      rate,
      amountRsd,
    });
  });

  return { ok: true };
}

export type StorniranjeRezultat =
  | { ok: true }
  | { ok: false; razlog: "vec_stornirana" | "ne_postoji" }
  | { ok: false; razlog: "placena_treba_potvrdu" };

// Storniranje (spec 6.9): "Ako je faktura već plaćena, storniranje zahteva dodatnu potvrdu da se uplata
// uklanja iz prihoda" - u 8a NE dozvoljavamo direktno storno plaćene fakture (blokiramo i objašnjavamo),
// vodič za povraćaj/storno+nova faktura je van obima ovog koraka (nema chat/AI tok još).
export async function voidInvoice(
  userId: string,
  invoiceId: string,
  obavestiMejlom: boolean,
): Promise<StorniranjeRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "ne_postoji" };
  if (faktura.status === "stornirana") return { ok: false, razlog: "vec_stornirana" };
  if (faktura.status === "placena") return { ok: false, razlog: "placena_treba_potvrdu" };

  const sad = new Date();
  await prisma.$transaction([
    // dirano (Poništavanje uvoza): uvoz nikad ne pravi fakturu direktno kao "stornirana" - ovaj status je
    // uvek znak stvarne korisnikove akcije.
    prisma.invoice.update({
      where: { id: faktura.id },
      data: { status: "stornirana", voidedAt: sad, voidNotifyClient: obavestiMejlom, dirano: "stornirana" },
    }),
    prisma.invoiceEvent.create({ data: { invoiceId: faktura.id, tip: "stornirana", datum: sad } }),
    // "Prihod na čekanju" (zadatak tačka 4): briše prihod koji je JOŠ na čekanju (nikad nije ušao u
    // limit/zbir, zato brisanje ne menja ništa drugo). Prihod "potvrdjen" (npr. režim "odmah", upisan pri
    // slanju PRE nego što je faktura ikad "placena" - storno iznad je dozvoljen jer je status i dalje
    // "poslata") se NE dira, kao do sada (deleteMany bez uslova na status bi obrisao i njega - zato
    // isključivo "na_cekanju" u where-u).
    prisma.income.deleteMany({ where: { invoiceId: faktura.id, status: "na_cekanju" } }),
  ]);

  if (obavestiMejlom) {
    const klijent = await prisma.client.findUnique({ where: { id: faktura.clientId } });
    // Klijent bez sačuvanog mejla (zadatak Korak 8b ispravka) - nema kome da se pošalje, obaveštenje se
    // tiho preskače (storniranje samo po sebi i dalje uspeva, to nije deo ovog zahteva).
    if (klijent?.billingEmail) {
      await posaljiRazvojniMejl(
        klijent.billingEmail,
        `Faktura ${faktura.number} je stornirana`,
        `Faktura ${faktura.number} je stornirana i više ne važi.`,
      );
    }
  }

  return { ok: true };
}

export async function sendReminder(userId: string, invoiceId: string): Promise<boolean> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return false;

  const klijent = await prisma.client.findUnique({ where: { id: faktura.clientId } });
  const sad = new Date();
  await prisma.$transaction([
    prisma.invoiceEvent.create({ data: { invoiceId: faktura.id, tip: "podsetnik_poslat", datum: sad } }),
    // dirano (Poništavanje uvoza): podsetnik ne menja nijedno drugo polje fakture - bez ovoga bi ostala
    // nerazlučiva od uvoza (uvoz nikad ne šalje podsetnik).
    prisma.invoice.update({ where: { id: faktura.id }, data: { dirano: "podsetnik_poslat" } }),
  ]);
  if (klijent?.billingEmail) {
    await posaljiRazvojniMejl(
      klijent.billingEmail,
      `Reminder: invoice ${faktura.number}`,
      `Podsetnik: faktura ${faktura.number} čeka uplatu. U prilogu je PDF fakture (razvojni režim: prilog se ne generiše stvarno).`,
    );
  }
  return true;
}

export type PodaciIzmeneFakture = {
  clientId: string;
  currency: string;
  lang: "sr" | "en";
  dueDays: number;
  accountId?: string | null;
  note?: string | null;
  items: StavkaUnos[];
};

export type AzuriranjeFaktureRezultat = { ok: true } | { ok: false; razlog: string };

// Izmena postojeće fakture (Korak 8b): koristi i autosave/"Sačuvaj nacrt" nad VEĆ sačuvanim nacrtom, i
// "Izmeni fakturu" nad već poslatom (spec 6.9: dozvoljeno, uz upozorenje u formi - ovde se samo primenjuje
// izmena). Broj, status, issueDate i istorijski datumi se NE diraju ovde - issueDate i broj su zaključani
// od prvog čuvanja (spec 7.4: "broj... rezerviše tek pri slanju ili čuvanju nacrta, ne pri otvaranju
// forme"), status/sentAt menjaju isključivo sendInvoice/markInvoicePaid/voidInvoice.
export async function updateInvoiceWithItems(
  userId: string,
  invoiceId: string,
  podaci: PodaciIzmeneFakture,
): Promise<AzuriranjeFaktureRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "Faktura ne postoji." };
  if (faktura.status === "placena" || faktura.status === "stornirana") {
    return { ok: false, razlog: "Plaćena ili stornirana faktura ne može da se menja." };
  }

  await prisma.$transaction([
    prisma.invoiceItem.deleteMany({ where: { invoiceId } }),
    prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        clientId: podaci.clientId,
        currency: podaci.currency,
        lang: podaci.lang,
        dueDays: podaci.dueDays,
        accountId: podaci.accountId ?? null,
        note: podaci.note ?? null,
        items: {
          create: podaci.items.map((st, i) => ({ desc: st.desc, qty: st.qty, price: st.price, redosled: i })),
        },
        // dirano (Poništavanje uvoza): i nacrt napravljen normalnim putem prolazi ovuda (bezopasno - nema
        // importBatchId, poništaj ga nikad ne čita), ali ovo je JEDINA izmena uvezene fakture koja ne menja
        // ni status ni događaje ni uplatu - bez eksplicitne oznake bi ostala nerazlučiva od netaknute.
        dirano: "izmenjena",
      },
    }),
  ]);

  return { ok: true };
}

export type NacrtRezultat = { ok: true; id: string; broj: string } | { ok: false; razlog: string };

// Čuva nacrt - pravi novu fakturu (prvi put, broj se tad rezerviše) ili ažurira postojeću (bez diranja
// broja). Koristi i automatsko čuvanje i dugme "Sačuvaj nacrt" (Korak 8b, tačka 3).
export async function sacuvajNacrt(
  userId: string,
  postojeciId: string | null,
  podaci: PodaciIzmeneFakture,
): Promise<NacrtRezultat> {
  if (postojeciId) {
    const rezultat = await updateInvoiceWithItems(userId, postojeciId, podaci);
    if (!rezultat.ok) return rezultat;
    const osvezena = await nadjiFakturuKorisnika(userId, postojeciId);
    if (!osvezena) return { ok: false, razlog: "Faktura ne postoji." };
    return { ok: true, id: osvezena.id, broj: osvezena.number };
  }

  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const faktura = await createInvoiceWithHistory(biznis.id, {
    clientId: podaci.clientId,
    currency: podaci.currency,
    lang: podaci.lang,
    issueDate: pocetakDanaUtc(),
    dueDays: podaci.dueDays,
    accountId: podaci.accountId,
    note: podaci.note,
    items: podaci.items,
    status: "nacrt",
  });
  return { ok: true, id: faktura.id, broj: faktura.number };
}

export type SlanjePodaci = {
  id: string;
  broj: string;
  klijentIme: string;
  billingEmail: string;
  ukupno: number;
  valuta: string;
  rok: Date;
};

export type SlanjeFaktureRezultat = { ok: true; podaci: SlanjePodaci } | { ok: false; razlog: string };

// Slanje fakture (Korak 8b, spec 8.1, tačka 6): atomski prelaz nacrt->poslata preko updateMany sa
// WHERE status='nacrt' - ako je faktura u međuvremenu (dupli klik) VEĆ poslata, count je 0 i mejl se NE
// šalje ponovo (bez dvostrukog mejla), ali se potvrda ipak vraća korisniku kao uspeh. Mejl servis još ne
// postoji (zadatak, tačka 6) - koristi se ista razvojna funkcija kao svuda u aplikaciji (posaljiRazvojniMejl),
// koja samo ispisuje "[RAZVOJNI REŽIM]" u terminal.
// prijemnaAdresa (zadatak Korak 8b ispravka, tačka 4): kad klijent nema sačuvan mejl, ekran slanja trazi
// RUČAN unos adrese pre slanja - ovde se samo koristi za TU jednu poruku, ne čuva se trajno na klijentu
// (korisnik nije tražio da se profil klijenta menja usput).
export async function sendInvoice(
  userId: string,
  invoiceId: string,
  prijemnaAdresa?: string,
): Promise<SlanjeFaktureRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "Faktura ne postoji." };
  if (faktura.status !== "nacrt" && faktura.status !== "poslata") {
    return { ok: false, razlog: "Faktura ne može da se pošalje u ovom stanju." };
  }

  const postojeca = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { client: true } });
  const adresaZaSlanje = postojeca.client.billingEmail?.trim() || prijemnaAdresa?.trim();
  if (!adresaZaSlanje || !adresaZaSlanje.includes("@")) {
    return { ok: false, razlog: "Klijent nema sačuvan mejl - upiši ispravnu adresu pre slanja." };
  }

  const sad = new Date();
  let prvoSlanjeUspelo = false;
  if (faktura.status === "nacrt") {
    // Zamrzavanje izgleda (Korak 8d-2, odluka 1; biranje po pravilu dodele dodato u 8d-7b): pri PRVOM
    // slanju se u fakturu upiše kopija šablona koji TADA važi za ovog klijenta/valutu/jezik (isto što i
    // pregled nacrta pokazuje, ucitajSablonZaFakturu - WYSIWYG), da kasnija izmena šablona ili pravila ne
    // promeni izgled već poslate fakture. "Pošalji ponovo" (resendInvoice) ovo NE dira.
    const sablon = await ucitajSablonZaFakturu({
      businessId: faktura.businessId,
      templateSnapshot: null,
      clientId: faktura.clientId,
      currency: faktura.currency,
      lang: faktura.lang,
    });
    const rezultat = await prisma.invoice.updateMany({
      where: { id: invoiceId, status: "nacrt" },
      data: { status: "poslata", sentAt: sad, templateSnapshot: sablon },
    });
    prvoSlanjeUspelo = rezultat.count === 1;
    if (prvoSlanjeUspelo) {
      await prisma.invoiceEvent.create({ data: { invoiceId, tip: "poslata", datum: sad } });
    }
  }

  const puna = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { client: true, items: true, business: true },
  });

  if (faktura.status === "nacrt") {
    const imeFirme = `${(puna.business.ownerName || "").trim()} ${puna.business.name}`.trim();
    await posaljiRazvojniMejl(
      adresaZaSlanje,
      `Invoice ${puna.number} from ${imeFirme}`,
      `Faktura ${puna.number} je poslata. PDF: /api/fakture/${puna.id}/pdf (razvojni režim: prilog se ne šalje stvarno).`,
    );
  }

  // "Prihod na čekanju" (zadatak tačka 1/4): SAMO devizne fakture, SAMO pri PRVOM slanju koje je OVAJ
  // poziv stvarno izvršio (prvoSlanjeUspelo - na race/dupli klik se ne ponavlja, isti uslov kao
  // invoiceEvent iznad). Dinarski tok i režim "rucno" se NE diraju (zadatak tačka 4) - prihod i dalje
  // nastaje tek kad uplata stvarno stigne (markInvoicePaid/mejl banke), kao do sada. Ponavljajuće fakture
  // (generisiPonavljajuceFakture) zovu OVU istu funkciju da pošalju fakturu, pa automatski prate isto
  // podešavanje bez posebne kuke (zadatak tačka 4, "ponavljajuće fakture... prate isto podešavanje").
  if (prvoSlanjeUspelo && puna.currency !== "RSD") {
    const ukupnoPrihoda = izracunajUkupno(puna.items);
    if (puna.business.prihodUpisivanjeMode === "na_cekanju") {
      await prisma.income.create({
        data: {
          businessId: puna.businessId,
          invoiceId: puna.id,
          date: puna.issueDate,
          currency: puna.currency,
          amount: ukupnoPrihoda,
          kind: "devizni",
          source: "rucno",
          status: "na_cekanju",
        },
      });
    } else if (puna.business.prihodUpisivanjeMode === "odmah") {
      const { rate, amountRsd } = await pripremiKursZaPotvrdu(puna.currency, "devizni", ukupnoPrihoda, sad);
      // Bug nađen e2e testom (Korak "Prihod na čekanju"): date MORA biti ponoć UTC (pocetakDanaUtc), ne
      // sad sa vremenom dana - izracunajPausalniLimit/"poslednjih 12 meseci" poredi sa danas=pocetakDanaUtc()
      // (knjiga-prihoda/page.tsx), pa bi prihod upisan POSLE ponoći istog dana ispao van limita za ceo taj
      // dan (datum > danas). potvrdiUplatu/markInvoicePaid već dobijaju datum bez vremena dana (iz forme) -
      // ovde je isto potrebno izvesti eksplicitno jer "sad" dolazi iz new Date() na vrhu sendInvoice.
      await prisma.income.create({
        data: {
          businessId: puna.businessId,
          invoiceId: puna.id,
          date: pocetakDanaUtc(sad),
          currency: puna.currency,
          amount: ukupnoPrihoda,
          rate,
          amountRsd,
          kind: "devizni",
          source: "rucno",
          status: "potvrdjen",
        },
      });
    }
  }

  return {
    ok: true,
    podaci: {
      id: puna.id,
      broj: puna.number,
      klijentIme: puna.client.name,
      billingEmail: adresaZaSlanje,
      ukupno: izracunajUkupno(puna.items),
      valuta: puna.currency,
      rok: rokFakture(puna.issueDate, puna.dueDays),
    },
  };
}

// "Pošalji ponovo" (Korak 8d ispravka, zadatak tačka 3) - za VEĆ poslatu ili plaćenu fakturu: isti ekran
// slanja (ista komponenta InvoiceSendStage, rezim="ponovo"), ali ovo NIJE prvo slanje (sendInvoice) - broj,
// status, rok i stavke se uopšte ne diraju (nema sacuvajNacrt/updateMany prelaza statusa), samo se upiše
// NOVI događaj u Istoriju i ponovo pošalje razvojni mejl. Prototip/okviri Fak11/Fak12 ne definišu ponašanje
// za ponovno slanje (prototip "Pošalji ponovo" je samo toast bez stvarnog toka) - ovo je napravljeno tačno
// po opisu iz zadatka.
export async function resendInvoice(
  userId: string,
  invoiceId: string,
  prijemnaAdresa?: string,
): Promise<SlanjeFaktureRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "Faktura ne postoji." };
  if (faktura.status !== "poslata" && faktura.status !== "placena") {
    return { ok: false, razlog: "Faktura mora prvo da bude poslata." };
  }

  const puna = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { client: true, items: true, business: true },
  });
  const adresaZaSlanje = puna.client.billingEmail?.trim() || prijemnaAdresa?.trim();
  if (!adresaZaSlanje || !adresaZaSlanje.includes("@")) {
    return { ok: false, razlog: "Klijent nema sačuvan mejl - upiši ispravnu adresu pre slanja." };
  }

  const sad = new Date();
  await prisma.$transaction([
    prisma.invoiceEvent.create({ data: { invoiceId, tip: "ponovo_poslata", datum: sad } }),
    // dirano (Poništavanje uvoza): isti razlog kao sendReminder - "ponovo_poslata" ne menja nijedno drugo
    // polje fakture, uvoz ga nikad ne upisuje.
    prisma.invoice.update({ where: { id: invoiceId }, data: { dirano: "ponovo_poslata" } }),
  ]);

  const imeFirme = `${(puna.business.ownerName || "").trim()} ${puna.business.name}`.trim();
  await posaljiRazvojniMejl(
    adresaZaSlanje,
    `Invoice ${puna.number} from ${imeFirme}`,
    `Faktura ${puna.number} je ponovo poslata. PDF: /api/fakture/${puna.id}/pdf (razvojni režim: prilog se ne šalje stvarno).`,
  );

  return {
    ok: true,
    podaci: {
      id: puna.id,
      broj: puna.number,
      klijentIme: puna.client.name,
      billingEmail: adresaZaSlanje,
      ukupno: izracunajUkupno(puna.items),
      valuta: puna.currency,
      rok: rokFakture(puna.issueDate, puna.dueDays),
    },
  };
}

export type PromenaBrojaRezultat = { ok: true } | { ok: false; razlog: string };

// Ručna promena broja (spec 8.2, zadatak tačka 5): format + jedinstvenost unutar firme. Godina i mesec u
// unetom broju moraju odgovarati STVARNOM datumu izdavanja (broj je po definiciji vezan za taj datum -
// vidi formatBrojFakture), inače bi ručni unos mogao da napravi besmislen broj. Ako je uneti redni broj
// veći od trenutnog brojača za tu godinu, brojač se pomera napred da budući automatski brojevi ne upadnu
// u isti broj kasnije (najbolji napor - nije atomski protiv istovremene ručne izmene, retka akcija).
export async function promeniBrojFakture(
  userId: string,
  invoiceId: string,
  noviBroj: string,
): Promise<PromenaBrojaRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "Faktura ne postoji." };
  if (faktura.status === "placena" || faktura.status === "stornirana") {
    return { ok: false, razlog: "Broj ne može da se menja na plaćenoj ili storniranoj fakturi." };
  }

  const parsirano = parseBrojFakture(noviBroj);
  if (!parsirano) return { ok: false, razlog: "Broj mora biti u obliku N/GG-M, na primer 25/26-11." };

  const godina = faktura.issueDate.getUTCFullYear();
  const ocekivanaGodina2 = String(godina).slice(-2);
  const ocekivaniMesec = faktura.issueDate.getUTCMonth() + 1;
  if (parsirano.godina2 !== ocekivanaGodina2 || parsirano.mesec !== ocekivaniMesec) {
    return {
      ok: false,
      razlog: `Godina i mesec u broju moraju odgovarati datumu izdavanja (${ocekivanaGodina2}-${ocekivaniMesec}).`,
    };
  }

  const slobodan = await proveriJedinstvenostBroja(faktura.businessId, noviBroj, faktura.id);
  if (!slobodan) return { ok: false, razlog: `Broj ${noviBroj} je već zauzet.` };

  await prisma.$transaction(async (tx) => {
    // dirano (Poništavanje uvoza): ručna promena broja ne menja status/događaje/uplatu - isti razlog kao
    // updateInvoiceWithItems.
    await tx.invoice.update({ where: { id: faktura.id }, data: { number: noviBroj, dirano: "broj_promenjen" } });
    const trenutni = await tx.invoiceCounter.findUnique({
      where: { businessId_year: { businessId: faktura.businessId, year: godina } },
    });
    if ((trenutni?.lastNumber ?? 0) < parsirano.redniBroj) {
      await tx.invoiceCounter.upsert({
        where: { businessId_year: { businessId: faktura.businessId, year: godina } },
        update: { lastNumber: parsirano.redniBroj },
        create: { businessId: faktura.businessId, year: godina, lastNumber: parsirano.redniBroj },
      });
    }
  });

  return { ok: true };
}

export type BrisanjeNacrtaRezultat = { ok: true } | { ok: false; razlog: string };

// Brisanje nacrta (spec 8.2): broj se vraća u optok SAMO ako je bio poslednji dodeljen u toj godini -
// CAS (compare-and-swap) preko WHERE lastNumber=očekivano u updateMany, da konkurentno dodeljen noviji
// broj ne bude "pojeden" netačnim vraćanjem.
export async function removeDraftInvoice(userId: string, invoiceId: string): Promise<BrisanjeNacrtaRezultat> {
  const faktura = await nadjiFakturuKorisnika(userId, invoiceId);
  if (!faktura) return { ok: false, razlog: "Faktura ne postoji." };
  if (faktura.status !== "nacrt") return { ok: false, razlog: "Samo nacrt može da se obriše ovde." };

  const parsirano = parseBrojFakture(faktura.number);

  await prisma.$transaction(async (tx) => {
    await tx.invoice.delete({ where: { id: faktura.id } });
    if (parsirano) {
      const godina = faktura.issueDate.getUTCFullYear();
      await tx.invoiceCounter.updateMany({
        where: { businessId: faktura.businessId, year: godina, lastNumber: parsirano.redniBroj },
        data: { lastNumber: { decrement: 1 } },
      });
    }
  });

  return { ok: true };
}
