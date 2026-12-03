// Povezuje upload (Korak 10e-1, tax-document-upload-db.ts) sa AI čitanjem (Korak 10e-2,
// resenje-citanje.ts): otpremiResenje se NE menja (ostaje nezavisno testiran), ovde se samo poziva, a
// zatim se ODMAH pokreće čitanje nad upravo sačuvanim fajlom i upisuje rezultat u ISTI red.
// Dnevni limit čitanja (Korak 10e-7e: podignut sa 5 na 10 - videti NAJVISE_CITANJA_DNEVNO, jedino mesto
// gde se ovaj broj navodi) se računa PO FIRMI ulogovanog korisnika - ova aplikacija ima tačno jednu
// firmu po korisniku (getBusinessForUser), pa je to isto. Provera limita je PRE čuvanja fajla (kao i
// provera tipa/veličine) - fajl koji danas ne može da se pročita se i ne čuva (korisnik odmah vidi
// poruku i može da pokuša sutra ili unese ručno).
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { fileStorage } from "./file-storage";
import { otpremiResenjeZaFirmu } from "./tax-document-upload-db";
import { obrisiNapustenaOtpremanja } from "./resenje-ciscenje-db";
import { procitajResenje, type ProcitanoResenje } from "./resenje-citanje";
import { sastaviPregledZaFirmu, type StanjePrikazaResenja } from "./resenje-potvrda-db";

export const NAJVISE_CITANJA_DNEVNO = 10;

// Korak 10e-3: nakon čitanja klijentu treba i pregled za ekran provere (Rez4c), ne samo potvrda uploada -
// isti oblik koji gradi i sastaviPregled (resenje-potvrda-db.ts) za slučaj osvežavanja stranice.
// Korak 10e-4: ako se pročitani PIB ne poklapa sa PIB-om firme, ide se na Rez5 ("pogresna_firma") umesto
// na Rez4c - ovaj ishod se vraća ODMAH (bez čekanja na osvežavanje stranice).
export type RezultatOtpremanjaICitanja =
  | {
      tip: "procitano";
      uploadId: string;
      fileName: string;
      sizeBytes: number;
      // Korak 10e-7d: svi uključeni fajlovi + odluka ekrana (koja grupa fali, ako ijedna).
      uploadi: { id: string; fileName: string }[];
      stanjePrikaza: StanjePrikazaResenja;
      parsedResult: ProcitanoResenje;
      svePotpuno: boolean;
      vecPostojiZaGodinu: boolean;
      jeNovijaGodina: boolean;
    }
  | { tip: "pogresna_firma"; uploadId: string; pibNaResenju: string; pibFirme: string }
  | { tip: "greska"; razlog: string };

function pocetakDanasnjegDana(): Date {
  const danas = new Date();
  return new Date(danas.getFullYear(), danas.getMonth(), danas.getDate());
}

async function brojCitanjaDanas(businessId: string): Promise<number> {
  return prisma.taxDocumentUpload.count({
    where: {
      businessId,
      // "pogresna_firma" (Korak 10e-4) TAKOĐE računa kao potrošeno čitanje (zadatak tačka 4) - model je
      // pozvan i platio se bez obzira na ishod poređenja PIB-a.
      status: { in: ["procitano", "greska_citanja", "pogresna_firma"] },
      createdAt: { gte: pocetakDanasnjegDana() },
    },
  });
}

// Samo cifre - isti princip kao normalizujRacunPrimaoca (racun-primaoca.ts), ali namerno odvojena
// funkcija (PIB nema veze sa računima/pozivom na broj, ne treba im deliti modul zbog slučajne sličnosti).
function normalizujPib(pib: string): string {
  return pib.replace(/\D/g, "");
}

// true SAMO kad su OBA PIB-a stvarno pročitana/postavljena i njihove cifre se RAZLIKUJU (zadatak tačka
// 2: nedostajući PIB na BILO KOJOJ strani NIJE neslaganje, samo "nepotvrđeno" - to ostaje na Rez4c).
function jePibNeuskladjen(procitanPib: string | null, businessPib: string | null): boolean {
  if (!procitanPib || !businessPib) return false;
  const a = normalizujPib(procitanPib);
  const b = normalizujPib(businessPib);
  if (!a || !b) return false;
  return a !== b;
}

