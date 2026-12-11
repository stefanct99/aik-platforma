// Mejlovi banke, Korak 7b - DB sloj za uparivanje odgovora banke sa nalogom za prodaju deviza. Pozvan
// ISKLJUČIVO iz mejl-banke-obrada-db.ts (obradiMejlBanke), isti princip izolacije kao
// mejl-banke-auto-slanje-db.ts (pure logika odvojena u mejl-banke-odgovor-banke.ts, ovde samo baza).
//
// Redosled poziva (obradiMejlBanke): 1) pronadjiKandidateZaUparivanje + upariOdgovorBanke (čisto,
// odlučuje status REPLY mejla PRE čuvanja), 2) sacuvajMejlBanke (REPLY mejl, dobija svoj id), 3) ako je
// upareno - pokusajVezivanjeOdgovora (atomski upis u Istoriju NALOGA, referenca na id iz koraka 2); ako
// taj upis izgubi trku (nalog se u međuvremenu promenio), ispraviNaTrebaPomoc vraća REPLY mejl na
// treba_pomoc (zadatak: nijedan odgovor se tiho ne gubi, mejl ostaje sačuvan čak i kad vezivanje ne uspe).
import { prisma } from "./prisma";
import { dogadjajBankaOdgovorila, type KandidatZaUparivanje } from "./mejl-banke-odgovor-banke";
import { recenicaBankaOdgovorilaZaNalog } from "./mejl-banke-potvrda-kursa";
import type { IstorijaStavka } from "./mejl-banke-odobri";

// Lagano suženje upita (kind="priliv" - SAMO takvi redovi mogu uopšte biti kandidat, zadatak) kao
// optimizacija - puno filtriranje (status/fxProdatoAmount/fxKurs/domen) ide u čistoj funkciji
// upariOdgovorBanke (mejl-banke-odgovor-banke.ts), NE ovde, da bi svi uslovi bili testirani bez baze.
export async function pronadjiKandidateZaUparivanje(businessId: string): Promise<KandidatZaUparivanje[]> {
  return prisma.bankEmail.findMany({
    where: { businessId, kind: "priliv" },
    select: { id: true, status: true, kind: true, fxProdatoAmount: true, fxKurs: true, replyTo: true },
  });
}

// Atomski, idempotentno (zadatak): updateMany sa uslovom koji PONOVO potvrđuje da je nalog i dalje
// valjan kandidat u trenutku upisa (status/kind/fxProdatoAmount/fxKurs) - sprečava upis ako je nešto
// drugo u međuvremenu promenilo nalog (npr. 7c upisao kurs). false = "trka izgubljena", pozivalac tad
// ispravlja REPLY mejl na treba_pomoc (ispraviNaTrebaPomoc ispod).
// procitano (Korak 7c) - kurs/dinari koje je AI pročitao (već provereni, oba null ako čitanje nije
// uspelo/nije dosledno) - upisuju se u ISTI "Banka odgovorila" događaj, i biraju jednu od dve rečenice
// dopisane na kraj "Šta sam uradio" naloga (zadatak tačka 3, Mb13 vs. Mb15).
export async function pokusajVezivanjeOdgovora(
  nalogId: string,
  mejlOdgovoraId: string,
  sada: Date,
  procitano: { kurs: number | null; dinari: number | null },
): Promise<boolean> {
  const nalog = await prisma.bankEmail.findUnique({ where: { id: nalogId }, select: { istorija: true, staSamUradio: true } });
  if (!nalog) return false;
  const postojecaIstorija = Array.isArray(nalog.istorija) ? (nalog.istorija as unknown as IstorijaStavka[]) : [];
  const dogadjaj = dogadjajBankaOdgovorila(sada, mejlOdgovoraId, procitano);
  const novaStaSamUradio = [...nalog.staSamUradio, recenicaBankaOdgovorilaZaNalog(procitano)];
  const rezultat = await prisma.bankEmail.updateMany({
    where: {
      id: nalogId,
      status: { in: ["poslato_banci", "poslato_automatski"] },
      kind: "priliv",
      fxProdatoAmount: { not: null },
      fxKurs: null,
    },
    data: { istorija: [...postojecaIstorija, dogadjaj], staSamUradio: novaStaSamUradio },
  });
  return rezultat.count === 1;
}

// REPLY mejl je VEĆ sačuvan kao "ignorisano" (pretpostavljeno upareno) - vezivanje ipak nije uspelo
// (izgubljena trka), vraća ga na treba_pomoc sa ispravljenom "Šta sam uradio" rečenicom. Atomski (status
// "ignorisano" u WHERE) - isti idiom kao svuda u ovom modulu.
export async function ispraviNaTrebaPomoc(mejlId: string, staSamUradio: string[]): Promise<void> {
  await prisma.bankEmail.updateMany({
    where: { id: mejlId, status: "ignorisano" },
    data: { status: "treba_pomoc", staSamUradio },
  });
}
