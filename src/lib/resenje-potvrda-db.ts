// Provera i čuvanje pročitanog rešenja (Korak 10e-3/10e-4, frejm Rez4c/PhRez4c, Rez5/PhRez5). NE dira
// čitač (resenje-citanje.ts) - PIB poređenje samo (Korak 10e-4) je u resenje-citanje-db.ts, odmah posle
// čitanja (mora da upiše status pre nego što se bilo šta drugo desi). Ovde se SAMO čita već upisan
// TaxDocumentUpload i poziva POSTOJEĆA funkcija za čuvanje (sacuvajRucniUnosPoreza, Korak 10b-1), sa
// istim validacijama. Pristup isključivo preko prijavljenog korisnika i njegove firme, nikad preko id-a
// sa klijenta bez provere vlasništva.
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

// Da li je SVE pročitano i potvrđeno (Korak 10e-3 tačka 6 + Korak 10e-4 tačka 2): godina bez vrednosti,
// bilo koje polje bilo koje stavke, ILI nepotvrđen PIB (pročitan PIB ili PIB firme nedostaje - STVARNO
// neslaganje nikad ne stigne dovde, to je već "pogresna_firma", rešeno u resenje-citanje-db.ts) - sve se
// tretira isto, "treba ručna provera" (samo "Ispravi iznose", bez dugmeta za čuvanje).
export function jePregledPotpun(parsedResult: ProcitanoResenje, pibFirme: string | null): boolean {
  if (parsedResult.godina === null) return false;
  if (parsedResult.pib === null || !pibFirme) return false;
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
  biznis: { id: string; pib: string },
  upload: { id: string; fileName: string; parsedResult: ProcitanoResenje },
): Promise<PregledZaPotvrdu> {
  return {
    uploadId: upload.id,
    fileName: upload.fileName,
    parsedResult: upload.parsedResult,
    svePotpuno: jePregledPotpun(upload.parsedResult, biznis.pib),
    vecPostojiZaGodinu: await vecPostojiResenjeZaGodinu(biznis.id, upload.parsedResult.godina),
  };
}

// Gradi pregled za TAČNO ODREĐEN upload (poznat id) - koristi otpremiIProcitajResenje odmah posle
// uspešnog čitanja (resenje-citanje-db.ts), da klijent dobije ekran provere BEZ čekanja na osvežavanje.
export async function sastaviPregled(userId: string, uploadId: string): Promise<PregledZaPotvrdu | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const upload = await prisma.taxDocumentUpload.findFirst({
    where: { id: uploadId, businessId: biznis.id, status: "procitano" },
  });
  if (!upload || !upload.parsedResult) return null;
  return napraviPregled(biznis, {
    id: upload.id,
    fileName: upload.fileName,
    parsedResult: upload.parsedResult as unknown as ProcitanoResenje,
  });
}

export type StanjeDodajResenje =
  | { tip: "provera"; pregled: PregledZaPotvrdu }
  | { tip: "pogresna_firma"; uploadId: string; pibNaResenju: string; pibFirme: string };

// Za SSR (page.tsx) - poslednji upload firme ulogovanog korisnika koji JOŠ NIJE zatvoren (ni potvrđen,
// ni "učitaj drugo rešenje" posle pogrešne firme). Zadatak 10e-3: "Ako korisnik osveži stranicu, ekran
// provere se ponovo prikazuje..."; 10e-4: isto važi za Rez5 ("se vidi i posle osvežavanja stranice").
export async function ucitajStanjeDodajResenje(userId: string): Promise<StanjeDodajResenje | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const upload = await prisma.taxDocumentUpload.findFirst({
    where: { businessId: biznis.id, status: { in: ["procitano", "pogresna_firma"] } },
    orderBy: { createdAt: "desc" },
  });
  if (!upload) return null;

  if (upload.status === "pogresna_firma") {
    if (!upload.pibNaResenju || !upload.pibFirme) return null; // ne treba da se desi
    return { tip: "pogresna_firma", uploadId: upload.id, pibNaResenju: upload.pibNaResenju, pibFirme: upload.pibFirme };
  }

  if (!upload.parsedResult) return null;
  return {
    tip: "provera",
    pregled: await napraviPregled(biznis, {
      id: upload.id,
      fileName: upload.fileName,
      parsedResult: upload.parsedResult as unknown as ProcitanoResenje,
    }),
  };
}

// Za "Ispravi iznose" (/porez/unos?uploadId=...) - PRONAĐI i PROVERI vlasništvo PRE upotrebe (zadatak:
// "u URL sme najviše sam id uploada, uz proveru vlasništva"). Vraća null i za tuđi i za nepostojeći i za
// već potvrđen/zatvoren upload - pozivalac tad tiho prelazi na uobičajen tok (bez uploada). NEMA ovog
// puta za "pogresna_firma" (Rez5 nema vezu ka /porez/unos, samo "Učitaj drugo rešenje"/"Proveri podatke
// firme") - status mora biti TAČNO "procitano".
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
// (pronađenog ISKLJUČIVO preko firme ulogovanog korisnika). Odbrambeno PONOVO provera potpunost I PIB
// (zadatak 10e-3 tačka 2 / 10e-4 tačka 2 - UI sakriva dugme kad nešto nedostaje, ali se to NIKAD ne
// veruje "na reč" ovde).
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
  if (!jePregledPotpun(parsedResult, biznis.pib)) {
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

// "Učitaj drugo rešenje" (Rez5, Korak 10e-4 tačka 3) - fajl i pročitane vrednosti su VEĆ obrisani u
// trenutku otkrivanja neslaganja (resenje-citanje-db.ts); ovo samo zatvara red (status "zatvoreno") da
// se Rez5 više ne prikazuje posle osvežavanja, i vraća korisnika na praznu zonu za prevlačenje (Rez2).
export async function zatvoriPogresnuFirmu(userId: string, uploadId: string): Promise<void> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return;
  await prisma.taxDocumentUpload.updateMany({
    where: { id: uploadId, businessId: biznis.id, status: "pogresna_firma" },
    data: { status: "zatvoreno" },
  });
}
