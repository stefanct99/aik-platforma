// Poništavanje uvoza podataka (Podešavanja > Povezivanje, zadatak "Poništavanje uvoza podataka") - briše
// SAMO ono što je uvoz upisao i što korisnik NIJE dirao posle uvoza (pravilo odobreno u zadatku). Sve
// provere vlasništva idu preko getBusinessForUser (isti princip kao invoices.ts/prihodi-db.ts) i SVI
// upiti nad fakturama/uplatama/ponavljajućim su ograničeni i po importBatchId I po businessId - nema
// IDOR-a čak ni ako bi neko pogodio tuđi importBatchId.
//
// "Dirano" (tačka 4 zadatka) - PRECIZNA pravila, upisana EKSPLICITNO (kolona `dirano` na sve tri
// tabele, popunjena u invoices.ts/bank-emails-odobri-db.ts/prihodi-db.ts/recurring-invoices.ts u trenutku
// stvarne izmene), NE izvedena iz updatedAt/createdAt poređenja - ta dva polja NISU pouzdan signal ovde:
// `updatedAt` (Prisma @updatedAt) se upisuje preko RAZLIČITOG mehanizma od `createdAt` (@default(now()),
// DB CURRENT_TIMESTAMP = početak transakcije) - u transakciji koja upisuje mnogo redova (potvrdiUvoz),
// `updatedAt` svakog reda je vrednost "sad" u trenutku TOG INSERT-a, koja je UVEK >= `createdAt` (početak
// transakcije), i to VAŽI I ZA NETAKNUTE redove - dakle "updatedAt > createdAt" ne razlikuje dirano od
// nedirano, ni uz bilo kakvu toleranciju (stvarna korisnička izmena može da se desi i koji milisekund
// posle uvoza, isto brzo kao razlika između createdAt/updatedAt pri samom upisu). Zato eksplicitna kolona.
//
// Pravila po tipu (videti izveštaj za potpuno obrazloženje):
// - Invoice.dirano se upisuje u TAČNO 6 mesta (sva već postoje, ovaj zadatak ih samo dopunjuje):
//   markInvoicePaid, voidInvoice, updateInvoiceWithItems, promeniBrojFakture, sendReminder,
//   resendInvoice (invoices.ts), i odobravanje mejla banke uparenog sa POSTOJEĆOM fakturom
//   (bank-emails-odobri-db.ts, treći način da faktura postane "placena" posle uvoza). NIJE dirano ako
//   nijedna od njih nije pozvana - uvoz sam nikad ne upisuje dirano (ostaje null).
// - Income.dirano se upisuje SAMO u ispraviPrihod (prihodi-db.ts, ručna ispravka kursa/opisa). NAMERNO
//   se ne upisuje u popuniKurseveKojiNedostaju (kursevi-db.ts) - taj automatski upis kursa je deo SAMOG
//   uvoza (odloženo van transakcije zbog mreže), ne korisnikova izmena. Brisanje uplate (obrisiPrihod)
//   nema šta da obeleži - red prosto nestane i poništaj ga više ne nalazi (bezopasno, ne broji se nigde).
// - RecurringInvoice.dirano se upisuje u updateRecurringInvoice i postaviStatusPonavljajuce
//   (recurring-invoices.ts), potonje čak i kad se status vrati nazad na "pauzirana" (odluka: korisnik je
//   ipak eksplicitno interagovao). "Nije iz nje generisana nijedna faktura" se ne proverava posebno - nema
//   kolone koja povezuje generisanu Invoice nazad na RecurringInvoice (šema), ali generisanje ZAHTEVA
//   status "aktivna" (recurring-status.ts proveriPonavljanje), pa je već pokriveno time što AKTIVACIJA
//   sama po sebi upisuje dirano="aktivirana" - predlog koji je i dalje "pauzirana" nikad nije mogao da
//   generiše fakturu.
// - Zavisnost faktura<->uplata (tačka 4, "ako brisanje jedne zavisi od stavke koja ostaje"): faktura
//   upisana kao "placena" PRI UVOZU ima tačno jednu Income sa ISTIM importBatchId (invoices.ts,
//   createInvoiceWithHistory). Ako JEDNA strana tog para ostaje (dirana), ostaje i druga - nikad se ne
//   briše faktura dok joj uplata ostaje, ni obrnuto (proceniUcesnike ispod).
import { prisma } from "../prisma";
import { getBusinessForUser } from "../business";
import type { BrojStavki, GrupaRazloga, KarticaUvozaPodataka, PregledPonistavanjaUvoza, RezultatPonistavanjaUvoza } from "./uvoz-ponisti-tekst";

