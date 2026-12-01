// Upload rešenja Poreske uprave (Korak 10e-1) - čita se SAMO firma ULOGOVANOG korisnika (userId dolazi
// iz sesije, nikad businessId sa klijenta), isti princip kao porez-nacin-placanja-db.ts. BEZ čitanja
// sadržaja fajla (10e-2) i BEZ upisa u TaxDecision/TaxObligation (10e-3) - ovde se upisuje SAMO
// TaxDocumentUpload.
import { getBusinessForUser } from "./business";
import { ekstenzijaZaTip, mimeTipZa, prepoznajTipFajla } from "./file-type";
import { fileStorage } from "./file-storage";
import { prisma } from "./prisma";

const NAJVECA_VELICINA_BAJTOVA = 20 * 1024 * 1024; // 20 MB (frejm Rez2/PhRez2, spec 3.9)

export type RezultatUploadaResenja =
  | { ok: true; uploadId: string; fileName: string; sizeBytes: number }
  | { ok: false; razlog: string };

// Korak 10e-9: jezgro PO FIRMI (deljeno sa prijemom mejla, prijem-mejla-db.ts, koji nema userId) -
// otpremiResenje ispod je tanak omotač preko ULOGOVANOG korisnika, ponašanje nepromenjeno (isti testovi).
// Korak 10e-10: opciono "izvor" (podrazumevano "aplikacija", šema već to garantuje) - prijem mejla je
// JEDINI pozivalac koji eksplicitno šalje "mejl".
export async function otpremiResenjeZaFirmu(
  businessId: string,
  fajl: { ime: string; velicina: number; bajtovi: Buffer },
  izvor: "aplikacija" | "mejl" = "aplikacija",
): Promise<RezultatUploadaResenja> {
  if (fajl.velicina === 0) {
    return { ok: false, razlog: "Nije izabran fajl." };
  }
  if (fajl.velicina > NAJVECA_VELICINA_BAJTOVA) {
    return { ok: false, razlog: `"${fajl.ime}" je preko 20 MB, nije učitano.` };
  }

  // Stvaran sadržaj odlučuje tip, ne ekstenzija/deklarisani MIME (zadatak) - videti file-type.ts.
  const prepoznat = prepoznajTipFajla(fajl.bajtovi);
  if (!prepoznat.ok) {
    return { ok: false, razlog: prepoznat.razlog };
  }

  const storageKey = await fileStorage.save(fajl.bajtovi, ekstenzijaZaTip(prepoznat.tip));

  const upload = await prisma.taxDocumentUpload.create({
    data: {
      businessId,
      storageKey,
      fileName: fajl.ime,
      mimeType: mimeTipZa(prepoznat.tip),
      sizeBytes: fajl.velicina,
      status: "ucitano",
      izvor,
    },
  });

  return { ok: true, uploadId: upload.id, fileName: upload.fileName, sizeBytes: upload.sizeBytes };
}

export async function otpremiResenje(
  userId: string,
  fajl: { ime: string; velicina: number; bajtovi: Buffer },
): Promise<RezultatUploadaResenja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };
  return otpremiResenjeZaFirmu(biznis.id, fajl);
}
