// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - DB sloj za PISANJE, odvojen od
// bank-emails-db.ts (taj fajl je namerno "samo čitanje", videti komentar na vrhu). Isti princip izolacije
// kao mejl-banke-obrada-db.ts za stvarni prijem.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import type { IstorijaStavka } from "./mejl-banke-odobri";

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

// "Odobri i pošalji banci" (zadatak tačka 2) - JEDNA transakcija, idempotentna preko atomskog
// updateMany(status: ceka_odobrenje -> poslato_banci): ako je count 0, neko je (drugi klik, dupli
// zahtev) VEĆ obradio ovaj mejl u međuvremenu - vraćamo "vec_poslato" bez ponovnog pravljenja
// Invoice/Income (pozivalac samo preusmerava na /poslato, isto kao da je ovaj poziv i sam uspeo).
export async function oznaciMejlPoslatim(
  userId: string,
  id: string,
  ulaz: { adresa: string; istorija: IstorijaStavka[]; staSamUradio: string[]; sada: Date },
): Promise<RezultatOdobrenja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ishod: "nije_moguce" };

  const mejl = await prisma.bankEmail.findFirst({ where: { id, businessId: biznis.id } });
  if (!mejl) return { ishod: "nije_moguce" };
  if (mejl.status === "poslato_banci") return { ishod: "vec_poslato" };
  if (mejl.status !== "ceka_odobrenje") return { ishod: "nije_moguce" };

  const ishod = await prisma.$transaction(async (tx) => {
    const promena = await tx.bankEmail.updateMany({
      where: { id, businessId: biznis.id, status: "ceka_odobrenje" },
      data: {
        status: "poslato_banci",
        sentAt: ulaz.sada,
        replyTo: ulaz.adresa,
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
          businessId: biznis.id,
          invoiceId: mejl.invoiceId,
          clientId: mejl.clientId,
          date: mejl.receivedAt,
          currency: mejl.currency,
          amount: mejl.amount,
          kind: mejl.currency === "RSD" ? "dinarski" : "devizni",
          source: "mejl_banke",
        },
      });
    }

    return "poslato" as const;
  });

  return { ishod };
}
