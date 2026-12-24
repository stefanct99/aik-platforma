// Glavni ekran "Porez i rokovi" (Korak 10b-2, frejm PorH/PhPorH) - čita rešenje + obaveze + uplate iz
// baze i sastavlja sve što ekranu treba (stavke, ukupno mesečno, sledeće uplate sa rokovima). Logika
// rokova/plaćanja OSTAJE u porez-rokovi.ts (rokPoreza, sledeciMeseciZaPlacanje, jeMesecPlacen,
// brojPlacenih, ukupnoMesecno) - ova datoteka samo čita bazu i poziva te funkcije, isti obrazac kao
// porez-resenje-db.ts prema porez-resenje.ts.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { STAVKE_RESENJA, type NacinPlacanja, type VrstaStavke } from "./porez-resenje";
import { rokPoreza, sledeciMeseciZaPlacanje, nazivMesecaUsluge, ukupnoMesecno } from "./porez-rokovi";

// obligationId/placeno - zadatak tačka 3 ("Mesečne obaveze" značka "Plaćeno"/"Čeka plaćanje" po obavezi,
// izračunato iz postojećih TaxPayment zapisa po obligationId) - placeno se odnosi na NAJBLIŽI rok (prvi
// element sledeceUplate, isto kao preostalo ispod), ne na neki fiksni mesec.
export type StavkaPregleda = {
  vrsta: VrstaStavke;
  naziv: string;
  iznosMesecno: number;
  obligationId: string;
  placeno: boolean;
};

export type SledecaUplata = {
  kljucMeseca: string; // "YYYY-MM"
  nazivMesecaUsluge: string;
  rok: Date;
  ukupno: number; // pun mesečni zbir (nepromenjeno - kartica "Rokovi" i dalje prikazuje OVO za sve redove)
  // Zadatak tačka 2: "Sledeća uplata" prikazuje SAMO ono što je još ostalo za plaćanje za taj rok (zbir
  // neplaćenih obaveza), ne ceo mesečni zbir - isti princip kao placeno iznad, čita postojeće TaxPayment
  // zapise, ne menja rokPoreza/poresku logiku.
  preostalo: number;
};

// Korak 10e-8: jedan red po potvrđenom dokumentu (originalni fajl je SAČUVAN - ranije se brisao). "Dodato
// ..." na kartici koristi OVAJ datum (kad je TAJ dokument potvrđen), ne dodatoDatum ispod (koji ostaje
// SAMO za odluke BEZ dokumenata - ručni unos, ili stara čuvanja kojima je fajl već obrisan pre ovog
// koraka).
export type DokumentPregleda = { id: string; fileName: string; dodato: Date };

export type PoreskiPregled = {
  godina: number;
  fileName: string | null;
  dodatoDatum: Date;
  // Prazno za odluke bez potvrđenih dokumenata - kartica Rešenje tad prikazuje fileName/dodatoDatum iznad
  // (kao do sada). Redosled: porez pa doprinosi (zadatak tačka 3).
  dokumenti: DokumentPregleda[];
  stavke: StavkaPregleda[];
  ukupnoMesecno: number;
  sledeceUplate: SledecaUplata[]; // prvi element = "Sledeća uplata" kartica; sve = "Rokovi" kartica
  // Način plaćanja (Korak 10d-1) - kad je "trajni_nalog", kartica "Sledeća uplata" prikazuje "Automatski
  // iz banke" umesto pilule "Treba platiti"/"Kasni" i dugmeta "Plati" (frejm PorH).
  nacinPlacanja: NacinPlacanja;
} | null;

// Redosled na kartici (zadatak tačka 3) - "porez" prvo, "doprinosi" drugo. "oba" (jedan dokument sa svim
// stavkama, rub slučaj) se prikazuje PRVO - pokriva porez, isti rang kao "porez" za svrhu redosleda.
function rangVrste(vrsta: string | null): number {
  if (vrsta === "doprinosi") return 1;
  return 0; // "porez" | "oba" | null (ne treba da se desi za potvrđen dokument, odbrambeno)
}

// Svi "placeno" TaxPayment redovi ove firme, grupisani po "YYYY-MM" - jedan upit, iskorišćen i za proveru
// "da li je mesec U CELINI plaćen" (jePotpunoPlacen ispod, nepromenjeno ponašanje od ranije) i za
// per-obavezu status (StavkaPregleda.placeno/SledecaUplata.preostalo, zadatak tačke 2 i 3) - ista
// evidencija, samo čitana na dva načina, ne dva upita.
async function ucitajPlacenoPoMesecu(businessId: string): Promise<Map<string, Set<string>>> {
  const placeno = await prisma.taxPayment.findMany({
    where: { businessId, status: "placeno" },
    select: { obligationId: true, year: true, month: true },
  });
  const poMesecu = new Map<string, Set<string>>();
  for (const p of placeno) {
    const kljuc = `${p.year}-${String(p.month).padStart(2, "0")}`;
    if (!poMesecu.has(kljuc)) poMesecu.set(kljuc, new Set());
    poMesecu.get(kljuc)!.add(p.obligationId);
  }
  return poMesecu;
}

