// AI knjigovođa, Korak 2 od 3 - ograničenje broja poruka po korisniku (zadatak tačka 4). Isti princip kao
// brojMejlovaBankeUPoslednjemSatu (mejl-banke-obrada-db.ts, KLIZEĆI prozor, NEMA nove tabele/brojača -
// broji se direktno iz AiMessage.createdAt) za "10 minuta" granicu, i isti princip kao brojCitanjaDanas
// (resenje-citanje-db.ts, POČETAK kalendarskog dana preko pocetakDanaUtc) za "100 dnevno" granicu - obe
// granice su po KORISNIKU (ne po razgovoru), preko SVIH razgovora, zato se broji role:"user" poruke
// (korisnikovi zahtevi su ono što troši API poziv, ne asistentovi odgovori) iz SVIH razgovora tog
// korisnika (conversation.userId, bez obzira koji je conversationId).
import { pocetakDanaUtc } from "./datum";
import { prisma } from "./prisma";

export const NAJVISE_PORUKA_U_10_MIN = 20;
export const NAJVISE_PORUKA_DNEVNO = 100;

async function brojPorukaUPoslednjih10Minuta(userId: string): Promise<number> {
  const desetMinutaUnazad = new Date(Date.now() - 10 * 60 * 1000);
  return prisma.aiMessage.count({
    where: { role: "user", conversation: { userId }, createdAt: { gte: desetMinutaUnazad } },
  });
}

async function brojPorukaDanas(userId: string): Promise<number> {
  return prisma.aiMessage.count({
    where: { role: "user", conversation: { userId }, createdAt: { gte: pocetakDanaUtc() } },
  });
}

export type RezultatProvereOgranicenja = { ok: true } | { ok: false; poruka: string };

// Poziva se PRE čuvanja nove korisnikove poruke (zadatak: "prekoračenje vraća jasnu poruku, bez poziva
// API-ja") - oba limita su na BROJ poruka koje bi korisnik imao POSLE ove, zato je provera >= (ne >)
// granice PRE upisa.
export async function proveriOgranicenjePoruka(userId: string): Promise<RezultatProvereOgranicenja> {
  if ((await brojPorukaUPoslednjih10Minuta(userId)) >= NAJVISE_PORUKA_U_10_MIN) {
    return {
      ok: false,
      poruka: `Dostigao si limit od ${NAJVISE_PORUKA_U_10_MIN} poruka AI knjigovođi u poslednjih 10 minuta. Sačekaj malo pa pokušaj ponovo.`,
    };
  }
  if ((await brojPorukaDanas(userId)) >= NAJVISE_PORUKA_DNEVNO) {
    return {
      ok: false,
      poruka: `Dostigao si dnevni limit od ${NAJVISE_PORUKA_DNEVNO} poruka AI knjigovođi. Pokušaj ponovo sutra.`,
    };
  }
  return { ok: true };
}
