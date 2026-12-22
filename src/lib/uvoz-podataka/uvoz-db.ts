// Upis/čitanje za "Prvi ulaz" deo 2 (uvoz podataka) - orkestracija (fajlovi -> parsiranje -> pregled ->
// potvrda/upis), bez dupliranja postojeće logike prihoda/limita/kursa (zadatak: "ne dupliraj formule").
import { prisma } from "../prisma";
import { fileStorage } from "../file-storage";
import { createInvoiceWithHistory } from "../invoices";
import { popuniKurseveKojiNedostaju } from "../kursevi/kursevi-db";
import { getPrihodiZaKorisnika } from "../prihodi-db";
import { prepoznajTipUvoznogFajla } from "./fajl-tip";
import { procitajExcelIliCsv } from "./parsiranje-excel-csv";
import { procitajPdfPomocuAi, procitajTekstPomocuAi } from "./parsiranje-ai";
import { oznaciDuplikateFaktura, oznaciDuplikateUplata, type PostojecaFaktura, type PostojecaUplata } from "./uvoz-dedup";
import { oznaciPonavljajuceFakture } from "./uvoz-ponavljanje";
import type { RezultatParsiranjaTabele } from "./tipovi";
import { sledeciMesecSaDanom } from "../recurring-status";
import { izracunajPausalniLimit } from "../pausalni-limit";
import * as XLSX from "xlsx";

const NAJVECA_VELICINA_FAJLA = 20 * 1024 * 1024;
const NAJVISE_FAJLOVA = 10;

export { NAJVECA_VELICINA_FAJLA, NAJVISE_FAJLOVA };

// Aktivan uvoz za firmu - najnoviji koji NIJE "zavrsen" (zadatak: redom ubacivanje->pregled->rezultat
// pripadaju ISTOM uvozu dok se ne potvrdi; posle potvrde sledeći put se pravi nov). Nema modela "jedan
// aktivan po firmi" u šemi - ovo je pravilo APLIKACIJE (isti princip kao "jedan podrazumevani račun po
// valuti" na BankAccount, videti komentar tamo), primenjeno ovde kroz findFirst+orderBy.
export async function ucitajIliZapocniUvoz(businessId: string) {
  const postojeci = await prisma.importBatch.findFirst({
    where: { businessId, status: { not: "zavrsen" } },
    orderBy: { createdAt: "desc" },
  });
  if (postojeci) return postojeci;
  return prisma.importBatch.create({ data: { businessId } });
}

export async function ucitajUvoz(businessId: string, importBatchId: string) {
  return prisma.importBatch.findFirst({ where: { id: importBatchId, businessId } });
}

// Za rezultat/page.tsx (NIKAD ne pravi nov uvoz, za razliku od ucitajIliZapocniUvoz) - taj ekran mora da
// vidi i "zavrsen" uvoz (upravo potvrđen), ne samo aktivan, inače bi ga ucitajIliZapocniUvoz (koji traži
// SAMO ne-"zavrsen" i pravi nov ako ne nađe) odmah posle potvrde poslao na prazan nov uvoz.
export async function ucitajPoslednjiUvoz(businessId: string) {
  return prisma.importBatch.findFirst({ where: { businessId }, orderBy: { createdAt: "desc" } });
}

export type UvozniFajlRed = {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: string;
  errorMessage: string | null;
};
export type DodajFajlRezultat = { ok: true; fajl: UvozniFajlRed } | { ok: false; razlog: string };

// Korak "ubacivanje" (zadatak tačka 1): validacija granica (veličina, broj fajlova) PRE čuvanja - isti
// princip kao TaxDocumentUpload (file-storage.ts čuva SAMO kad je fajl stvarno prihvaćen).
export async function dodajUvozniFajl(
  importBatchId: string,
  fileName: string,
  bajtovi: Buffer,
): Promise<DodajFajlRezultat> {
  const batch = await prisma.importBatch.findUnique({ where: { id: importBatchId }, include: { files: true } });
  if (!batch || batch.status === "zavrsen") return { ok: false, razlog: "Ovaj uvoz je već završen." };
  if (batch.files.length >= NAJVISE_FAJLOVA) {
    return { ok: false, razlog: `Najviše ${NAJVISE_FAJLOVA} fajlova odjednom.` };
  }
  if (bajtovi.length > NAJVECA_VELICINA_FAJLA) {
    return { ok: false, razlog: "Fajl je veći od 20 MB." };
  }

  const file = await prisma.importFile.create({
    data: { importBatchId, fileName, sizeBytes: bajtovi.length, status: "cita_se" },
  });

  await obradiUvozniFajl(file.id, importBatchId, bajtovi);
  const konacan = await prisma.importFile.findUniqueOrThrow({ where: { id: file.id } });
  return {
    ok: true,
    fajl: { id: konacan.id, fileName: konacan.fileName, sizeBytes: konacan.sizeBytes, status: konacan.status, errorMessage: konacan.errorMessage },
  };
}