export async function getPoreskiPregled(
  userId: string,
  godina: number,
  danas: Date,
): Promise<PoreskiPregled> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const resenje = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId: biznis.id, year: godina } },
    include: { obligations: true },
  });
  if (!resenje) return null;

  const stavkeBazne: Omit<StavkaPregleda, "placeno">[] = [];
  for (const s of STAVKE_RESENJA) {
    const obligation = resenje.obligations.find((o) => o.kind === s.vrsta);
    if (!obligation) return null; // isto odbrambeno pravilo kao getTrenutnoResenje
    stavkeBazne.push({
      vrsta: s.vrsta,
      naziv: s.naziv,
      iznosMesecno: obligation.monthlyAmount,
      obligationId: obligation.id,
    });
  }
  const ukupno = ukupnoMesecno(stavkeBazne.map((s) => ({ monthlyAmount: s.iznosMesecno })));

  const poMesecu = await ucitajPlacenoPoMesecu(biznis.id);
  const obligationIds = resenje.obligations.map((o) => o.id);
  const jePotpunoPlacen = (kljucMeseca: string) =>
    (poMesecu.get(kljucMeseca)?.size ?? 0) >= obligationIds.length;
  const kljuceviMeseci = sledeciMeseciZaPlacanje(danas, jePotpunoPlacen, 3);
  const sledeceUplate: SledecaUplata[] = kljuceviMeseci.map((kljucMeseca) => {
    const placeniSet = poMesecu.get(kljucMeseca) ?? new Set<string>();
    const preostalo = stavkeBazne
      .filter((s) => !placeniSet.has(s.obligationId))
      .reduce((zbir, s) => zbir + s.iznosMesecno, 0);
    return {
      kljucMeseca,
      nazivMesecaUsluge: nazivMesecaUsluge(kljucMeseca),
      rok: rokPoreza(kljucMeseca),
      ukupno,
      preostalo,
    };
  });

  // Status po stavci (zadatak tačka 3) - za NAJBLIŽI rok (prvi element sledeceUplate), isti princip kao
  // preostalo iznad.
  const placeniZaNajbliziRok = poMesecu.get(kljuceviMeseci[0]) ?? new Set<string>();
  const stavke: StavkaPregleda[] = stavkeBazne.map((s) => ({
    ...s,
    placeno: placeniZaNajbliziRok.has(s.obligationId),
  }));

  const potvrdjeniDokumenti = await prisma.taxDocumentUpload.findMany({
    where: { decisionId: resenje.id, status: "potvrdjeno" },
  });
  const dokumenti: DokumentPregleda[] = potvrdjeniDokumenti
    .map((d) => ({ id: d.id, fileName: d.fileName, dodato: d.potvrdjenoDatum ?? d.createdAt, vrsta: d.vrstaDokumenta }))
    .sort((a, b) => rangVrste(a.vrsta) - rangVrste(b.vrsta))
    .map(({ id, fileName, dodato }) => ({ id, fileName, dodato }));

  return {
    godina,
    fileName: resenje.fileName,
    dodatoDatum: resenje.createdAt,
    dokumenti,
    stavke,
    ukupnoMesecno: ukupno,
    sledeceUplate,
    nacinPlacanja: resenje.paymentMode as NacinPlacanja,
  };
}

// Korak 10e-10: obaveštenje "Rešenje je stiglo mejlom" - SAMO kad firma ima bar jedan upload sa
// izvor="mejl" i status="procitano" (pročitano, čeka potvrdu - "procitano" je jedini status koji znači to,
// videti resenje-potvrda-db.ts/resenje-citanje-db.ts). "potvrdjeno"/"zatvoreno"/"pogresna_firma" NISU
// "čeka potvrdu" - obaveštenje tad nestaje (korisnik je ili potvrdio, ili je rešenje odbijeno/zatvoreno).
// Nezavisno od getPoreskiPregled iznad (koji vraća null bez TaxDecision za tekuću godinu) - mejl upload
// može postojati i kad još nema NIJEDNOG potvrđenog rešenja.
export async function imaMejlObavestenje(userId: string): Promise<boolean> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return false;
  const broj = await prisma.taxDocumentUpload.count({
    where: { businessId: biznis.id, izvor: "mejl", status: "procitano" },
  });
  return broj > 0;
}

// Korak 10e-11: ekran "Sve je podešeno" (/porez/podeseno, PorOk) - server SAM odlučuje da li je ekran
// dostupan (zadatak: "ne oslanjaj se na parametar u adresi") - PRISTUP je dozvoljen čim firma ima BAR
// JEDNO potvrđeno rešenje (ne samo "prvi put", da osvežavanje stranice ne izbaci korisnika - to pravilo
// je samo za ODLUKU gde da se REDIREKTUJE posle čuvanja, resenje-potvrda-db.ts/actions.ts). Prikazuje
// podatke NAJNOVIJE (po godini) odluke - reusuje getPoreskiPregled iznad (ukupnoMesecno/sledeceUplate),
// bez dupliranja računanja roka/formata.
export async function ucitajStanjePodeseno(userId: string, danas: Date): Promise<PoreskiPregled> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const najnovijaOdluka = await prisma.taxDecision.findFirst({
    where: { businessId: biznis.id },
    orderBy: { year: "desc" },
  });
  if (!najnovijaOdluka) return null;
  return getPoreskiPregled(userId, najnovijaOdluka.year, danas);
}
