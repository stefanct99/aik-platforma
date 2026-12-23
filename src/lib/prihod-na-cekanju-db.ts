// "Prihod na čekanju" (zadatak) - dijalog "Stigla je uplata?": pregled (kurs/preostalo PRE potvrde,
// menja se dok korisnik bira datum) i stvarna potvrda. IDOR svuda preko getBusinessForUser(userId) +
// findFirst sa businessId (nikad findUnique samo po id) - isti obrazac kao ispraviPrihod/markInvoicePaid.
import { prisma } from "./prisma";
import { getBusinessForUser } from "./business";
import { pocetakDanaUtc } from "./datum";
import { pripremiKursZaPotvrdu } from "./invoices";
import { getPrihodiZaKorisnika } from "./prihodi-db";
import { izracunajPausalniLimit } from "./pausalni-limit";
import { formatNovacPuno, formatNovacBezDecimala } from "./money";

// NAMERNO bez filtera na status u WHERE (za razliku od npr. ispraviPrihod) - pozivaoci moraju da razlikuju
// "ne postoji/nije ovog korisnika" (greška) od "postoji ali je u međuvremenu VEĆ potvrđen" (nije greška,
// potvrdiUplatu to tretira kao idempotentan uspeh, isto kao potvrdiUvoz prema već-"zavrsen" uvozu).
async function nadjiPrihodKorisnika(userId: string, incomeId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return prisma.income.findFirst({
    where: { id: incomeId, businessId: biznis.id },
    include: { invoice: { select: { number: true, client: { select: { name: true } } } } },
  });
}

export type PregledPotvrdeUplate =
  | {
      ok: true;
      podaci: {
        brojFakture: string | null;
        klijentIme: string;
        iznosFormatiran: string;
        kursFormatiran: string | null;
        dinariFormatiran: string | null;
        preostaloFormatiran: string;
      };
    }
  | { ok: false; razlog: string };

// Pregled U DIJALOGU (zadatak tačka 2) - kurs NBS na IZABRANI datum uplate (ne datum fakture), i rečenica
// "Posle potvrde do limita ostaje X din" - PRE stvarne potvrde, zato se ništa ne upisuje ovde, samo čita +
// jedan mrežni poziv (kurs). Poziva se ponovo kad korisnik promeni datum (nov pregled, nova vrednost).
export async function pregledPotvrdeUplate(
  userId: string,
  incomeId: string,
  datumUplate: Date,
): Promise<PregledPotvrdeUplate> {
  if (!datumUplate || Number.isNaN(datumUplate.getTime())) {
    return { ok: false, razlog: "Unesi ispravan datum uplate." };
  }
  const danas = pocetakDanaUtc(new Date());
  if (pocetakDanaUtc(datumUplate).getTime() > danas.getTime()) {
    return { ok: false, razlog: "Datum uplate ne može biti u budućnosti." };
  }

  const prihod = await nadjiPrihodKorisnika(userId, incomeId);
  if (!prihod) return { ok: false, razlog: "Prihod ne postoji." };
  if (prihod.status !== "na_cekanju") return { ok: false, razlog: "Uplata je već potvrđena." };

  const { rate, amountRsd } = await pripremiKursZaPotvrdu(
    prihod.currency,
    "devizni",
    prihod.amount,
    datumUplate,
  );

  const sviPrihodi = await getPrihodiZaKorisnika(userId, danas);
  const uplateZaLimit = sviPrihodi
    .filter((p) => p.id !== incomeId && p.iznosRsd != null)
    .map((p) => ({ datum: new Date(p.datumIso), iznosRsd: p.iznosRsd }));
  uplateZaLimit.push({ datum: datumUplate, iznosRsd: amountRsd });
  const limit = izracunajPausalniLimit(uplateZaLimit, danas);

  return {
    ok: true,
    podaci: {
      brojFakture: prihod.invoice?.number ?? null,
      klijentIme: prihod.invoice?.client.name ?? "Nije poznat",
      iznosFormatiran: formatNovacPuno(prihod.amount, prihod.currency),
      kursFormatiran:
        rate != null
          ? rate.toLocaleString("sr-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : null,
      dinariFormatiran: amountRsd != null ? formatNovacPuno(amountRsd, "RSD") : null,
      preostaloFormatiran: formatNovacBezDecimala(limit.preostalo, "RSD"),
    },
  };
}

export type PotvrdaUplateRezultat = { ok: true; vecPotvrdjeno: boolean } | { ok: false; razlog: string };

// Potvrda (zadatak tačka 2) - atomska i idempotentna (isti obrazac kao potvrdiUvoz, uvoz-db.ts):
// updateMany uslovljen status="na_cekanju" je PRVA stvar u transakciji - dupli klik/dva taba/dva
// paralelna zahteva ne mogu da naprave dva prihoda niti duplo da uračunaju u limit, SAMO JEDAN konkurentan
// poziv vidi count:1 i stvarno upisuje, ostali vide count:0 (već potvrđeno) i ne rade ništa.
export async function potvrdiUplatu(
  userId: string,
  incomeId: string,
  datumUplate: Date,
): Promise<PotvrdaUplateRezultat> {
  if (!datumUplate || Number.isNaN(datumUplate.getTime())) {
    return { ok: false, razlog: "Unesi ispravan datum uplate." };
  }
  const danas = pocetakDanaUtc(new Date());
  if (pocetakDanaUtc(datumUplate).getTime() > danas.getTime()) {
    return { ok: false, razlog: "Datum uplate ne može biti u budućnosti." };
  }

  const prihod = await nadjiPrihodKorisnika(userId, incomeId);
  if (!prihod) return { ok: false, razlog: "Prihod ne postoji." };
  // Već potvrđen (dupli klik/dva taba STIGLA DO OVDE pre transakcije, ili potvrđen nekim DRUGIM putem u
  // međuvremenu - mejl banke, "Označi kao plaćenu") - idempotentan uspeh, isto kao potvrdiUvoz prema
  // "zavrsen". Prava zaštita od trke je SVEJEDNO updateMany ispod (ovaj rani izlaz je samo brža putanja za
  // slučaj kad je razlika u vremenu velika, ne jedina odbrana).
  if (prihod.status !== "na_cekanju") return { ok: true, vecPotvrdjeno: true };

  // Kurs (mrežni poziv) PRE transakcije - isti razlog kao pripremiKursZaPotvrdu/izvrsiOznacavanjePoslatim
  // (ne sme da drži DB transakciju otvorenu).
  const { rate, amountRsd } = await pripremiKursZaPotvrdu(
    prihod.currency,
    "devizni",
    prihod.amount,
    datumUplate,
  );

  let vecPotvrdjenoKonkurentno = false;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.income.updateMany({
      where: { id: prihod.id, status: "na_cekanju" },
      data: { status: "potvrdjen", date: datumUplate, rate, amountRsd },
    });
    if (count === 0) {
      vecPotvrdjenoKonkurentno = true;
    }
  });

  return { ok: true, vecPotvrdjeno: vecPotvrdjenoKonkurentno };
}