// Čita sadržaj fajla (determinističko mapiranje prvo, AI tek kad to ne uspe ili je PDF, zadatak tačka 2)
// i upisuje kandidate. Greška čitanja NE prekida ceo uvoz - samo OVAJ fajl dobija status "greska" sa
// jasnom porukom (zadatak tačka 1: "status...sa jasnom porukom na srpskom"), ostali fajlovi su nezavisni.
async function obradiUvozniFajl(fileId: string, importBatchId: string, bajtovi: Buffer): Promise<void> {
  const prepoznat = prepoznajTipUvoznogFajla(bajtovi);
  if (!prepoznat.ok) {
    await prisma.importFile.update({ where: { id: fileId }, data: { status: "greska", errorMessage: prepoznat.razlog } });
    return;
  }

  let tabele: RezultatParsiranjaTabele;
  try {
    if (prepoznat.tip === "pdf") {
      const rez = await procitajPdfPomocuAi(bajtovi);
      if (!rez.ok) {
        await prisma.importFile.update({ where: { id: fileId }, data: { status: "greska", errorMessage: rez.razlog, detectedType: prepoznat.tip } });
        return;
      }
      tabele = rez.tabele;
    } else {
      const determinisanoRez = procitajExcelIliCsv(bajtovi, prepoznat.tip);
      if (!determinisanoRez.ok) {
        await prisma.importFile.update({ where: { id: fileId }, data: { status: "greska", errorMessage: determinisanoRez.razlog, detectedType: prepoznat.tip } });
        return;
      }
      const ukupnoRedova = determinisanoRez.tabele.fakture.length + determinisanoRez.tabele.uplate.length;
      if (ukupnoRedova > 0) {
        tabele = determinisanoRez.tabele;
      } else {
        // Determinističko mapiranje nije prepoznalo nijedan red - fallback na AI (zadatak: "gde ne uspe").
        const tekst = prepoznat.tip === "csv" ? bajtovi.toString("utf-8") : pretvoriXlsxUTekst(bajtovi);
        const aiRez = await procitajTekstPomocuAi(tekst);
        if (!aiRez.ok) {
          await prisma.importFile.update({ where: { id: fileId }, data: { status: "greska", errorMessage: aiRez.razlog, detectedType: prepoznat.tip } });
          return;
        }
        tabele = aiRez.tabele;
      }
    }
  } catch {
    await prisma.importFile.update({
      where: { id: fileId },
      data: { status: "greska", errorMessage: "Fajl nije mogao da se pročita.", detectedType: prepoznat.tip },
    });
    return;
  }

  await prisma.$transaction([
    prisma.importInvoiceRow.createMany({
      data: tabele.fakture.map((f, i) => ({ ...fakturaZaBazu(fileId, importBatchId, f), redosled: i })),
    }),
    prisma.importPaymentRow.createMany({
      data: tabele.uplate.map((u, i) => ({ ...uplataZaBazu(fileId, importBatchId, u), redosled: i })),
    }),
    prisma.importFile.update({ where: { id: fileId }, data: { status: "procitano", detectedType: prepoznat.tip } }),
  ]);
}

function fakturaZaBazu(fileId: string, importBatchId: string, f: RezultatParsiranjaTabele["fakture"][number]) {
  return {
    sourceFileId: fileId,
    importBatchId,
    invoiceNumber: f.invoiceNumber,
    clientName: f.clientName,
    issueDate: f.issueDate,
    amount: f.amount,
    currency: f.currency,
    parseError: f.parseError,
  };
}

