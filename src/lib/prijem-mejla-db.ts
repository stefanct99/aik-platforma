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
import { jeGmailProsledjivanjeMejl, izvuciGmailPotvrdniKod } from "./gmail-prosledjivanje";
import { upisiGmailPotvrdniKodAkoJeste } from "./gmail-prosledjivanje-db";
import { izvuciMejlAdresu, rasclaniInboundAdresu } from "./inbound-mail";
import { obradiMejlBanke, type IshodMejlaBanke } from "./mejl-banke-obrada-db";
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
// Korak "Mejlovi banke 2": "text" (telo mejla) i "messageId" su DODATI, OBA OPCIONA - telo zahteva do
// sada (Korak 10e-9) nije nosilo ni jedno ni drugo (nije postojao stvaran provajder/ugovor za njih), a
// novom toku (mejl-banke-obrada-db.ts) treba tekst mejla za AI čitanje i Message-ID za sprečavanje
// dupliranja. Oba opciona i NE DODAJU se u required polja ispod (raspakujTeloPrijemaMejla) - stari oblik
// tela (bez ta dva polja) ostaje potpuno važeći, isto kao i do sada (vidi izveštaj: tačna izmena ugovora).
// Korak 9i-1: "replyTo" (Reply-To SMTP zaglavlje) je DODAT, OPCIONO - isti princip kao text/messageId
// iznad (servis koji stvarno prima mejlove još ne postoji, ovo je polje na koje će se on povezati).
// Koristi se u novom toku (mejl-banke-obrada-db.ts, izaberiAdresuZaSlanje) kao DRUGI izvor adrese za
// slanje obrasca banke, posle role-specifične adrese pročitane iz tela/PDF-a.
export type TeloPrijemaMejla = {
  to: string;
  from: string;
  subject: string;
  attachments: PrilogMejla[];
  text?: string;
  messageId?: string;
  replyTo?: string;
};

// Zadatak tačka 4: ishod po prilogu - NIKAD pročitani iznosi/PIB (samo ime fajla i ishod, zadatak tačka
// 4/5 - odgovor rute ne sme da ih sadrži).
export type IshodPriloga =
  | { ishod: "procitano"; fileName: string }
  | { ishod: "pogresna_firma"; fileName: string }
  | { ishod: "greska"; fileName: string; razlog: string }
  | { ishod: "preskoceno"; fileName: string };

// Korak "Mejlovi banke 2": DVA MOGUĆA ok:true oblika, razlikovana PRISUSTVOM polja ("rezultati" protiv
// "mejlBanke") - stari oblik { ok:true, rezultati } je NEPROMENJEN (ni jedno polje dodato/oduzeto), nema
// više "nepoznat_posiljalac" (vidi obradiPrijemMejla ispod - svaki pošiljalac koji NIJE vlasnik+PDF sada
// ide u novi tok umesto da se odbije; videti izveštaj za posledicu na postojeći test istog imena).
// Ispravka (korisnikov zahtev): ishod "previse_mejlova" iz obradiMejlBanke (limit NAJVISE_MEJLOVA_BANKE_NA_SAT
// na sat) NIKAD ne stiže kao "mejlBanke" (ne bi imao smisla - mejl nije ni sačuvan) - obradiPrijemMejla ga
// prevodi u TOP-LEVEL neuspeh, isti oblik kao "nepoznata_adresa".
// Korak 9j: TREĆI ok:true oblik, razlikovan prisustvom polja "gmailPotvrda" - Gmail-ov potvrdni mejl za
// prosleđivanje (prepoznat OBIČNIM pravilima, gmail-prosledjivanje.ts) NIKAD ne postaje "mejlBanke" (ne
// ide u listu mejlova banke ni u "Treba pomoć", zadatak tačka 3) - ni "previse_mejlova" limit ga se ne
// tiče (nije mejl banke). Telo odgovora nikad ne sadrži sam kod (zadatak: ne ispisuj lične/osetljive
// podatke u odgovoru/logu - isti princip kao IshodPriloga iznad).
export type RezultatPrijemaMejla =
  | { ok: true; rezultati: IshodPriloga[] }
  | { ok: true; mejlBanke: IshodMejlaBanke }
  | { ok: true; gmailPotvrda: true }
  | { ok: false; razlog: "nepoznata_adresa" | "previse_mejlova" };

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
  const { to, from, subject, attachments, text, messageId, replyTo } = sirovo as Record<string, unknown>;
  if (typeof to !== "string" || typeof from !== "string" || typeof subject !== "string") return null;
  if (!Array.isArray(attachments)) return null;
  // "text"/"messageId"/"replyTo" su OPCIONI (vidi TeloPrijemaMejla) - kad POLJE POSTOJI, mora biti string
  // (isto strogo pravilo kao ostala polja), ali NEDOSTAJANJE polja (undefined) je ispravno, za razliku od
  // to/from/subject koji su obavezni.
  if (text !== undefined && typeof text !== "string") return null;
  if (messageId !== undefined && typeof messageId !== "string") return null;
  if (replyTo !== undefined && typeof replyTo !== "string") return null;

  const prilozi: PrilogMejla[] = [];
  for (const stavka of attachments) {
    if (typeof stavka !== "object" || stavka === null) return null;
    const { fileName, mimeType, contentBase64 } = stavka as Record<string, unknown>;
    if (typeof fileName !== "string" || typeof mimeType !== "string" || typeof contentBase64 !== "string") {
      return null;
    }
    prilozi.push({ fileName, mimeType, contentBase64 });
  }
  return {
    to,
    from,
    subject,
    attachments: prilozi,
    ...(text !== undefined ? { text } : {}),
    ...(messageId !== undefined ? { messageId } : {}),
    ...(replyTo !== undefined ? { replyTo } : {}),
  };
}

