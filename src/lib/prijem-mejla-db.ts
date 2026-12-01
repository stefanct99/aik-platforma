// Prijemna tačka za mejl sa rešenjem Poreske uprave (Korak 10e-9) - SAMO pozadina, bez izmene izgleda.
// Servis koji stvarno prima mejlove (npr. preko webhook-a nekog provajdera) još ne postoji - ova funkcija
// je ono na šta će se taj servis kasnije POVEZATI (isti ulaz kao HTTP ruta, src/app/api/prijem-mejla/
// route.ts, koja je ostala tanka: proverava tajnu/veličinu tela i poziva OVO).
//
// Prilozi se obrađuju ISTIM putem kao ručno otpremanje (otpremiIProcitajResenjeZaFirmu,
// resenje-citanje-db.ts) - ista provera veličine/tipa fajla, isti dnevni limit, isto čišćenje napuštenih
// otpremanja, isto AI čitanje, ista provera PIB-a. Logika nije duplirana - izdvojeno je zajedničko jezgro
// PO FIRMI (businessId) u tax-document-upload-db.ts/resenje-potvrda-db.ts/resenje-citanje-db.ts, koje
// postojeća (korisnička) funkcija sad samo poziva, nepromenjena za postojeće pozivaoce/testove.
import { createHash, timingSafeEqual } from "node:crypto";
import { getBusinessByInboundAddress } from "./business";
import { prepoznajTipFajla } from "./file-type";
import { izvuciMejlAdresu, rasclaniInboundAdresu } from "./inbound-mail";
import { otpremiIProcitajResenjeZaFirmu } from "./resenje-citanje-db";

export const NAJVECA_VELICINA_TELA_BAJTOVA = 30 * 1024 * 1024; // 30 MB (zadatak tačka 1)

// Zadatak tačka 1: poređenje tajne BEZ grananja po dužini stringova (hash oba na fiksnu dužinu PRE
// timingSafeEqual - samo poređenje dva string-a različite dužine bi baca grešku, a poređenje dužina prvo
// bi curilo dužinu tajne kroz vreme izvršavanja).
export function proveriInboundSecret(dati: string | null, ocekivani: string): boolean {
  if (!dati) return false;
  const a = createHash("sha256").update(dati).digest();
  const b = createHash("sha256").update(ocekivani).digest();
  return timingSafeEqual(a, b);
}

// Zadatak tačka 4: "Najviše 4 priloga po mejlu" - dodatni prilozi se NE obrađuju (ni ne prijavljuju u
// rezultatima), samo prvih NAJVISE_PRILOGA_PO_MEJLU (po redosledu u telu zahteva).
export const NAJVISE_PRILOGA_PO_MEJLU = 4;

export type PrilogMejla = { fileName: string; mimeType: string; contentBase64: string };
export type TeloPrijemaMejla = { to: string; from: string; subject: string; attachments: PrilogMejla[] };

// Zadatak tačka 4: ishod po prilogu - NIKAD pročitani iznosi/PIB (samo ime fajla i ishod, zadatak tačka
// 4/5 - odgovor rute ne sme da ih sadrži).
export type IshodPriloga =
  | { ishod: "procitano"; fileName: string }
  | { ishod: "pogresna_firma"; fileName: string }
  | { ishod: "greska"; fileName: string; razlog: string }
  | { ishod: "preskoceno"; fileName: string };

export type RezultatPrijemaMejla =
  | { ok: true; rezultati: IshodPriloga[] }
  | { ok: false; razlog: "nepoznata_adresa" | "nepoznat_posiljalac" };

function normalizujMejl(adresa: string): string {
  return adresa.trim().toLowerCase();
}

// Čista funkcija (bez baze/AI poziva) - zadatak tačka 8 (jedinični test): "najviše 4 priloga" (dodatni se
// NI NE DEKODIRAJU) i "preskakanje priloga" (sadržaj nije PDF/JPG/PNG - isti modul kao ručno otpremanje,
// file-type.ts, NE deklarisani mimeType) su lako testirani odvojeno od obradiPrijemMejla ispod.
export type OznacenPrilog =
  | { prilog: PrilogMejla; stanje: "zaObradu"; bajtovi: Buffer }
  | { prilog: PrilogMejla; stanje: "preskoceno" };

