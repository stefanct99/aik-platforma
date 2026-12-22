// Raspored sekcija Početne - DB sloj (Korak Početna v2). Logika čitanja/spajanja je u pocetna-raspored.ts
// (čisto, bez baze) - ovde samo upis/čitanje PocetnaRaspored reda, isti obrazac kao notification-settings.ts.
import { prisma } from "./prisma";
import { podrazumevaniRaspored, ucitajIzSacuvanog, type SekcijaRasporeda } from "./pocetna-raspored";

export async function ucitajRasporedPocetne(userId: string): Promise<SekcijaRasporeda[]> {
  const red = await prisma.pocetnaRaspored.findUnique({ where: { userId } });
  if (!red) return podrazumevaniRaspored();
  return ucitajIzSacuvanog(red.sekcije);
}

export async function sacuvajRasporedPocetne(userId: string, sekcije: SekcijaRasporeda[]): Promise<void> {
  await prisma.pocetnaRaspored.upsert({
    where: { userId },
    create: { userId, sekcije },
    update: { sekcije },
  });
}