function uplataZaBazu(fileId: string, importBatchId: string, u: RezultatParsiranjaTabele["uplate"][number]) {
  return {
    sourceFileId: fileId,
    importBatchId,
    invoiceNumber: u.invoiceNumber,
    clientName: u.clientName,
    paymentDate: u.paymentDate,
    amount: u.amount,
    currency: u.currency,
    parseError: u.parseError,
  };
}

// XLSX -> CSV tekst (za AI fallback kad determinističko mapiranje ne nađe upotrebljivo zaglavlje) - isti
// podaci, samo kao tekst koji AI blok prihvata (dokument/slika tip ne podržava sirov xlsx bez konverzije,
// videti izveštaj).
function pretvoriXlsxUTekst(bajtovi: Buffer): string {
  const knjiga = XLSX.read(bajtovi, { type: "buffer" });
  return knjiga.SheetNames.map((ime) => XLSX.utils.sheet_to_csv(knjiga.Sheets[ime])).join("\n");
}

// importBatchId mora da se poklopi sa fileId (zadatak, IDOR): pozivalac (actions.ts) je već proverio da
// importBatchId pripada TRENUTNOJ firmi, ali fileId stiže sa klijenta nezavisno - bez ove provere bi neko
// ko zna svoj VAŽEĆI batchId mogao da prosledi TUĐ fileId i obriše podatke iz tuđeg uvoza.
export async function ukloniUvozniFajl(importBatchId: string, fileId: string): Promise<void> {
  const file = await prisma.importFile.findFirst({ where: { id: fileId, importBatchId } });
  if (!file) throw new Error("Fajl ne pripada ovom uvozu.");
  await prisma.$transaction([
    prisma.importInvoiceRow.deleteMany({ where: { sourceFileId: fileId, importBatchId } }),
    prisma.importPaymentRow.deleteMany({ where: { sourceFileId: fileId, importBatchId } }),
    prisma.importFile.delete({ where: { id: fileId } }),
  ]);
  if (file.storageKey) await fileStorage.delete(file.storageKey).catch(() => {});
}

// Korak "ubacivanje" -> "pregled" (zadatak tačka 3): računa duplikate (prema bazi I prema ostatku istog
// uvoza) i ponavljanje TAČNO JEDNOM - idempotentno (ako je status već "spremno"/"zavrsen", ne radi ništa,
// korisnikovi ručni izbori checkbox-a se NE prepisuju pri povratku na ekran).
export async function finalizujUbacivanje(importBatchId: string): Promise<void> {
  const batch = await prisma.importBatch.findUnique({ where: { id: importBatchId } });
  if (!batch || batch.status !== "u_toku") return;

  const [fakture, uplate] = await Promise.all([
    prisma.importInvoiceRow.findMany({ where: { importBatchId }, orderBy: { redosled: "asc" } }),
    prisma.importPaymentRow.findMany({ where: { importBatchId }, orderBy: { redosled: "asc" } }),
  ]);

  const [postojeceFakture, postojeceUplate] = await Promise.all([
    ucitajPostojeceFakture(batch.businessId),
    ucitajPostojeceUplate(batch.businessId),
  ]);

  const faktureOznaceneDup = oznaciDuplikateFaktura(fakture, postojeceFakture);
  const faktureOznacene = oznaciPonavljajuceFakture(faktureOznaceneDup);
  const uplateOznacene = oznaciDuplikateUplata(uplate, postojeceUplate);

  // Red je "nov" (nikad ranije finalizovan) ako je napravljen POSLE poslednjeg finalizovanja - samo za
  // takve redove "included" dobija podrazumevanu vrednost od duplikata; za ostale (korisnik ih je već
  // video, možda ručno isključio preko "Nazad") se "included" NE dira (videti komentar u schema.prisma).
  const granica = batch.lastFinalizedAt;
  const jeNov = (createdAt: Date) => granica === null || createdAt > granica;

  await prisma.$transaction([
    ...faktureOznacene.map((f) =>
      prisma.importInvoiceRow.update({
        where: { id: f.id },
        data: {
          isDuplicate: f.isDuplicate,
          duplicateReason: f.duplicateReason,
          isRecurringCandidate: f.isRecurringCandidate,
          ...(jeNov(f.createdAt) ? { included: !f.isDuplicate } : {}),
        },
      }),
    ),
    ...uplateOznacene.map((u) =>
      prisma.importPaymentRow.update({
        where: { id: u.id },
        data: {
          isDuplicate: u.isDuplicate,
          duplicateReason: u.duplicateReason,
          ...(jeNov(u.createdAt) ? { included: !u.isDuplicate } : {}),
        },
      }),
    ),
    prisma.importBatch.update({ where: { id: importBatchId }, data: { status: "spremno", lastFinalizedAt: new Date() } }),
  ]);
}

