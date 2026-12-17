// Korak "Mejlovi banke 8h" - JEDINO mesto koje čita BankEmailAttachment.bajtovi (sirovi PDF prilog pravog
// obrasca banke). Vlasništvo se proverava OVDE preko getBusinessForUser (nikad preko id-a sa klijenta) -
// isti princip kao potpis-db.ts. Bira PRVI prilog koji NOSI bajtove (isto pravilo kao ingest-gate u
// mejl-banke-obrada-db.ts - obično postoji tačno jedan pravi PDF prilog po mejlu).
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";

export async function ucitajPrilogObrascaZaMejl(userId: string, bankEmailId: string): Promise<Buffer | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const mejl = await prisma.bankEmail.findFirst({
    where: { id: bankEmailId, businessId: biznis.id },
    select: { attachments: { select: { bajtovi: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!mejl) return null;

  const prvi = mejl.attachments.find((p) => p.bajtovi != null);
  return prvi?.bajtovi ? Buffer.from(prvi.bajtovi) : null;
}