// Tekst/tipovi su u uvoz-ponisti-tekst.ts (BEZ Prisma uvoza - videti komentar tamo zašto) - ovaj fajl ih
// ponovo izvozi da pozivaoci (testovi, server akcije) i dalje mogu sve da uvezu sa JEDNOG mesta; KLIJENTSKE
// komponente (PovezivanjeTab.tsx, PonistiUvozDialog.tsx) uvoze DIREKTNO iz uvoz-ponisti-tekst.ts, nikad
// odavde.
export type { BrojStavki, GrupaRazloga, KarticaUvozaPodataka, PregledPonistavanjaUvoza, RezultatPonistavanjaUvoza };
export {
  formatDatumUvoza,
  porukaUvozOd,
  porukaUvozOdKratko,
  porukaObrisano,
  porukaOstalo,
} from "./uvoz-ponisti-tekst";

// Isti obrazac kao TxKlijent u invoices.ts - funkcija radi i direktno (pregled) i unutar tx (izvrši).
type TxKlijent = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type Klijent = typeof prisma | TxKlijent;

async function ucitajUcesnike(klijent: Klijent, importBatchId: string, businessId: string) {
  const [fakture, uplate, ponavljajuce] = await Promise.all([
    klijent.invoice.findMany({
      where: { importBatchId, businessId },
      select: { id: true, status: true, dirano: true },
    }),
    klijent.income.findMany({
      where: { importBatchId, businessId },
      select: { id: true, invoiceId: true, dirano: true },
    }),
    klijent.recurringInvoice.findMany({
      where: { importBatchId, businessId },
      select: { id: true, status: true, dirano: true },
    }),
  ]);
  return { fakture, uplate, ponavljajuce };
}

type Ucesnici = Awaited<ReturnType<typeof ucitajUcesnike>>;

const RAZLOG_FAKTURE: Record<string, string> = {
  placena: "Faktura označena kao plaćena",
  stornirana: "Faktura stornirana",
  izmenjena: "Faktura izmenjena",
  broj_promenjen: "Broj fakture promenjen",
  podsetnik_poslat: "Poslat podsetnik za fakturu",
  ponovo_poslata: "Faktura ponovo poslata",
};
const RAZLOG_FAKTURA_ZBOG_UPLATE = "Faktura ima uplatu koju si menjao";

const RAZLOG_UPLATE: Record<string, string> = {
  ispravljen: "Uplata ručno ispravljena",
};
const RAZLOG_UPLATA_ZBOG_FAKTURE = "Uplata je deo fakture koju si menjao";

const RAZLOG_PONAVLJAJUCE: Record<string, string> = {
  izmenjena: "Ponavljajuća faktura izmenjena",
  aktivirana: "Ponavljajuća faktura aktivirana",
  ponovo_pauzirana: "Ponavljajuća faktura ponovo pauzirana",
};
const RAZLOG_PONAVLJAJUCA_NIJE_PAUZIRANA = "Ponavljajuća faktura nije pauzirana";

type Procena = {
  fakturaZaBrisanje: Set<string>;
  uplataZaBrisanje: Set<string>;
  ponavljajucaZaBrisanje: Set<string>;
  ostaje: GrupaRazloga[];
  ostaloBrojStavki: BrojStavki;
};

