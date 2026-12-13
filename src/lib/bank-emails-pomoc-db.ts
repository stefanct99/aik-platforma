// Mejlovi banke, Korak "Mejlovi banke 5" ("Treba mi tvoja pomoć") - DB sloj za PISANJE, odvojen od
// bank-emails-db.ts (samo čitanje) i bank-emails-odobri-db.ts (Korak 4), isti princip izolacije. Sve
// provere firme su OVDE, ne na klijentu - zadatak: "sve provere firme (tenant izolacija, 404), akcije
// samo iz dozvoljenih statusa (treba_pomoc)".
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";

// Opcija 1 "Napravi fakturu za ovaj priliv" - poslednji korak (zadatak tačka A1): nova faktura je VEĆ
// sačuvana (sacuvajNacrtAction), ovo samo povezuje mejl sa njom i klijentom, i prebacuje status u
// ceka_odobrenje. Atomsko (updateMany sa status=treba_pomoc u WHERE) - idempotentno kao Korak 4.
export async function povezisaNovomFakturom(
  userId: string,
  mejlId: string,
  invoiceId: string,
): Promise<{ ok: boolean }> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false };

  const faktura = await prisma.invoice.findFirst({ where: { id: invoiceId, businessId: biznis.id } });
  if (!faktura) return { ok: false };

  const rezultat = await prisma.bankEmail.updateMany({
    where: { id: mejlId, businessId: biznis.id, status: "treba_pomoc" },
    data: { clientId: faktura.clientId, invoiceId: faktura.id, status: "ceka_odobrenje" },
  });
  return { ok: rezultat.count === 1 };
}

export type PovezivanjeRezultat = { ok: true } | { ok: false; razlog: string };

// Opcija 2 "Poveži sa postojećom fakturom" (zadatak tačka A2) - faktura se PONOVO provera ovde (firma,
// status) - NE veruje se da je klijent poštovao listu koju je dobio (zadatak: "tuđa, nacrt i već plaćena
// faktura se ne nude i ne mogu da se pošalju ručnim zahtevom"). Dopuna (Korak 8e, drugi zadatak): valuta
// fakture SME da se razlikuje od valute priliva - povezivanje u drugoj valuti je sada DOZVOLJENO (ekran i
// dalje pokazuje oznaku/upozorenje "Druga valuta", ovo je samo akcija koja to sad prihvata). Status mora
// biti TAČNO "poslata" - jedan filter pokriva sva tri odbijena slučaja (nacrt, placena, stornirana).
export async function poveziSaPostojecomFakturom(
  userId: string,
  mejlId: string,
  invoiceId: string,
): Promise<PovezivanjeRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const mejl = await prisma.bankEmail.findFirst({ where: { id: mejlId, businessId: biznis.id } });
  if (!mejl) return { ok: false, razlog: "Mejl ne postoji." };
  if (mejl.status !== "treba_pomoc") return { ok: false, razlog: "Ovaj mejl više ne čeka pomoć." };
  if (!mejl.currency) return { ok: false, razlog: "Valuta priliva nije poznata." };

  const faktura = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: biznis.id, status: "poslata" },
  });
  if (!faktura) return { ok: false, razlog: "Ta faktura nije dostupna za povezivanje." };

  const rezultat = await prisma.bankEmail.updateMany({
    where: { id: mejlId, businessId: biznis.id, status: "treba_pomoc" },
    data: { clientId: faktura.clientId, invoiceId: faktura.id, status: "ceka_odobrenje" },
  });
  return rezultat.count === 1 ? { ok: true } : { ok: false, razlog: "Ovaj mejl više ne čeka pomoć." };
}

// Opcija 3 "Nije moj priliv" (zadatak tačka A3) - samo status, ništa se ne šalje banci, ništa se ne
// povezuje. Isti status koristi i "Ignoriši mejl" za nepoznat tip priliva (zadatak tačka A, poslednji
// pasus).
export async function ignorisiMejl(userId: string, mejlId: string): Promise<{ ok: boolean }> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false };
  const rezultat = await prisma.bankEmail.updateMany({
    where: { id: mejlId, businessId: biznis.id, status: "treba_pomoc" },
    data: { status: "ignorisano" },
  });
  return { ok: rezultat.count === 1 };
}

export type OdgovorBanciUlaz = {
  tekst: string;
  istorija: { label: string; at: string }[];
  prilozi: { naziv: string; velicina: number }[];
  sada: Date;
};

// Deo B "Pošalji odgovor" (zadatak tačka B) - JEDNA transakcija, idempotentna isto kao Korak 4
// (oznaciMejlPoslatim): status treba_pomoc -> poslato_banci atomski, pa prilozi (SAMO ime/veličina, bez
// bajtova - zaštićeno skladište ne postoji još). Ne pravi Income ni fakturu (zadatak - ovo nije priliv).
export async function posaljiOdgovorBanci(
  userId: string,
  mejlId: string,
  ulaz: OdgovorBanciUlaz,
): Promise<{ ok: boolean }> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false };

  const mejl = await prisma.bankEmail.findFirst({ where: { id: mejlId, businessId: biznis.id } });
  if (!mejl) return { ok: false };
  if (mejl.status === "poslato_banci") return { ok: true };
  if (mejl.status !== "treba_pomoc") return { ok: false };

  const uspeh = await prisma.$transaction(async (tx) => {
    const promena = await tx.bankEmail.updateMany({
      where: { id: mejlId, businessId: biznis.id, status: "treba_pomoc" },
      data: { status: "poslato_banci", sentAt: ulaz.sada, istorija: ulaz.istorija },
    });
    if (promena.count === 0) return false;

    if (ulaz.prilozi.length > 0) {
      await tx.bankEmailAttachment.createMany({
        data: ulaz.prilozi.map((p) => ({ bankEmailId: mejlId, naziv: p.naziv, velicina: p.velicina })),
      });
    }
    return true;
  });

  return { ok: uspeh };
}
