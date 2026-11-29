// Provera i čuvanje pročitanog rešenja (Korak 10e-3, frejm Rez4c/PhRez4c). NE dira čitač (resenje-
// citanje.ts/resenje-citanje-db.ts) - ovde se SAMO čita već upisan TaxDocumentUpload.parsedResult i
// poziva POSTOJEĆA funkcija za čuvanje (sacuvajRucniUnosPoreza, Korak 10b-1), sa istim validacijama.
// Pristup isključivo preko prijavljenog korisnika i njegove firme, nikad preko id-a sa klijenta bez
// provere vlasništva.
import { Prisma } from "../../generated/prisma/client";
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { fileStorage } from "./file-storage";
import {
  sacuvajRucniUnosPoreza,
  type IznosiPoVrsti,
  type KontaktPoVrsti,
  type SacuvajRucniUnosRezultat,
} from "./porez-resenje-db";
import { STAVKE_RESENJA } from "./porez-resenje";
import type { ProcitanoResenje, StavkaCitanja } from "./resenje-citanje";

// Minimalan oblik potreban za brisanje fajla/obeležavanje potvrđenim - radi i sa punim Prisma redom i sa
// onim što findFirst vrati.
type UploadZaPotvrdu = { id: string; storageKey: string };

function jeStavkaPotpuna(s: StavkaCitanja): boolean {
  return s.mesecniIznosPara !== null && s.racunPrimaoca !== null && s.pozivNaBroj !== null;
}

// Da li je SVE pročitano (zadatak, Korak 10e-3 tačka 6: godina bez vrednosti se tretira kao polje koje
// traži ručnu proveru, isto kao prazno/obeleženo polje bilo koje stavke).
export function jePregledPotpun(parsedResult: ProcitanoResenje): boolean {
  if (parsedResult.godina === null) return false;
  return STAVKE_RESENJA.every((s) => jeStavkaPotpuna(parsedResult.stavke[s.vrsta]));
}

async function vecPostojiResenjeZaGodinu(businessId: string, godina: number | null): Promise<boolean> {
  if (godina === null) return false;
  const postojece = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId, year: godina } },
  });
  return postojece !== null;
}

export type PregledZaPotvrdu = {
  uploadId: string;
  fileName: string;
  parsedResult: ProcitanoResenje;
  svePotpuno: boolean;
  vecPostojiZaGodinu: boolean;
};

async function napraviPregled(
  businessId: string,
  upload: { id: string; fileName: string; parsedResult: ProcitanoResenje },
): Promise<PregledZaPotvrdu> {
  return {
    uploadId: upload.id,
    fileName: upload.fileName,
    parsedResult: upload.parsedResult,
    svePotpuno: jePregledPotpun(upload.parsedResult),
    vecPostojiZaGodinu: await vecPostojiResenjeZaGodinu(businessId, upload.parsedResult.godina),
  };
}

// Za SSR (page.tsx) - poslednji pročitan, još NEPOTVRĐEN upload firme ulogovanog korisnika. Zadatak:
// "Ako korisnik osveži stranicu, ekran provere se ponovo prikazuje za njegov poslednji pročitani,
// nepotvrđen fajl."
export async function ucitajPregledZaPotvrdu(userId: string): Promise<PregledZaPotvrdu | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const upload = await prisma.taxDocumentUpload.findFirst({
    where: { businessId: biznis.id, status: "procitano" },
    orderBy: { createdAt: "desc" },
  });
  if (!upload || !upload.parsedResult) return null;

  return napraviPregled(biznis.id, {
    id: upload.id,
    fileName: upload.fileName,
    parsedResult: upload.parsedResult as unknown as ProcitanoResenje,
  });
}

// Za "Ispravi iznose" (/porez/unos?uploadId=...) - PRONAĐI i PROVERI vlasništvo PRE upotrebe (zadatak:
// "u URL sme najviše sam id uploada, uz proveru vlasništva"). Vraća null i za tuđi i za nepostojeći i za
// već potvrđen upload - pozivalac tad tiho prelazi na uobičajen tok (bez uploada).
export async function nadjiNepotvrdjenUpload(userId: string, uploadId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return prisma.taxDocumentUpload.findFirst({
    where: { id: uploadId, businessId: biznis.id, status: "procitano" },
  });
}

// Deli ih "Sve je tačno, sačuvaj" (odmah ispod) i /porez/unos/actions.ts (posle ručne ispravke) - briše
// ORIGINALNI fajl iz storage-a i markira upload kao potvrđen. parsedResult se BRIŠE (SQL NULL, ne JSON
// "null") - vrednosti su već upisane u TaxDecision/TaxObligation, nema razloga da se čuva duplikat
// pročitanih podataka (PIB, iznosi, računi) duže nego što treba - odluka samostalno doneta, javljeno u
// izveštaju.
export async function oznaciUploadPotvrdjenim(upload: UploadZaPotvrdu): Promise<void> {
  await fileStorage.delete(upload.storageKey);
  await prisma.taxDocumentUpload.update({
    where: { id: upload.id },
    data: { status: "potvrdjeno", parsedResult: Prisma.DbNull },
  });
}

export type PotvrdiRezultat = SacuvajRucniUnosRezultat;

// "Sve je tačno, sačuvaj" (Rez4c) - NE prima vrednosti sa klijenta, čita ih iz TaxDocumentUpload
// (pronađenog ISKLJUČIVO preko firme ulogovanog korisnika). Odbrambeno PONOVO provera potpunost
// (zadatak tačka 2 kaže da dugme UI sakriva kad nešto nedostaje - ovde se to NIKAD ne veruje "na reč").
export async function potvrdiProcitanoResenje(userId: string, uploadId: string): Promise<PotvrdiRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const upload = await prisma.taxDocumentUpload.findFirst({
    where: { id: uploadId, businessId: biznis.id, status: "procitano" },
  });
  if (!upload || !upload.parsedResult) {
    return { ok: false, razlog: "Rešenje nije pronađeno ili je već potvrđeno." };
  }

  const parsedResult = upload.parsedResult as unknown as ProcitanoResenje;
  if (!jePregledPotpun(parsedResult)) {
    return { ok: false, razlog: "Neka polja nisu pročitana - ispravi ih pre čuvanja." };
  }

  const iznosi = {} as IznosiPoVrsti;
  const kontakt = {} as KontaktPoVrsti;
  for (const s of STAVKE_RESENJA) {
    const stavka = parsedResult.stavke[s.vrsta];
    iznosi[s.vrsta] = stavka.mesecniIznosPara as number;
    kontakt[s.vrsta] = { racun: stavka.racunPrimaoca, poziv: stavka.pozivNaBroj };
  }

  const rezultat = await sacuvajRucniUnosPoreza(userId, parsedResult.godina as number, iznosi, kontakt, {
    pib: parsedResult.pib,
    fileName: upload.fileName,
    source: "procitano",
  });
  if (!rezultat.ok) return rezultat;

  await oznaciUploadPotvrdjenim(upload);
  return { ok: true };
}