async function ucitajPostojeceFakture(businessId: string): Promise<PostojecaFaktura[]> {
  const fakture = await prisma.invoice.findMany({
    where: { businessId },
    select: { number: true, currency: true, issueDate: true, client: { select: { name: true } }, items: { select: { qty: true, price: true } } },
  });
  return fakture.map((f) => ({
    number: f.number,
    clientName: f.client.name,
    issueDate: f.issueDate,
    amountIzvorno: f.items.reduce((z, st) => z + st.qty * st.price, 0),
    currency: f.currency,
  }));
}

async function ucitajPostojeceUplate(businessId: string): Promise<PostojecaUplata[]> {
  const uplate = await prisma.income.findMany({
    where: { businessId },
    select: { date: true, amount: true, currency: true, client: { select: { name: true } }, invoice: { select: { client: { select: { name: true } } } } },
  });
  return uplate.map((u) => ({
    clientName: u.client?.name ?? u.invoice?.client.name ?? null,
    date: u.date,
    amount: u.amount,
    currency: u.currency,
  }));
}

// "Nazad" sa pregleda (zadatak: "'Nazad' radi na svakom ekranu") - vraća batch na "u_toku" da
// /prvi-ulaz/uvoz (ubacivanje) ne odbaci korisnika NAZAD na pregled svojim sopstvenim redirectom
// (page.tsx: status "spremno" inače znači "uvoz je već spreman, idi na pregled" - bez ovoga bi korisnik
// kliknuo "Nazad" i odmah bio vraćen tamo odakle je došao). SAMO iz "spremno" (nikad iz "zavrsen" -
// potvrđen uvoz se ne vraća unazad, rezultat ekran nema "Nazad").
export async function vratiUvozNaUbacivanje(importBatchId: string): Promise<void> {
  await prisma.importBatch.updateMany({ where: { id: importBatchId, status: "spremno" }, data: { status: "u_toku" } });
}

export type RedPregleda<T> = T & { id: string; isDuplicate: boolean; duplicateReason: string | null; included: boolean; parseError: string | null };

export async function ucitajPregled(importBatchId: string) {
  const [fakture, uplate] = await Promise.all([
    prisma.importInvoiceRow.findMany({ where: { importBatchId }, orderBy: { redosled: "asc" } }),
    prisma.importPaymentRow.findMany({ where: { importBatchId }, orderBy: { redosled: "asc" } }),
  ]);
  return { fakture, uplate, ponavljaju: fakture.filter((f) => f.isRecurringCandidate) };
}

// importBatchId mora da se poklopi sa rowId (zadatak, IDOR) - isti razlog kao ukloniUvozniFajl iznad.
// updateMany (umesto update) - poklapanje se proverava u SAMOM upitu (where: id+importBatchId), ne u
// odvojenom koraku pre upisa.
export async function azurirajUkljucenostReda(
  importBatchId: string,
  tip: "faktura" | "uplata",
  rowId: string,
  included: boolean,
): Promise<void> {
  const { count } =
    tip === "faktura"
      ? await prisma.importInvoiceRow.updateMany({ where: { id: rowId, importBatchId }, data: { included } })
      : await prisma.importPaymentRow.updateMany({ where: { id: rowId, importBatchId }, data: { included } });
  if (count === 0) throw new Error("Red ne pripada ovom uvozu.");
}