// Korak 10e-9: jezgro PO FIRMI (deljeno sa prijemom mejla, prijem-mejla-db.ts) - prima biznis koji
// pozivalac VEĆ ima (mejl ruta ga mora pročitati i ranije, da nađe firmu/proveri pošiljaoca), ne traži ga
// ponovo. otpremiIProcitajResenje ispod je tanak omotač preko ULOGOVANOG korisnika, ponašanje
// nepromenjeno (isti testovi).
// Korak 10e-10: opciono "izvor" - prosleđuje se nepromenjeno u otpremiResenjeZaFirmu (podrazumevano
// "aplikacija" tamo).
export async function otpremiIProcitajResenjeZaFirmu(
  biznis: { id: string; pib: string },
  fajl: { ime: string; velicina: number; bajtovi: Buffer },
  izvor?: "aplikacija" | "mejl",
): Promise<RezultatOtpremanjaICitanja> {
  // Korak 10e-7e: jeftino mesto za čišćenje napuštenih otpremanja (nema zakazanog posla još) - radi se
  // PRE provere limita (redosled nije bitan za sâm limit, cilja SAMO redove starije od 7 dana, van
  // dnevnog prozora - brojCitanjaDanas ispod gleda samo poslednja 24 sata). Greška ovde NIKAD ne obara
  // otpremanje (zadatak) - uhvaćena i samo zabeležena.
  try {
    await obrisiNapustenaOtpremanja(biznis.id);
  } catch (greska) {
    console.error("Čišćenje napuštenih otpremanja rešenja nije uspelo:", greska);
  }

  if ((await brojCitanjaDanas(biznis.id)) >= NAJVISE_CITANJA_DNEVNO) {
    return {
      tip: "greska",
      razlog: `Dostigao si dnevni limit od ${NAJVISE_CITANJA_DNEVNO} AI čitanja rešenja. Pokušaj ponovo sutra, ili unesi iznose ručno.`,
    };
  }

  const otpremljeno = await otpremiResenjeZaFirmu(biznis.id, fajl, izvor);
  if (!otpremljeno.ok) return { tip: "greska", razlog: otpremljeno.razlog };

  const upload = await prisma.taxDocumentUpload.findUnique({ where: { id: otpremljeno.uploadId } });
  if (!upload) return { tip: "greska", razlog: "Rešenje nije moglo da se učita." }; // ne treba da se desi

  const procitano = await procitajResenje(await fileStorage.read(upload.storageKey), upload.mimeType);

  if (!procitano.ok) {
    await prisma.taxDocumentUpload.update({
      where: { id: upload.id },
      data: { status: "greska_citanja" },
    });
    return { tip: "greska", razlog: procitano.razlog };
  }

  // Korak 10e-4: poređenje PIB-a PRE nego što se bilo šta trajno upiše/ponudi za čuvanje. Nepoklapanje -
  // fajl i pročitane vrednosti se ODMAH brišu (ostaju samo dva PIB-a, za Rez5), nikad status "procitano".
  if (jePibNeuskladjen(procitano.rezultat.pib, biznis.pib)) {
    await fileStorage.delete(upload.storageKey);
    await prisma.taxDocumentUpload.update({
      where: { id: upload.id },
      // parsedResult NIKAD nije upisan pre ovoga (status je bio "ucitano") - ostaje null bez dodatne
      // izmene (zadatak: "sve pročitane vrednosti" se brišu/ne upisuju, ne čuvaju se ni privremeno).
      data: {
        status: "pogresna_firma",
        pibNaResenju: procitano.rezultat.pib,
        pibFirme: biznis.pib,
      },
    });
    return {
      tip: "pogresna_firma",
      uploadId: upload.id,
      pibNaResenju: procitano.rezultat.pib as string,
      pibFirme: biznis.pib,
    };
  }

  await prisma.taxDocumentUpload.update({
    where: { id: upload.id },
    data: { status: "procitano", parsedResult: procitano.rezultat },
  });
  const pregled = await sastaviPregledZaFirmu(biznis, upload.id);
  if (!pregled) return { tip: "greska", razlog: "Rešenje nije moglo da se učita." }; // ne treba da se desi
  return {
    tip: "procitano",
    uploadId: pregled.uploadId,
    fileName: pregled.fileName,
    sizeBytes: otpremljeno.sizeBytes,
    uploadi: pregled.uploadi,
    stanjePrikaza: pregled.stanjePrikaza,
    parsedResult: pregled.parsedResult,
    svePotpuno: pregled.svePotpuno,
    vecPostojiZaGodinu: pregled.vecPostojiZaGodinu,
    jeNovijaGodina: pregled.jeNovijaGodina,
  };
}

export async function otpremiIProcitajResenje(
  userId: string,
  fajl: { ime: string; velicina: number; bajtovi: Buffer },
): Promise<RezultatOtpremanjaICitanja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { tip: "greska", razlog: "Firma ne postoji." };
  return otpremiIProcitajResenjeZaFirmu(biznis, fajl);
}
