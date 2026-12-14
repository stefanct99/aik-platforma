// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - DB sloj za PISANJE, odvojen od
// bank-emails-db.ts (taj fajl je namerno "samo čitanje", videti komentar na vrhu). Isti princip izolacije
// kao mejl-banke-obrada-db.ts za stvarni prijem.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import type { IstorijaStavka } from "./mejl-banke-odobri";
import { getSrednjiKurs } from "./kursevi";
import { izracunajIznosRsd } from "./prihodi";

// "Promeni iznos" (Mb12) - menja SAMO fxProdatoAmount, SAMO dok mejl čeka odobrenje (posle slanja je
// istorija zaključana - nema izmene prodatog iznosa nakon što je nalog već "poslat" banci). Vraća null
// kad mejl ne postoji/nije ove firme/nije u pravom statusu - pozivalac (server akcija) to prevodi u
// grešku, bez specifične poruke ovde (DB sloj ne zna tekst poruke korisniku).
export async function azurirajIznosProdaje(
  userId: string,
  id: string,
  iznosProdaje: number,
): Promise<{ ok: true } | { ok: false }> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false };
  const rezultat = await prisma.bankEmail.updateMany({
    where: { id, businessId: biznis.id, status: "ceka_odobrenje" },
    data: { fxProdatoAmount: iznosProdaje },
  });
  return rezultat.count === 1 ? { ok: true } : { ok: false };
}

export type RezultatOdobrenja =
  | { ishod: "poslato" }
  | { ishod: "vec_poslato" }
  | { ishod: "nije_moguce" };

type UlazOznacavanja = {
  targetStatus: "poslato_banci" | "poslato_automatski";
  // null = ne menjaj replyTo (Korak 6c, automatsko slanje: adresa je već prošla proveru A4, ništa od
  // korisnika nije bilo da je izmeni) - ručno odobravanje UVEK prosleđuje adresu iz forme.
  replyTo: string | null;
  // undefined = ne menjaj fxProdatoAmount (ručno odobravanje: već upisano RANIJE preko
  // azurirajIznosProdaje, "Promeni iznos" Mb12 - ovde se ne diraj). Korak 6c prosleđuje IZRAČUNATU
  // vrednost (uključujući null za "bez prodaje") - automatsko slanje nema prethodni korak koji bi to
  // upisao.
  fxProdatoAmount?: number | null;
  istorija: IstorijaStavka[];
  staSamUradio: string[];
  sada: Date;
};

