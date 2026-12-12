// Mejlovi banke, Korak 8d ("Obrasci za banku" -> potpis, Mb16-Mb19) - DB sloj, isti princip kao
// bank-emails-podesavanja-db.ts: firma SAMO preko getBusinessForUser(userId), nikad preko id-a sa klijenta,
// da korisnik A ne može da pročita/izmeni/obriše potpis korisnika B. Validacija/normalizacija PNG-a
// (validacija-png.ts) se radi OVDE, pre upisa - pozivalac (actions.ts/ruta) nikad ne upisuje sirove bajtove.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { validirajINormalizujPotpisPng } from "./potpis/validacija-png";

export type RezultatPotpisa = { ok: true } | { ok: false; greska: string };

// Ruta /api/mejlovi-banke/potpis (GET) - vraća null za 404 (nema potpisa ILI firma ne pripada korisniku,
// isti odgovor za oba - ne otkriva da li tuđa firma IMA potpis, isti princip kao nadjiPotvrdjenDokument).
export async function nadjiPotpisFirme(userId: string): Promise<Buffer | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const red = await prisma.businessSignature.findUnique({ where: { businessId: biznis.id }, select: { png: true } });
  if (!red) return null;
  return Buffer.from(red.png);
}

// "Dodaj potpis"/"Promeni" (Mb17/Mb18) - upsert po businessId (jedan potpis po firmi, zadatak), novi UVEK
// zamenjuje stari red (ne čuva istoriju). bajtovi su SIROVI (iz generisiPotpisOdImena ILI iz "Nacrtaj"
// canvas-a) - validacija-png.ts ih normalizuje/proverava OVDE, pre upisa.
export async function sacuvajPotpisFirme(userId: string, bajtovi: Buffer): Promise<RezultatPotpisa> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, greska: "Firma ne postoji." };

  const provera = await validirajINormalizujPotpisPng(bajtovi);
  if (!provera.ok) return { ok: false, greska: provera.greska };

  // new Uint8Array(...) (ne direktno Buffer) - Prisma 7 traži Uint8Array<ArrayBuffer>, a Buffer je tipiziran
  // kao Uint8Array<ArrayBufferLike> (može biti SharedArrayBuffer), tsc odbija direktan upis bez kopije.
  const png = new Uint8Array(provera.png);
  await prisma.businessSignature.upsert({
    where: { businessId: biznis.id },
    create: { businessId: biznis.id, png },
    update: { png },
  });
  return { ok: true };
}

// "Ukloni" (Mb19) - briše red (ne samo prazno polje), sledeći ucitajPodesavanjaSlanja onda vraća
// potpisDodat:false (Mb16 "Još nije dodat"). deleteMany (ne delete) - idempotentno, drugi klik/tab ne baca
// grešku ako je red već obrisan.
export async function ukloniPotpisFirme(userId: string): Promise<RezultatPotpisa> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, greska: "Firma ne postoji." };
  await prisma.businessSignature.deleteMany({ where: { businessId: biznis.id } });
  return { ok: true };
}
