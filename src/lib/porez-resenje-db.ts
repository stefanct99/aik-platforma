// Ručni unos rešenja Poreske uprave (Korak 10b-1) - deo koji dotiče bazu, odvojen od porez-resenje.ts
// (čiste funkcije) iz istog razloga kao prihodi.ts/prihodi-db.ts.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { STAVKE_RESENJA, type VrstaStavke } from "./porez-resenje";

export type IznosiPoVrsti = Record<VrstaStavke, number>; // para (najmanja jedinica)

// Korak 10c-1: račun primaoca/poziv na broj po stavci - DODATNO polje ("kontakt"), ne menja postojeći
// oblik "iznosi" (koji ostali pozivaoci/testovi iz Koraka 10b-1 i dalje koriste nepromenjen). null kad
// polje nije popunjeno (opciono, zadatak).
export type KontaktPodaciStavke = { racun: string | null; poziv: string | null };
export type KontaktPoVrsti = Record<VrstaStavke, KontaktPodaciStavke>;

export type TrenutnoResenje = {
  godina: number;
  iznosi: IznosiPoVrsti;
  kontakt: KontaktPoVrsti;
} | null;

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
  const kontakt = {} as KontaktPoVrsti;
  for (const stavka of STAVKE_RESENJA) {
    const obligation = resenje.obligations.find((o) => o.kind === stavka.vrsta);
    if (!obligation) return null;
    iznosi[stavka.vrsta] = obligation.monthlyAmount;
    kontakt[stavka.vrsta] = {
      racun: obligation.recipientAccount,
      poziv: obligation.referenceNumber,
    };
  }
  return { godina, iznosi, kontakt };
}

// Korak 10e-12 (PorNov): godina NAJNOVIJEG sačuvanog rešenja firme - null ako firma nema nijedno. Odvojeno
// od jePrvoResenje (porez-resenje-db.ts, sacuvajRucniUnosPoreza) - ta broji SVA rešenja (bilo koje
// godine), ova traži SAMO najveću godinu, da bi se znalo da li je NOVO rešenje za NOVIJU godinu od te.
export async function najnovijaGodinaZaFirmu(businessId: string): Promise<number | null> {
  const najnovije = await prisma.taxDecision.findFirst({
    where: { businessId },
    orderBy: { year: "desc" },
    select: { year: true },
  });
  return najnovije?.year ?? null;
}

export async function najnovijaGodinaZaKorisnika(userId: string): Promise<number | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return najnovijaGodinaZaFirmu(biznis.id);
}

// Korak 10e-8: decisionId na uspehu - potreban pozivaocima (resenje-potvrda-db.ts) da POVEŽU potvrđene
// uploade (originalne fajlove) sa OVOM odlukom, umesto da ih brišu.
// Korak 10e-11: jePrvoResenje - true SAMO kad firma PRE ovog čuvanja nije imala NIJEDNO potvrđeno rešenje
// (nijedan TaxDecision red, ni za jednu godinu) - koriste ga pozivaoci (actions.ts u dodaj-resenje/unos)
// da odluče da li da redirektuju na /porez/podeseno (PorOk) umesto na /porez.
export type SacuvajRucniUnosRezultat =
  | { ok: true; decisionId: string; jePrvoResenje: boolean }
  | { ok: false; razlog: string };

// Poreklo rešenja (Korak 10e-3) - IZOSTAVLJENO (podrazumevano): pib/fileName null, source "rucno", isto
// ponašanje kao pre ovog koraka (NIJEDAN postojeći pozivalac/test se ne menja). Prosleđeno (potvrda
// pročitanog rešenja): pib/fileName iz STVARNO pročitanog/otpremljenog fajla, source "procitano".
export type PoreklaResenja = { pib: string | null; fileName: string | null; source: "rucno" | "procitano" };

// Jedno rešenje po (biznis, godina) - @@unique u šemi (Korak 10a). Upsert i na TaxDecision i na svaku od
// četiri TaxObligation: prvi unos pravi redove, ponovni unos SAMO menja iznose (ne pravi duplikat).
// "kontakt" (Korak 10c-1) je DODATAN, opcioni parametar - izostavljen (stari pozivi iz Koraka 10b-1,
// uključujući postojeće testove) čuva null za račun/poziv na broj svake stavke, isto kao i pre ovog
// koraka. Prazno polje u formi (racun:"" / poziv:"") se ovde pretvara u null (zadatak: "prazno polje
// čuva se kao null"), ne u prazan string.
export async function sacuvajRucniUnosPoreza(
  userId: string,
  godina: number,
  iznosi: IznosiPoVrsti,
  kontakt?: KontaktPoVrsti,
  poreklo: PoreklaResenja = { pib: null, fileName: null, source: "rucno" },
): Promise<SacuvajRucniUnosRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  // Korak 10e-11: snimak PRE upisa - mora se izmeriti pre upsert-a ispod (posle njega bi SVAKO čuvanje,
  // uključujući ispravku iste godine, izgledalo kao "firma ima rešenje").
  const brojPostojecihPre = await prisma.taxDecision.count({ where: { businessId: biznis.id } });

  const decisionId = await prisma.$transaction(async (tx) => {
    const resenje = await tx.taxDecision.upsert({
      where: { businessId_year: { businessId: biznis.id, year: godina } },
      create: { businessId: biznis.id, year: godina, ...poreklo },
      update: poreklo,
    });

    for (const stavka of STAVKE_RESENJA) {
      const racun = kontakt?.[stavka.vrsta]?.racun || null;
      const poziv = kontakt?.[stavka.vrsta]?.poziv || null;
      await tx.taxObligation.upsert({
        where: { decisionId_kind: { decisionId: resenje.id, kind: stavka.vrsta } },
        create: {
          decisionId: resenje.id,
          kind: stavka.vrsta,
          monthlyAmount: iznosi[stavka.vrsta],
          recipientAccount: racun,
          referenceNumber: poziv,
        },
        update: { monthlyAmount: iznosi[stavka.vrsta], recipientAccount: racun, referenceNumber: poziv },
      });
    }

    return resenje.id;
  });

  return { ok: true, decisionId, jePrvoResenje: brojPostojecihPre === 0 };
}
