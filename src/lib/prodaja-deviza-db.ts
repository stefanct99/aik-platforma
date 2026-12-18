// Mejlovi banke, Korak 9i-2 ("Prodaj devize", Mb27-30) - DB sloj za SAMOSTALNU prodaju deviza (nije
// vezana za konkretan priliv - zadatak tačka 2). Odvojeno od bank-emails-odobri-db.ts (koji upisuje
// FxProdaja red za prodaju IZ TOKA PRILIVA, izvor "priliv") - isti princip izolacije kao ostali -db.ts
// fajlovi u ovom modulu.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";

export type DevizniRacunZaProdaju = {
  id: string;
  currency: string;
  bank: string;
  iban: string | null;
  // Predlog adrese za ovaj račun (zadatak tačka 2): prvo poslednji pročitani mejl TE banke, pa zapamćena
  // adresa sa samog računa (prethodno ručno upisana i poslata) - ako nema nijednog, prazan string (Mb29,
  // korisnik mora sam da upiše).
  predlozenaAdresa: string;
};

export type PodaciZaProdajuDeviza =
  | {
      ok: true;
      ownerName: string;
      devizniRacuni: DevizniRacunZaProdaju[];
      tekuciRacunBroj: string | null;
    }
  | { ok: false; razlog: "nema_deviznog_racuna" | "nema_dinarskog_racuna" };

// Adresa iz poslednjeg pročitanog mejla BANKE kojoj pripada račun - "adresaZaProdajuDeviza" koju AI
// pročita (mejl-banke-citanje.ts) se NE čuva kao posebna kolona, već je već UGRAĐENA u replyTo devizNOG
// priliva (mejl-banke-obrada-db.ts, bilaKojaAdresaIzTeksta/adresaIzTekstaZaUlogu kombinuju
// adresaZaDevizniPriliv I adresaZaProdajuDeviza u JEDAN replyTo za devizni priliv - Korak 9i-1 odluka da
// su to u praksi ista adresa). Zato se ovde gleda replyTo POSLEDNJEG deviznog priliva (currency != "RSD")
// te banke, poređenje po nazivu banke (senderName) - isti slobodan tekst kao BankAccount.bank.
async function nadjiAdresuIzPoslednjegMejlaBanke(businessId: string, racunBank: string): Promise<string | null> {
  const mejlovi = await prisma.bankEmail.findMany({
    where: { businessId, kind: "priliv", currency: { not: "RSD" } },
    orderBy: { receivedAt: "desc" },
    select: { senderName: true, replyTo: true },
  });
  const nazivBanke = racunBank.trim().toLowerCase();
  const poklapanje = mejlovi.find((m) => m.senderName.trim().toLowerCase() === nazivBanke);
  return poklapanje?.replyTo?.trim() || null;
}

export async function ucitajPodatkeZaProdajuDeviza(userId: string): Promise<PodaciZaProdajuDeviza> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "nema_deviznog_racuna" };

  const racuni = await prisma.bankAccount.findMany({ where: { businessId: biznis.id }, orderBy: { createdAt: "asc" } });
  const devizni = racuni.filter((r) => r.type === "devizni");
  if (devizni.length === 0) return { ok: false, razlog: "nema_deviznog_racuna" };

  const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;
  if (!rsdRacun) return { ok: false, razlog: "nema_dinarskog_racuna" };

  const devizniRacuni: DevizniRacunZaProdaju[] = [];
  for (const r of devizni) {
    const izMejla = await nadjiAdresuIzPoslednjegMejlaBanke(biznis.id, r.bank);
    devizniRacuni.push({
      id: r.id,
      currency: r.currency,
      bank: r.bank,
      iban: r.iban,
      predlozenaAdresa: izMejla ?? r.zapamcenaAdresaZaProdajuDeviza ?? "",
    });
  }

  return { ok: true, ownerName: biznis.ownerName, devizniRacuni, tekuciRacunBroj: rsdRacun.number };
}

export type RezultatSlanjaSamostalneProdaje = { ok: true } | { ok: false; razlog: "nije_moguce" };

// Upisuje trag prodaje (FxProdaja, izvor "samostalno") i PAMTI adresu na računu za sledeći put (zadatak
// tačka 2: "upisana adresa koju korisnik sam upiše... se pamti za sledeći put, po banci") - poziva se TEK
// POŠTO je mejl banci stvarno poslat (isti redosled kao oznaciMejlPoslatim - DB upis nikad ne prethodi
// uspelom slanju).
export async function upisiSamostalnuProdaju(
  userId: string,
  ulaz: { bankAccountId: string; iznos: number; valuta: string; adresa: string; sada: Date },
): Promise<RezultatSlanjaSamostalneProdaje> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "nije_moguce" };

  const racun = await prisma.bankAccount.findFirst({ where: { id: ulaz.bankAccountId, businessId: biznis.id } });
  if (!racun) return { ok: false, razlog: "nije_moguce" };

  await prisma.$transaction([
    prisma.fxProdaja.create({
      data: {
        businessId: biznis.id,
        bankAccountId: racun.id,
        iznos: ulaz.iznos,
        valuta: ulaz.valuta,
        adresa: ulaz.adresa,
        poslatoAt: ulaz.sada,
        izvor: "samostalno",
      },
    }),
    prisma.bankAccount.update({ where: { id: racun.id }, data: { zapamcenaAdresaZaProdajuDeviza: ulaz.adresa } }),
  ]);

  return { ok: true };
}
