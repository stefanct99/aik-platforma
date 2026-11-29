// Povezuje upload (Korak 10e-1, tax-document-upload-db.ts) sa AI čitanjem (Korak 10e-2,
// resenje-citanje.ts): otpremiResenje se NE menja (ostaje nezavisno testiran), ovde se samo poziva, a
// zatim se ODMAH pokreće čitanje nad upravo sačuvanim fajlom i upisuje rezultat u ISTI red.
// Dnevni limit čitanja (zadatak: "najviše 5 čitanja po korisniku dnevno") se računa PO FIRMI ulogovanog
// korisnika - ova aplikacija ima tačno jednu firmu po korisniku (getBusinessForUser), pa je to isto.
// Provera limita je PRE čuvanja fajla (kao i provera tipa/veličine) - fajl koji danas ne može da se
// pročita se i ne čuva (korisnik odmah vidi poruku i može da pokuša sutra ili unese ručno).
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { fileStorage } from "./file-storage";
import { otpremiResenje } from "./tax-document-upload-db";
import { procitajResenje, type ProcitanoResenje } from "./resenje-citanje";
import { ucitajPregledZaPotvrdu } from "./resenje-potvrda-db";

export const NAJVISE_CITANJA_DNEVNO = 5;

// Korak 10e-3: nakon čitanja klijentu treba i pregled za ekran provere (Rez4c), ne samo potvrda uploada -
// isti oblik koji koristi i ucitajPregledZaPotvrdu (resenje-potvrda-db.ts) za slučaj osvežavanja stranice.
export type RezultatOtpremanjaICitanja =
  | {
      ok: true;
      uploadId: string;
      fileName: string;
      sizeBytes: number;
      parsedResult: ProcitanoResenje;
      svePotpuno: boolean;
      vecPostojiZaGodinu: boolean;
    }
  | { ok: false; razlog: string };

function pocetakDanasnjegDana(): Date {
  const danas = new Date();
  return new Date(danas.getFullYear(), danas.getMonth(), danas.getDate());
}

async function brojCitanjaDanas(businessId: string): Promise<number> {
  return prisma.taxDocumentUpload.count({
    where: {
      businessId,
      status: { in: ["procitano", "greska_citanja"] },
      createdAt: { gte: pocetakDanasnjegDana() },
    },
  });
}

export async function otpremiIProcitajResenje(
  userId: string,
  fajl: { ime: string; velicina: number; bajtovi: Buffer },
): Promise<RezultatOtpremanjaICitanja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  if ((await brojCitanjaDanas(biznis.id)) >= NAJVISE_CITANJA_DNEVNO) {
    return {
      ok: false,
      razlog: `Dostigao si dnevni limit od ${NAJVISE_CITANJA_DNEVNO} AI čitanja rešenja. Pokušaj ponovo sutra, ili unesi iznose ručno.`,
    };
  }

  const otpremljeno = await otpremiResenje(userId, fajl);
  if (!otpremljeno.ok) return otpremljeno;

  const upload = await prisma.taxDocumentUpload.findUnique({ where: { id: otpremljeno.uploadId } });
  if (!upload) return { ok: false, razlog: "Rešenje nije moglo da se učita." }; // ne treba da se desi

  const procitano = await procitajResenje(await fileStorage.read(upload.storageKey), upload.mimeType);

  if (procitano.ok) {
    await prisma.taxDocumentUpload.update({
      where: { id: upload.id },
      data: { status: "procitano", parsedResult: procitano.rezultat },
    });
    // Korak 10e-3: isti pregled kao osvežavanje stranice (ucitajPregledZaPotvrdu) - jedan izvor istine za
    // "da li je sve pročitano"/"već postoji rešenje za tu godinu", ne duplirana logika ovde.
    const pregled = await ucitajPregledZaPotvrdu(userId);
    if (!pregled) return { ok: false, razlog: "Rešenje nije moglo da se učita." }; // ne treba da se desi
    return {
      ok: true,
      uploadId: pregled.uploadId,
      fileName: pregled.fileName,
      sizeBytes: otpremljeno.sizeBytes,
      parsedResult: pregled.parsedResult,
      svePotpuno: pregled.svePotpuno,
      vecPostojiZaGodinu: pregled.vecPostojiZaGodinu,
    };
  }

  await prisma.taxDocumentUpload.update({
    where: { id: upload.id },
    data: { status: "greska_citanja" },
  });
  return { ok: false, razlog: procitano.razlog };
}