type TxKlijent = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Klijent se traži po nazivu (bez obzira na velika/mala slova, razmaci na krajevima) PRE nego što se
// napravi nov - da dva reda istog klijenta u istom uvozu (ili klijent koji već postoji u bazi) ne naprave
// duplikat Client zapisa. address je prazan string (obavezno polje, zadatak nema adresu u izvoru - razumna
// pretpostavka, u izveštaju) - korisnik je kasnije popunjava u Klijentima ako želi.
async function pronadjiIliNapraviKlijenta(
  tx: TxKlijent,
  businessId: string,
  naziv: string,
  valuta: string,
  mapa: Map<string, string>,
): Promise<string> {
  const kljuc = naziv.trim().toLowerCase();
  const postojiUMapi = mapa.get(kljuc);
  if (postojiUMapi) return postojiUMapi;

  const postojeci = await tx.client.findFirst({ where: { businessId, name: { equals: naziv.trim(), mode: "insensitive" } } });
  if (postojeci) {
    mapa.set(kljuc, postojeci.id);
    return postojeci.id;
  }
  const novi = await tx.client.create({
    data: { businessId, name: naziv.trim(), address: "", defaultCurrency: valuta, defaultLang: "sr", defaultDueDays: 7 },
  });
  mapa.set(kljuc, novi.id);
  return novi.id;
}

export type PotvrdaUvozaRezultat = { ok: true; vecPotvrdjeno: boolean } | { ok: false; razlog: string };

// Potvrda/upis (zadatak tačka 4) - JEDNA transakcija za ceo uvoz. Idempotentno (zadatak: "dupli klik na
// dugme ne sme da napravi dupli uvoz") - status "zavrsen" se proverava PRE upisa; ako je uvoz već
// potvrđen, vraća se ok:true,vecPotvrdjeno:true BEZ ikakvog novog upisa (redirekcija na rezultat i dalje
// radi, samo se ne upisuje po drugi put).
export async function potvrdiUvoz(importBatchId: string): Promise<PotvrdaUvozaRezultat> {
  const batch = await prisma.importBatch.findUnique({ where: { id: importBatchId } });
  if (!batch) return { ok: false, razlog: "Uvoz ne postoji." };
  if (batch.status === "zavrsen") return { ok: true, vecPotvrdjeno: true };
  if (batch.status !== "spremno") return { ok: false, razlog: "Uvoz još nije spreman za potvrdu." };

  // Konkurentna potvrda (zadatak, dupli klik/dva paralelna zahteva): gornja provera status==="spremno"
  // NIJE dovoljna sama po sebi - dve istovremene pozive bi je OBE mogle da prođu pre nego što ijedna
  // upiše "zavrsen". Prava zaštita je OVAJ updateMany, PRVA stvar u transakciji: "spremno"->"zavrsen" je
  // atomsko u bazi (red-level lock), pa SAMO JEDNA konkurentna transakcija vidi count:1 i nastavlja na
  // upis; druga vidi count:0 (status je već promenjen) i prekida BEZ ikakvog upisa.
  let vecPotvrdjenoKonkurentno = false;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.importBatch.updateMany({
      where: { id: importBatchId, status: "spremno" },
      data: { status: "zavrsen", committedAt: new Date() },
    });
    if (count === 0) {
      vecPotvrdjenoKonkurentno = true;
      return;
    }

    const [faktureSve, uplateSve] = await Promise.all([
      tx.importInvoiceRow.findMany({ where: { importBatchId }, orderBy: { redosled: "asc" } }),
      tx.importPaymentRow.findMany({ where: { importBatchId }, orderBy: { redosled: "asc" } }),
    ]);
    // Bezbednosna mreža (ne samo UI checkbox) - red sa parseError se NIKAD ne upisuje, bez obzira na
    // "included" (zadatak: "ništa se ne upisuje pre potvrde" - ovo važi i ZA potvrdu, red bez validnih
    // polja nema šta da upiše).
    const fakture = faktureSve.filter((f) => f.included && !f.parseError);
    const uplate = uplateSve.filter((u) => u.included && !u.parseError);

    const mapaKlijenata = new Map<string, string>();
    const iskoriscenePlate = new Set<string>();

    for (const f of fakture) {
      const clientId = await pronadjiIliNapraviKlijenta(tx, batch.businessId, f.clientName!, f.currency!, mapaKlijenata);
      const uparenaUplata = f.invoiceNumber
        ? uplate.find((u) => !iskoriscenePlate.has(u.id) && u.invoiceNumber?.trim().toLowerCase() === f.invoiceNumber!.trim().toLowerCase())
        : undefined;
      if (uparenaUplata) iskoriscenePlate.add(uparenaUplata.id);

      const faktura = await createInvoiceWithHistory(
        batch.businessId,
        {
          clientId,
          currency: f.currency!,
          lang: "sr",
          issueDate: f.issueDate!,
          dueDays: 15,
          status: uparenaUplata ? "placena" : "poslata",
          sentAt: f.issueDate!,
          paidDate: uparenaUplata ? uparenaUplata.paymentDate! : undefined,
          items: [{ desc: "Uvezena faktura", qty: 1, price: f.amount! }],
          importBatchId,
        },
        tx,
      );

      if (f.isRecurringCandidate) {
        const nextDate = sledeciMesecSaDanom(f.issueDate!, f.issueDate!.getUTCDate());
        await tx.recurringInvoice.create({
          data: {
            businessId: batch.businessId,
            clientId,
            amount: f.amount,
            dayOfMonth: f.issueDate!.getUTCDate(),
            startDate: f.issueDate!,
            mode: "ask",
            status: "pauzirana",
            nextDate,
            importBatchId,
          },
        });
      }
      void faktura;
    }

    for (const u of uplate) {
      if (iskoriscenePlate.has(u.id)) continue; // već upisana KROZ fakturu iznad (status "placena").
      const clientId = u.clientName
        ? await pronadjiIliNapraviKlijenta(tx, batch.businessId, u.clientName, u.currency!, mapaKlijenata)
        : null;
      await tx.income.create({
        data: {
          businessId: batch.businessId,
          clientId,
          date: u.paymentDate!,
          currency: u.currency!,
          amount: u.amount!,
          rate: null,
          amountRsd: u.currency === "RSD" ? u.amount! : null,
          source: "rucno",
          kind: u.currency === "RSD" ? "dinarski" : "devizni",
          importBatchId,
        },
      });
    }
  });

  if (vecPotvrdjenoKonkurentno) return { ok: true, vecPotvrdjeno: true };

  // Kurs za devizne uplate (zadatak: "kurs za dan uplate povlači sama aplikacija, postojeći mehanizam") -
  // NIKAD unutar gornje transakcije (mrežni poziv - isti princip kao mejlovi-banke/kursevi-db.ts). Greška
  // ovde ne kvari uvoz - redovi ostaju "čeka kurs" (rate:null), postojeći mehanizam ih kasnije popuni.
  await popuniKurseveKojiNedostaju(batch.businessId).catch(() => {});

  return { ok: true, vecPotvrdjeno: false };
}