function proceniUcesnike(ucesnici: Ucesnici): Procena {
  const brojac = new Map<string, number>();
  function dodaj(razlog: string) {
    brojac.set(razlog, (brojac.get(razlog) ?? 0) + 1);
  }

  const uplataPoFakturi = new Map<string, Ucesnici["uplate"][number]>();
  for (const u of ucesnici.uplate) {
    if (u.invoiceId) uplataPoFakturi.set(u.invoiceId, u);
  }
  const fakturaPoId = new Map(ucesnici.fakture.map((f) => [f.id, f]));

  const fakturaZaBrisanje = new Set<string>();
  const uplataZaBrisanje = new Set<string>();
  const ponavljajucaZaBrisanje = new Set<string>();
  let ostaloFakture = 0;
  let ostaloUplate = 0;
  let ostaloPonavljajuce = 0;

  for (const f of ucesnici.fakture) {
    const uplata = uplataPoFakturi.get(f.id);
    const fakturaDirana = f.dirano != null;
    const uplataDirana = uplata != null && uplata.dirano != null;
    if (fakturaDirana) {
      dodaj(RAZLOG_FAKTURE[f.dirano!] ?? "Faktura izmenjena");
      ostaloFakture++;
    } else if (uplataDirana) {
      dodaj(RAZLOG_FAKTURA_ZBOG_UPLATE);
      ostaloFakture++;
    } else {
      fakturaZaBrisanje.add(f.id);
    }
  }

  for (const u of ucesnici.uplate) {
    const povezanaFaktura = u.invoiceId ? fakturaPoId.get(u.invoiceId) : undefined;
    const uplataDirana = u.dirano != null;
    const fakturaDirana = povezanaFaktura != null && povezanaFaktura.dirano != null;
    if (uplataDirana) {
      dodaj(RAZLOG_UPLATE[u.dirano!] ?? "Uplata izmenjena");
      ostaloUplate++;
    } else if (fakturaDirana) {
      dodaj(RAZLOG_UPLATA_ZBOG_FAKTURE);
      ostaloUplate++;
    } else {
      uplataZaBrisanje.add(u.id);
    }
  }

  for (const r of ucesnici.ponavljajuce) {
    if (r.dirano != null) {
      dodaj(RAZLOG_PONAVLJAJUCE[r.dirano] ?? "Ponavljajuća faktura izmenjena");
      ostaloPonavljajuce++;
    } else if (r.status !== "pauzirana") {
      dodaj(RAZLOG_PONAVLJAJUCA_NIJE_PAUZIRANA);
      ostaloPonavljajuce++;
    } else {
      ponavljajucaZaBrisanje.add(r.id);
    }
  }

  return {
    fakturaZaBrisanje,
    uplataZaBrisanje,
    ponavljajucaZaBrisanje,
    ostaje: Array.from(brojac.entries()).map(([razlog, broj]) => ({ razlog, broj })),
    ostaloBrojStavki: { fakture: ostaloFakture, uplate: ostaloUplate, ponavljajuce: ostaloPonavljajuce },
  };
}

// Za karticu na /podesavanja/povezivanje - SAMO ako postoji završen uvoz koji nije poništen (status
// "ponisten" ga ovde prirodno isključuje, bez posebnog polja "da li da se prikaže"). Brojevi su "koliko je
// upisano" (zadatak: "broj onoga što je upisano, ne broj u pregledu") - STABILNI, ne menjaju se kasnijim
// izmenama/dodirivanjem pojedinačnih stavki (za razliku od pregledajPonistavanjeUvoza ispod).
export async function ucitajKarticuUvozaPodataka(userId: string): Promise<KarticaUvozaPodataka | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const batch = await prisma.importBatch.findFirst({
    where: { businessId: biznis.id, status: "zavrsen" },
    orderBy: { createdAt: "desc" },
  });
  if (!batch) return null;

  const [brojFajlova, fakture, uplate, ponavljajuce] = await Promise.all([
    prisma.importFile.count({ where: { importBatchId: batch.id } }),
    prisma.invoice.count({ where: { importBatchId: batch.id, businessId: biznis.id } }),
    prisma.income.count({ where: { importBatchId: batch.id, businessId: biznis.id } }),
    prisma.recurringInvoice.count({ where: { importBatchId: batch.id, businessId: biznis.id } }),
  ]);

  return {
    importBatchId: batch.id,
    datumZavrsetka: batch.committedAt ?? batch.createdAt,
    brojFajlova,
    upisano: { fakture, uplate, ponavljajuce },
  };
}