// Deljeno jezgro za "Odobri i pošalji banci" (Korak 4) i automatsko slanje (Korak 6c, zadatak tačka B:
// "ne dupliraj logiku") - JEDNA transakcija, idempotentna preko atomskog updateMany(status: ceka_odobrenje
// -> targetStatus): ako je count 0, neko je (drugi klik, dupli zahtev, ILI - za automatsko slanje - ručno
// odobravanje u trci) VEĆ obradio ovaj mejl u međuvremenu - vraćamo "vec_poslato" bez ponovnog pravljenja
// Invoice/Income.
async function izvrsiOznacavanjePoslatim(businessId: string, id: string, ulaz: UlazOznacavanja): Promise<RezultatOdobrenja> {
  const mejl = await prisma.bankEmail.findFirst({ where: { id, businessId } });
  if (!mejl) return { ishod: "nije_moguce" };
  if (mejl.status === ulaz.targetStatus) return { ishod: "vec_poslato" };
  if (mejl.status !== "ceka_odobrenje") return { ishod: "nije_moguce" };

  // Korak 9h (zadatak tačka 3): kurs se traži PRE transakcije (mrežni poziv - ne sme da drži otvorenu DB
  // transakciju, videti kursevi-db.ts, do 8s po izvoru). Nikad ne baca i nikad ne blokira slanje - null
  // znači "bez kursa, kao do sada" (popuniKurseveKojiNedostaju kasnije pokušava ponovo).
  let kursPriliva: { rate: number } | null = null;
  if (mejl.amount != null && mejl.currency && mejl.currency !== "RSD") {
    kursPriliva = await getSrednjiKurs(mejl.currency, mejl.receivedAt).catch(() => null);
  }

  const ishod = await prisma.$transaction(async (tx) => {
    const promena = await tx.bankEmail.updateMany({
      where: { id, businessId, status: "ceka_odobrenje" },
      data: {
        status: ulaz.targetStatus,
        sentAt: ulaz.sada,
        ...(ulaz.replyTo != null ? { replyTo: ulaz.replyTo } : {}),
        ...(ulaz.fxProdatoAmount !== undefined ? { fxProdatoAmount: ulaz.fxProdatoAmount } : {}),
        istorija: ulaz.istorija,
        staSamUradio: ulaz.staSamUradio,
      },
    });
    // Izgubljena trka (neko drugi je u međuvremenu već preveo status) - ne diraj fakturu/prihod, neko ih
    // je već napravio u svojoj transakciji.
    if (promena.count === 0) return "vec_poslato" as const;

    if (mejl.invoiceId) {
      const faktura = await tx.invoice.findUnique({ where: { id: mejl.invoiceId } });

      // Zadatak (korisnikova ispravka, opcija A): povezana faktura koja je JOŠ nacrt (nije ni poslata
      // klijentu) se ovde ne ostavlja zauvek izmenljiva - atomski (WHERE status="nacrt", isto kao sendInvoice
      // u invoices.ts) prelazi u "poslata" PRE prelaza u "placena" ispod, da Istorija ima oba koraka kao i
      // kod normalnog slanja. Datum oba koraka je NAMERNO mejl.receivedAt (ne trenutak klika "Odobri") - isti
      // anker kao "placena" ispod (paidDate), da "poslata" nikad ne ispadne HRONOLOŠKI POSLE "placena" (mejl
      // banke je skoro uvek primljen pre nego što ga korisnik stigne da obradi). NAMERNO izostavljeno u
      // odnosu na normalan prelaz (sendInvoice, invoices.ts ~408-445): (1) templateSnapshot (zamrzavanje
      // izgleda) - faktura je odavde pa nadalje ionako needitabilna (status više nije "nacrt"), snapshot tome
      // ništa ne dodaje, samo vizuelno "zamrzava" izgled za budućnost; (2) mejl klijentu
      // (posaljiRazvojniMejl) - zadatak eksplicitno traži da se NE šalje (ovde niko i ne bira adresu
      // klijenta, samo se potvrđuje priliv banci).
      if (faktura && faktura.status === "nacrt") {
        const prelaz = await tx.invoice.updateMany({
          where: { id: faktura.id, status: "nacrt" },
          data: { status: "poslata", sentAt: mejl.receivedAt },
        });
        if (prelaz.count === 1) {
          await tx.invoiceEvent.create({
            data: { invoiceId: faktura.id, tip: "poslata", datum: mejl.receivedAt },
          });
          faktura.status = "poslata";
        }
      }

      if (faktura && faktura.status !== "placena") {
        await tx.invoice.update({
          where: { id: faktura.id },
          data: { status: "placena", paidDate: mejl.receivedAt },
        });
        await tx.invoiceEvent.create({
          data: { invoiceId: faktura.id, tip: "placena", datum: mejl.receivedAt },
        });
      }
    }

    if (mejl.amount != null && mejl.currency) {
      await tx.income.create({
        data: {
          businessId,
          invoiceId: mejl.invoiceId,
          clientId: mejl.clientId,
          date: mejl.receivedAt,
          currency: mejl.currency,
          amount: mejl.amount,
          kind: mejl.currency === "RSD" ? "dinarski" : "devizni",
          source: "mejl_banke",
          // Korak 9h (zadatak tačka 3): kurs je već dobijen PRE transakcije (iznad) - ako nije uspeo,
          // ostaje kao do sada (rate/amountRsd null, bez greške korisniku; popuniKurseveKojiNedostaju
          // kasnije pokušava ponovo).
          ...(kursPriliva != null
            ? { rate: kursPriliva.rate, amountRsd: izracunajIznosRsd(mejl.amount, kursPriliva.rate) }
            : {}),
        },
      });
    }

    return "poslato" as const;
  });

  return { ishod };
}

// "Odobri i pošalji banci" (zadatak tačka 2, Korak 4) - vidi izvrsiOznacavanjePoslatim iznad za deljenu
// transakciju.
export async function oznaciMejlPoslatim(
  userId: string,
  id: string,
  ulaz: { adresa: string; istorija: IstorijaStavka[]; staSamUradio: string[]; sada: Date },
): Promise<RezultatOdobrenja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ishod: "nije_moguce" };
  return izvrsiOznacavanjePoslatim(biznis.id, id, {
    targetStatus: "poslato_banci",
    replyTo: ulaz.adresa,
    istorija: ulaz.istorija,
    staSamUradio: ulaz.staSamUradio,
    sada: ulaz.sada,
  });
}

// Automatsko slanje (Korak 6c, zadatak tačka B: "iskoristi ISTU logiku kao ručno odobravanje") - nema
// korisničke sesije (poziva se sa servera, iz obradiMejlBanke), zato businessId direktno umesto userId.
// replyTo se NE menja (vidi UlazOznacavanja iznad) - adresa je već ona iz mejla, proverena u tački A4.
export async function oznaciMejlPoslatimAutomatski(
  businessId: string,
  id: string,
  ulaz: { fxProdatoAmount: number | null; istorija: IstorijaStavka[]; staSamUradio: string[]; sada: Date },
): Promise<RezultatOdobrenja> {
  return izvrsiOznacavanjePoslatim(businessId, id, {
    targetStatus: "poslato_automatski",
    replyTo: null,
    fxProdatoAmount: ulaz.fxProdatoAmount,
    istorija: ulaz.istorija,
    staSamUradio: ulaz.staSamUradio,
    sada: ulaz.sada,
  });
}
