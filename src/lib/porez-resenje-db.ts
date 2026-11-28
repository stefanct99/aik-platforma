// Ručni unos rešenja Poreske uprave (Korak 10b-1) - deo koji dotiče bazu, odvojen od porez-resenje.ts
// (čiste funkcije) iz istog razloga kao prihodi.ts/prihodi-db.ts.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { STAVKE_RESENJA, type VrstaStavke } from "./porez-resenje";

export type IznosiPoVrsti = Record<VrstaStavke, number>; // para (najmanja jedinica)

export type TrenutnoResenje = { godina: number; iznosi: IznosiPoVrsti } | null;

// Čita POSTOJEĆE rešenje za tekuću godinu (za predpopunjavanje forme pri izmeni) - null ako ne postoji
// ili neka stavka nedostaje (ne bi trebalo da se desi preko ove akcije, ali odbrambeno: vraća null ako
// nije SVE četiri prisutno, da forma ne prikaže delimično popunjene vrednosti).
export async function getTrenutnoResenje(
  userId: string,
  godina: number,
): Promise<TrenutnoResenje> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const resenje = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId: biznis.id, year: godina } },
    include: { obligations: true },
  });
  if (!resenje) return null;

  const iznosi = {} as IznosiPoVrsti;
  for (const stavka of STAVKE_RESENJA) {
    const obligation = resenje.obligations.find((o) => o.kind === stavka.vrsta);
    if (!obligation) return null;
    iznosi[stavka.vrsta] = obligation.monthlyAmount;
  }
  return { godina, iznosi };
}

export type SacuvajRucniUnosRezultat = { ok: true } | { ok: false; razlog: string };

// Jedno rešenje po (biznis, godina) - @@unique u šemi (Korak 10a). Upsert i na TaxDecision i na svaku od
// četiri TaxObligation: prvi unos pravi redove, ponovni unos SAMO menja iznose (ne pravi duplikat).
// pib/fileName ostaju null, source je uvek "rucno" (zadatak) - OVO VAŽI DOK NE POSTOJI ČITANJE FAJLA
// (Korak 10e); kad ta funkcija stigne, ne sme slepo da zove OVU (prepisala bi pib/fileName pravog
// rešenja na null) - navedeno i u izveštaju.
export async function sacuvajRucniUnosPoreza(
  userId: string,
  godina: number,
  iznosi: IznosiPoVrsti,
): Promise<SacuvajRucniUnosRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  await prisma.$transaction(async (tx) => {
    const resenje = await tx.taxDecision.upsert({
      where: { businessId_year: { businessId: biznis.id, year: godina } },
      create: { businessId: biznis.id, year: godina, source: "rucno" },
      update: { pib: null, fileName: null, source: "rucno" },
    });

    for (const stavka of STAVKE_RESENJA) {
      await tx.taxObligation.upsert({
        where: { decisionId_kind: { decisionId: resenje.id, kind: stavka.vrsta } },
        create: {
          decisionId: resenje.id,
          kind: stavka.vrsta,
          monthlyAmount: iznosi[stavka.vrsta],
        },
        update: { monthlyAmount: iznosi[stavka.vrsta] },
      });
    }
  });

  return { ok: true };
}