// Zadatak tačka 5: u logovima SAMO id firme, ime fajla i ishod - NIKAD sadržaj priloga, pročitani iznos,
// PIB ni JMBG.
function zabeleziIshod(businessId: string, fileName: string, ishod: string): void {
  console.log(`Prijem mejla: firma ${businessId}, fajl "${fileName}" -> ${ishod}.`);
}

// Zadatak tačka 1 (Korak "Mejlovi banke 2"): grananje - vlasnik firme KOJI šalje BAR JEDAN prilog čiji
// je STVARAN sadržaj PDF (isto prepoznavanje kao oznaciPrilogeZaObradu, samo PRE sečenja na
// NAJVISE_PRILOGA_PO_MEJLU - prilog van tog limita se ni u starom toku ne bi obradio, zato se ni ovde ne
// računa) ide starim tokom (rešenje Poreske uprave), NEPROMENJENO. Svaki drugi slučaj (bilo ko drugi, ili
// i sâm vlasnik ali BEZ PDF priloga) ide novim tokom (mejl-banke-obrada-db.ts).
function imaPdfPrilog(attachments: PrilogMejla[]): boolean {
  return attachments.slice(0, NAJVISE_PRILOGA_PO_MEJLU).some((prilog) => {
    const bajtovi = Buffer.from(prilog.contentBase64, "base64");
    const prepoznat = prepoznajTipFajla(bajtovi);
    return prepoznat.ok && prepoznat.tip === "pdf";
  });
}

export async function obradiPrijemMejla(telo: TeloPrijemaMejla): Promise<RezultatPrijemaMejla> {
  const adresa = rasclaniInboundAdresu(telo.to);
  if (!adresa) return { ok: false, razlog: "nepoznata_adresa" };

  const biznis = await getBusinessByInboundAddress(adresa.slug, adresa.code);
  if (!biznis) return { ok: false, razlog: "nepoznata_adresa" };

  // Korak 9j (zadatak tačka 3) - PRE svega ostalog (pošiljalac/PDF/mejl banke): Gmail-ov potvrdni mejl za
  // prosleđivanje se prepoznaje OBIČNIM pravilima (ne AI), nikad ne stiže do obradiMejlBanke ispod - ni
  // kad kod nije pronađen u telu (tad se samo tiho odbacuje, ništa se ne upisuje).
  if (jeGmailProsledjivanjeMejl(telo)) {
    const kod = izvuciGmailPotvrdniKod(telo.text);
    await upisiGmailPotvrdniKodAkoJeste(biznis.id, kod, new Date());
    zabeleziIshod(biznis.id, "(gmail prosleđivanje)", kod ? "kod upisan" : "bez koda, odbačeno");
    return { ok: true, gmailPotvrda: true };
  }

  const posiljalac = normalizujMejl(izvuciMejlAdresu(telo.from));
  const vlasnik = normalizujMejl(biznis.owner.email);

  if (posiljalac !== vlasnik || !imaPdfPrilog(telo.attachments)) {
    const ishod = await obradiMejlBanke(biznis, {
      from: telo.from,
      subject: telo.subject,
      text: telo.text,
      messageId: telo.messageId,
      replyToZaglavlje: telo.replyTo,
      attachments: telo.attachments.slice(0, NAJVISE_PRILOGA_PO_MEJLU),
    });
    zabeleziIshod(biznis.id, "(mejl banke)", ishod.ishod);
    if (ishod.ishod === "previse_mejlova") {
      return { ok: false, razlog: "previse_mejlova" };
    }
    return { ok: true, mejlBanke: ishod };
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
