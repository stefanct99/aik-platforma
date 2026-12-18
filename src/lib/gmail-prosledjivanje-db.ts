// Mejlovi banke, Korak 9j ("Automatsko prosleđivanje", Mb33/Mb34) - DB sloj za potvrdni kod koji Gmail
// šalje kad korisnik doda našu adresu kao adresu za prosleđivanje. Prepoznavanje (bez AI čitanja) je u
// gmail-prosledjivanje.ts - ova datoteka samo upisuje/čita, pozvana iz prijem-mejla-db.ts (upis) i iz
// GET rute za ekran prosleđivanja (čitanje, scoped po firmi preko getBusinessForUser, isti princip kao
// potpis-db.ts - korisnik A nikad ne vidi kod firme B).
import { getBusinessForUser } from "./business";
import { jeIstekaoGmailKod } from "./gmail-prosledjivanje";
import { prisma } from "./prisma";

// Pozvano iz obradiPrijemMejla KADA je pošiljalac prepoznat (jeGmailProsledjivanjeMejl) - "kod" je null
// ako mejl nije sadržao prepoznatljiv broj (zadatak: "mejl bez koda" se tiho odbacuje, ne upisuje se
// ništa, ali se mejl i dalje NE prosleđuje dalje u mejlove banke/AI tok - to odlučuje pozivalac, ne ova
// funkcija). "Nov kod zamenjuje stari" (zadatak) - upsert po businessId (@unique), nema istorije.
export async function upisiGmailPotvrdniKodAkoJeste(
  businessId: string,
  kod: string | null,
  primljenoAt: Date,
): Promise<void> {
  if (!kod) return;
  await prisma.gmailPotvrdniKod.upsert({
    where: { businessId },
    create: { businessId, kod, primljenoAt },
    update: { kod, primljenoAt },
  });
}

export type GmailPotvrdniKodZaPrikaz = { kod: string; primljenoAt: Date } | null;

// Ruta /api/mejlovi-banke/gmail-potvrda (GET, Mb33/Mb34) - istekao kod (>=48h od primljenoAt) se vraća kao
// da ne postoji (zadatak: "posle toga se više ne prikazuje"); red se ne briše (nije ni na jednom drugom
// ekranu, nema potrebe za čišćenjem).
export async function ucitajGmailPotvrdniKod(userId: string, sada: Date): Promise<GmailPotvrdniKodZaPrikaz> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const red = await prisma.gmailPotvrdniKod.findUnique({ where: { businessId: biznis.id } });
  if (!red) return null;
  if (jeIstekaoGmailKod(red.primljenoAt, sada)) return null;
  return { kod: red.kod, primljenoAt: red.primljenoAt };
}
