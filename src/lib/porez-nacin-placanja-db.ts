// Način plaćanja rešenja (Korak 10d-1, frejm Pay3/PhPay3) - "Podesio sam trajne naloge" na tabu "Trajni
// nalog u banci" postavlja TaxDecision.paymentMode na "trajni_nalog". Potvrda je JEDNOSMERNA u v1
// (zadatak) - ne postoji funkcija koja vraća na "manual".
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import type { NacinPlacanja } from "./porez-resenje";

export type RezultatNacinaPlacanja = { ok: true } | { ok: false; razlog: string };

// Rešenje se uvek uzima za TEKUĆU (stvarnu) godinu korisnikove firme - isti princip kao
// getPodaciZaPlacanje/getPoreskiPregled/getTrenutnoResenje (nema client-supplied decisionId: vlasništvo
// je time automatski zagarantovano, ne proverava se posebno nad tuđim id-jem jer se tuđi id nikad ne
// prima - rešenje se izvodi isključivo iz firme ULOGOVANOG korisnika).
export async function postaviTrajniNalog(
  userId: string,
  danas: Date,
): Promise<RezultatNacinaPlacanja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const resenje = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId: biznis.id, year: danas.getFullYear() } },
  });
  if (!resenje) return { ok: false, razlog: "Rešenje ne postoji." };

  await prisma.taxDecision.update({
    where: { id: resenje.id },
    data: { paymentMode: "trajni_nalog" satisfies NacinPlacanja },
  });
  return { ok: true };
}
