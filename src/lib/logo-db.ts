// "Popravka: ne radi otpremanje slike" - DB sloj za logo firme. Isti princip kao potpis-db.ts: firma SAMO
// preko getBusinessForUser(userId), nikad preko id-a sa klijenta, da korisnik A ne može da pročita/
// izmeni/obriše logo korisnika B. Validacija (logo/validacija-slike.ts) se radi OVDE, pre upisa - pozivalac
// (actions.ts) nikad ne upisuje sirove bajtove.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { validirajSlikuLoga } from "./logo/validacija-slike";

export type RezultatLoga = { ok: true } | { ok: false; greska: string };

// Ruta /api/podesavanja/logo (GET) - vraća null za 404 (nema loga ILI firma ne pripada korisniku, isti
// odgovor za oba - ne otkriva da li tuđa firma IMA logo, isti princip kao nadjiPotpisFirme).
export async function nadjiLogoFirme(userId: string): Promise<{ bajtovi: Buffer; mimeType: string } | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const red = await prisma.businessLogo.findUnique({
    where: { businessId: biznis.id },
    select: { bajtovi: true, mimeType: true },
  });
  if (!red) return null;
  return { bajtovi: Buffer.from(red.bajtovi), mimeType: red.mimeType };
}

// Stranica Profil i firma (SSR, ProfilFirmaPage) - SAMO da/ne, bez čitanja bajtova (do 2MB), za prvobitni
// prikaz dropzone vs. pregled.
export async function postojiLogoFirme(userId: string): Promise<boolean> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return false;
  const red = await prisma.businessLogo.findUnique({ where: { businessId: biznis.id }, select: { id: true } });
  return !!red;
}

// "Izaberi fajl" / prevlačenje - upsert po businessId (jedan logo po firmi), nov upload UVEK zamenjuje
// stari red (ne čuva istoriju). bajtovi su SIROVI (iz <input type="file"> ili drop događaja) - validacija-
// slike.ts ih proverava/rekoduje OVDE, pre upisa.
export async function sacuvajLogoFirme(userId: string, sirovi: Buffer): Promise<RezultatLoga> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, greska: "Firma ne postoji." };

  const provera = await validirajSlikuLoga(sirovi);
  if (!provera.ok) return { ok: false, greska: provera.greska };

  // new Uint8Array(...) (ne direktno Buffer) - Prisma 7 traži Uint8Array<ArrayBuffer>, a Buffer je tipiziran
  // kao Uint8Array<ArrayBufferLike> (može biti SharedArrayBuffer), tsc odbija direktan upis bez kopije.
  const bajtovi = new Uint8Array(provera.bajtovi);
  await prisma.businessLogo.upsert({
    where: { businessId: biznis.id },
    create: { businessId: biznis.id, bajtovi, mimeType: provera.mimeType },
    update: { bajtovi, mimeType: provera.mimeType },
  });
  return { ok: true };
}

// "Ukloni" - briše red (ne samo prazno polje), sledeći prikaz onda vraća logoPostoji:false (prazna
// dropzona). deleteMany (ne delete) - idempotentno, drugi klik ne baca grešku ako je red već obrisan.
export async function ukloniLogoFirme(userId: string): Promise<RezultatLoga> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, greska: "Firma ne postoji." };
  await prisma.businessLogo.deleteMany({ where: { businessId: biznis.id } });
  return { ok: true };
}
