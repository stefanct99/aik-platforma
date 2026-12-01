// Čišćenje NAPUŠTENIH otpremanja rešenja Poreske uprave (Korak 10e-7e) - korisnik otpremi fajl i NIKAD
// ga ne potvrdi (ni "Sve je tačno, sačuvaj", ni ručni unos preko "Ispravi iznose", ni "Učitaj drugo
// rešenje" posle pogrešne firme) - red i fajl bi inače ostali zauvek. Briše SAMO redove starije od
// DANA_DO_CISCENJA_NAPUSTENIH dana u statusima koji JOŠ IMAJU fajl na disku: "ucitano" (otpremljen, čeka
// se čitanje - ne treba da se desi da ostane dugo u ovom statusu, ali se ovde ipak pokriva), "procitano"
// (pročitan, nepotvrđen), "greska_citanja" i "pogresna_firma" (fajl im je već obrisan ranije u 10e-4
// slučaju pogrešne firme - ovde se taj status i dalje navodi radi potpunosti/budućih izmena, brisanje
// nepostojećeg fajla je bezopasno, fileStorage.delete koristi rm sa force:true).
//
// "potvrdjeno" i "zatvoreno" se NIKAD ne brišu - nemaju fajl (već obrisan pri potvrdi/zatvaranju), i
// služe kao evidencija/brojanje dnevnog limita čitanja (resenje-citanje-db.ts, brojCitanjaDanas) - taj
// limit gleda SAMO poslednja 24 sata, pa brisanje redova starijih od 7 dana ne može da ga promeni.
import { prisma } from "./prisma";
import { fileStorage } from "./file-storage";

export const DANA_DO_CISCENJA_NAPUSTENIH = 7;

const STATUSI_SA_FAJLOM = ["ucitano", "procitano", "greska_citanja", "pogresna_firma"];

function granicaCiscenja(): Date {
  const granica = new Date();
  granica.setDate(granica.getDate() - DANA_DO_CISCENJA_NAPUSTENIH);
  return granica;
}

// businessId: čisti SAMO tu firmu (poziva se pri otpremanju, resenje-citanje-db.ts). Izostavljeno: SVE
// firme odjednom (zadatak tačka 2 - "radi i za jednu firmu i za sve firme", za budući zakazan posao -
// ovaj korak ga samo priprema, ne dodaje sâm zakazan posao).
export async function obrisiNapustenaOtpremanja(businessId?: string): Promise<{ obrisano: number }> {
  const redovi = await prisma.taxDocumentUpload.findMany({
    where: {
      ...(businessId ? { businessId } : {}),
      status: { in: STATUSI_SA_FAJLOM },
      createdAt: { lt: granicaCiscenja() },
    },
    select: { id: true, storageKey: true },
  });
  if (redovi.length === 0) return { obrisano: 0 };

  await Promise.all(redovi.map((r) => fileStorage.delete(r.storageKey)));
  await prisma.taxDocumentUpload.deleteMany({ where: { id: { in: redovi.map((r) => r.id) } } });
  return { obrisano: redovi.length };
}