// Pregled (dry-run) - tačno iste brojke koje će izvrsiPonistavanjeUvoza stvarno obrisati, BEZ ikakve
// izmene baze (samo čitanje).
export async function pregledajPonistavanjeUvoza(userId: string, importBatchId: string): Promise<PregledPonistavanjaUvoza> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const batch = await prisma.importBatch.findFirst({ where: { id: importBatchId, businessId: biznis.id } });
  if (!batch) return { ok: false, razlog: "Uvoz ne postoji." };
  if (batch.status === "ponisten") return { ok: true, vecPonisteno: true };
  if (batch.status !== "zavrsen") return { ok: false, razlog: "Ovaj uvoz nije završen." };

  const ucesnici = await ucitajUcesnike(prisma, importBatchId, biznis.id);
  const procena = proceniUcesnike(ucesnici);

  return {
    ok: true,
    vecPonisteno: false,
    datumZavrsetka: batch.committedAt ?? batch.createdAt,
    biceObrisano: {
      fakture: procena.fakturaZaBrisanje.size,
      uplate: procena.uplataZaBrisanje.size,
      ponavljajuce: procena.ponavljajucaZaBrisanje.size,
    },
    ostaje: procena.ostaje,
  };
}

// Izvrši - atomski i idempotentno (isti princip kao potvrdiUvoz, uvoz-db.ts): "zavrsen"->"ponisten" je
// PRVA stvar u transakciji preko updateMany; ako je count 0 (već poništeno, ili dupli klik/dva paralelna
// zahteva), transakcija se prekida BEZ IKAKVE druge izmene i vraća "već poništeno". Sve ostalo (čitanje
// učesnika, brisanja) je u ISTOJ transakciji, pa greška bilo gde vraća CEO poništaj na staro stanje.
// Redosled brisanja: prvo uplate pa fakture (nikad obrnuto) - FK Income.invoiceId je onDelete:SetNull, pa
// bi brisanje fakture PRE uplate samo nulovalo invoiceId umesto da obriše uplatu (ostavilo bi "siroče").
export async function izvrsiPonistavanjeUvoza(userId: string, importBatchId: string): Promise<RezultatPonistavanjaUvoza> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const postojeci = await prisma.importBatch.findFirst({ where: { id: importBatchId, businessId: biznis.id } });
  if (!postojeci) return { ok: false, razlog: "Uvoz ne postoji." };
  if (postojeci.status === "ponisten") return { ok: true, vecPonisteno: true };
  if (postojeci.status !== "zavrsen") return { ok: false, razlog: "Ovaj uvoz nije završen." };

  let vecPonistenoKonkurentno = false;
  const obrisano: BrojStavki = { fakture: 0, uplate: 0, ponavljajuce: 0 };
  let ostaloBrojStavki: BrojStavki = { fakture: 0, uplate: 0, ponavljajuce: 0 };

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.importBatch.updateMany({
      where: { id: importBatchId, businessId: biznis.id, status: "zavrsen" },
      data: { status: "ponisten", revertedAt: new Date(), revertedByUserId: userId },
    });
    if (count === 0) {
      vecPonistenoKonkurentno = true;
      return;
    }

    const ucesnici = await ucitajUcesnike(tx, importBatchId, biznis.id);
    const procena = proceniUcesnike(ucesnici);
    ostaloBrojStavki = procena.ostaloBrojStavki;

    if (procena.uplataZaBrisanje.size > 0) {
      const r = await tx.income.deleteMany({
        where: { id: { in: Array.from(procena.uplataZaBrisanje) }, importBatchId, businessId: biznis.id },
      });
      obrisano.uplate = r.count;
    }
    if (procena.fakturaZaBrisanje.size > 0) {
      const r = await tx.invoice.deleteMany({
        where: { id: { in: Array.from(procena.fakturaZaBrisanje) }, importBatchId, businessId: biznis.id },
      });
      obrisano.fakture = r.count;
    }
    if (procena.ponavljajucaZaBrisanje.size > 0) {
      const r = await tx.recurringInvoice.deleteMany({
        where: { id: { in: Array.from(procena.ponavljajucaZaBrisanje) }, importBatchId, businessId: biznis.id },
      });
      obrisano.ponavljajuce = r.count;
    }
  });

  if (vecPonistenoKonkurentno) return { ok: true, vecPonisteno: true };
  return { ok: true, vecPonisteno: false, obrisano, ostaloBrojStavki };
}