export function oznaciPrilogeZaObradu(attachments: PrilogMejla[]): OznacenPrilog[] {
  return attachments.slice(0, NAJVISE_PRILOGA_PO_MEJLU).map((prilog) => {
    const bajtovi = Buffer.from(prilog.contentBase64, "base64");
    const prepoznat = prepoznajTipFajla(bajtovi);
    return prepoznat.ok ? { prilog, stanje: "zaObradu", bajtovi } : { prilog, stanje: "preskoceno" };
  });
}

// Zadatak tačka 8 (jedinični test): proverava OBLIK tela zahteva pre nego što bilo šta dotakne bazu -
// JSON.parse sam po sebi ne garantuje da polja postoje i da su pravog tipa.
export function raspakujTeloPrijemaMejla(sirovo: unknown): TeloPrijemaMejla | null {
  if (typeof sirovo !== "object" || sirovo === null) return null;
  const { to, from, subject, attachments } = sirovo as Record<string, unknown>;
  if (typeof to !== "string" || typeof from !== "string" || typeof subject !== "string") return null;
  if (!Array.isArray(attachments)) return null;

  const prilozi: PrilogMejla[] = [];
  for (const stavka of attachments) {
    if (typeof stavka !== "object" || stavka === null) return null;
    const { fileName, mimeType, contentBase64 } = stavka as Record<string, unknown>;
    if (typeof fileName !== "string" || typeof mimeType !== "string" || typeof contentBase64 !== "string") {
      return null;
    }
    prilozi.push({ fileName, mimeType, contentBase64 });
  }
  return { to, from, subject, attachments: prilozi };
}

// Zadatak tačka 5: u logovima SAMO id firme, ime fajla i ishod - NIKAD sadržaj priloga, pročitani iznos,
// PIB ni JMBG.
function zabeleziIshod(businessId: string, fileName: string, ishod: string): void {
  console.log(`Prijem mejla: firma ${businessId}, fajl "${fileName}" -> ${ishod}.`);
}

export async function obradiPrijemMejla(telo: TeloPrijemaMejla): Promise<RezultatPrijemaMejla> {
  const adresa = rasclaniInboundAdresu(telo.to);
  if (!adresa) return { ok: false, razlog: "nepoznata_adresa" };

  const biznis = await getBusinessByInboundAddress(adresa.slug, adresa.code);
  if (!biznis) return { ok: false, razlog: "nepoznata_adresa" };

  const posiljalac = normalizujMejl(izvuciMejlAdresu(telo.from));
  const vlasnik = normalizujMejl(biznis.owner.email);
  if (posiljalac !== vlasnik) {
    zabeleziIshod(biznis.id, "(mejl odbijen pre priloga)", "nepoznat_posiljalac");
    return { ok: false, razlog: "nepoznat_posiljalac" };
  }

  const oznaceni = oznaciPrilogeZaObradu(telo.attachments);
  const rezultati: IshodPriloga[] = [];
  // Jedan po jedan (NE Promise.all) - zadatak tačka 4: dnevni limit čitanja mora ostati tačan, svaki
  // naredni prilog mora da vidi upise prethodnog.
  for (const stavka of oznaceni) {
    if (stavka.stanje === "preskoceno") {
      rezultati.push({ ishod: "preskoceno", fileName: stavka.prilog.fileName });
      zabeleziIshod(biznis.id, stavka.prilog.fileName, "preskoceno");
      continue;
    }

    const rezultat = await otpremiIProcitajResenjeZaFirmu(
      { id: biznis.id, pib: biznis.pib },
      { ime: stavka.prilog.fileName, velicina: stavka.bajtovi.length, bajtovi: stavka.bajtovi },
      "mejl", // Korak 10e-10: obaveštenje "Rešenje je stiglo mejlom" prepoznaje SAMO ovaj izvor.
    );
    if (rezultat.tip === "procitano") {
      rezultati.push({ ishod: "procitano", fileName: stavka.prilog.fileName });
    } else if (rezultat.tip === "pogresna_firma") {
      rezultati.push({ ishod: "pogresna_firma", fileName: stavka.prilog.fileName });
    } else {
      rezultati.push({ ishod: "greska", fileName: stavka.prilog.fileName, razlog: rezultat.razlog });
    }
    zabeleziIshod(biznis.id, stavka.prilog.fileName, rezultati[rezultati.length - 1].ishod);
  }

  return { ok: true, rezultati };
}