export type RezultatUvoza = {
  brojUvezenihFaktura: number;
  brojUvezenihUplata: number;
  brojCekaKurs: number;
  brojPredlogaPonavljanja: number;
  prihod12Meseci: number;
  limitProcenat: number;
  limitPreostalo: number;
  limit: number;
};

// Rezultat (zadatak tačka 6) - STVARNI brojevi iz baze, prihod/limit računat PREKO POSTOJEĆE funkcije
// (izracunajPausalniLimit, isti klizni prozor od 365 dana kao Početna/Knjiga prihoda) nad SVIM uplatama
// firme (ne samo ovog uvoza - limit je uvek za celu firmu).
export async function ucitajRezultat(userId: string, importBatchId: string, danas: Date): Promise<RezultatUvoza> {
  const [brojUvezenihFaktura, brojUvezenihUplata, brojCekaKurs, brojPredlogaPonavljanja, sveUplate] = await Promise.all([
    prisma.invoice.count({ where: { importBatchId } }),
    prisma.income.count({ where: { importBatchId } }),
    prisma.income.count({ where: { importBatchId, kind: "devizni", rate: null } }),
    prisma.recurringInvoice.count({ where: { importBatchId } }),
    getPrihodiZaKorisnika(userId, danas),
  ]);

  const { ukupno, procenat, preostalo, limit } = izracunajPausalniLimit(
    sveUplate.map((u) => ({ datum: new Date(u.datumIso), iznosRsd: u.iznosRsd })),
    danas,
  );

  return {
    brojUvezenihFaktura,
    brojUvezenihUplata,
    brojCekaKurs,
    brojPredlogaPonavljanja,
    prihod12Meseci: ukupno,
    limitProcenat: procenat,
    limitPreostalo: preostalo,
    limit,
  };
}
