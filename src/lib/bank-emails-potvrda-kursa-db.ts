// Mejlovi banke, Korak "Mejlovi banke 7c" ("Potvrdi i upiši", Mb13 -> Mb14) - DB sloj za PISANJE, odvojen
// od bank-emails-db.ts (taj fajl je namerno "samo čitanje") - isti princip izolacije kao
// bank-emails-odobri-db.ts.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { dogadjajKursUpisan, zameniRecenicuKursUpisan } from "./mejl-banke-potvrda-kursa";
import type { IstorijaStavka } from "./mejl-banke-odobri";

export type RezultatPotvrdeKursa = { ishod: "upisano" } | { ishod: "vec_upisano" } | { ishod: "nije_moguce" };

// Atomski i idempotentno (zadatak tačka 4): updateMany sa WHERE koji PONOVO potvrđuje da nalog i dalje
// čeka kurs (fxKurs: null, status u poslato_banci/poslato_automatski, fxProdatoAmount != null) - dupli
// klik ili drugi tab gubi trku (count 0) i vraća "vec_upisano" bez drugog upisa u Istoriju. Pre-provera
// ispod (findFirst) postoji SAMO za bolju poruku pozivaocu (razlikuje "ne postoji/nije ova firma" od "već
// upisano"), stvarna zaštita od race-a je atomski updateMany.
export async function potvrdiKurs(
  userId: string,
  id: string,
  ulaz: { kurs: number; dinariPara: number; sada: Date },
): Promise<RezultatPotvrdeKursa> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ishod: "nije_moguce" };

  const mejl = await prisma.bankEmail.findFirst({ where: { id, businessId: biznis.id } });
  if (!mejl) return { ishod: "nije_moguce" };
  if (mejl.fxKurs != null) return { ishod: "vec_upisano" };
  if (
    !(mejl.status === "poslato_banci" || mejl.status === "poslato_automatski") ||
    mejl.fxProdatoAmount == null
  ) {
    return { ishod: "nije_moguce" };
  }

  const postojecaIstorija = Array.isArray(mejl.istorija) ? (mejl.istorija as unknown as IstorijaStavka[]) : [];
  const novaIstorija = [...postojecaIstorija, dogadjajKursUpisan(ulaz.sada)];
  const novaStaSamUradio = zameniRecenicuKursUpisan(mejl.staSamUradio, ulaz.kurs, ulaz.dinariPara);

  const rezultat = await prisma.bankEmail.updateMany({
    where: {
      id,
      businessId: biznis.id,
      fxKurs: null,
      status: { in: ["poslato_banci", "poslato_automatski"] },
      fxProdatoAmount: { not: null },
    },
    data: {
      fxKurs: ulaz.kurs,
      fxDobijenoRsd: ulaz.dinariPara,
      fxKursZabelezenAt: ulaz.sada,
      istorija: novaIstorija,
      staSamUradio: novaStaSamUradio,
    },
  });
  if (rezultat.count === 0) return { ishod: "vec_upisano" };
  return { ishod: "upisano" };
}
