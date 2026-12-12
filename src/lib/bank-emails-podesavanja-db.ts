// Mejlovi banke, Korak 6a ("Podešavanja slanja") - DB sloj za ekran Mb8, odvojen od ostalih mejlovi-banke
// DB fajlova (isti princip izolacije kao bank-emails-odobri-db.ts/bank-emails-pomoc-db.ts). Čuva SAMO -
// ovaj ekran nema nikakav efekat na obradu mejlova (zadatak tačka 4). Korak 6b (prozor "Kako da
// obrađujem mejlove banke?", Mb9/PhMb9) je ispod, u istom fajlu - ista "podešavanja slanja" oblast,
// isti biznis, ponovo koristi istu validaciju.
import { getBusinessForUser } from "./business";
import { composeInboundAddress } from "./inbound-mail";
import { prisma } from "./prisma";
import {
  efektivnoAutoSendKlijenta,
  ocisciFxSellPercent,
  validirajPodesavanjaSlanja,
  validirajSifruOsnova,
  type AutoSendMode,
  type FxMode,
  type KlijentAutoSendMode,
} from "./mejl-banke-podesavanja";

export type KlijentIzuzetak = {
  id: string;
  name: string;
  autoSendMode: KlijentAutoSendMode;
  efektivnoUkljuceno: boolean;
};

export type PodesavanjaSlanjaPodaci = {
  adresa: string;
  autoSendMode: AutoSendMode;
  fxMode: FxMode;
  fxSellPercent: number | null;
  sifraOsnova: string;
  // Korak 8d - SAMO da li potpis postoji (Mb16 "Još nije dodat" vs Mb19 pregled). Stvarni PNG bajtovi se
  // NIKAD ne šalju kroz ovaj ekran - kartica ih čita preko autentifikovane rute (vidi potpis-db.ts).
  potpisDodat: boolean;
  // Korak 8d (Mb17 "Ime i prezime") - unapred popunjeno imenom vlasnika firme, zadatak tačka 2a.
  ownerName: string;
  klijenti: KlijentIzuzetak[];
};

export async function ucitajPodesavanjaSlanja(userId: string): Promise<PodesavanjaSlanjaPodaci | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const [klijenti, potpis] = await Promise.all([
    prisma.client.findMany({
      where: { businessId: biznis.id, archived: false },
      select: { id: true, name: true, autoSendMode: true },
      orderBy: { name: "asc" },
    }),
    prisma.businessSignature.findUnique({ where: { businessId: biznis.id }, select: { id: true } }),
  ]);

  const autoSendMode = (biznis.autoSendMode === "auto" ? "auto" : "ask") as AutoSendMode;

  return {
    adresa: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
    autoSendMode,
    fxMode: (["proknjizi", "prodaj_deo", "prodaj_sve"].includes(biznis.fxMode) ? biznis.fxMode : "proknjizi") as FxMode,
    fxSellPercent: biznis.fxSellPercent,
    sifraOsnova: biznis.sifraOsnova,
    potpisDodat: potpis !== null,
    ownerName: biznis.ownerName,
    klijenti: klijenti.map((k) => {
      const kMode = (["nasledi", "ask", "auto"].includes(k.autoSendMode) ? k.autoSendMode : "nasledi") as KlijentAutoSendMode;
      return {
        id: k.id,
        name: k.name,
        autoSendMode: kMode,
        efektivnoUkljuceno: efektivnoAutoSendKlijenta(autoSendMode, kMode),
      };
    }),
  };
}

export type UlazCuvanja = {
  autoSendMode: string;
  fxMode: string;
  fxSellPercent: number | null;
  sifraOsnova: string;
  // Prekidač uključen upisuje "auto", isključen upisuje "ask" (zadatak - odluka vlasnika) - NIKAD
  // "nasledi" posle čuvanja sa ovog ekrana, čak ni za klijenta koji nije fizički dirnut (prekidač uvek
  // prikazuje i šalje EFEKTIVNO, ne sirovo stanje, videti izveštaj).
  izuzeci: { clientId: string; auto: boolean }[];
};

export type RezultatCuvanja =
  | { ok: true }
  | { ok: false; greske: ReturnType<typeof validirajPodesavanjaSlanja> };

export async function sacuvajPodesavanjaSlanja(userId: string, ulaz: UlazCuvanja): Promise<RezultatCuvanja> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, greske: { autoSendMode: "Firma ne postoji." } };

  const greske = validirajPodesavanjaSlanja({
    autoSendMode: ulaz.autoSendMode,
    fxMode: ulaz.fxMode,
    fxSellPercent: ulaz.fxSellPercent,
  });
  const greskaSifraOsnova = validirajSifruOsnova(ulaz.sifraOsnova);
  if (greskaSifraOsnova) greske.sifraOsnova = greskaSifraOsnova;
  if (Object.keys(greske).length > 0) return { ok: false, greske };

  const fxMode = ulaz.fxMode as FxMode;
  const fxSellPercent = ocisciFxSellPercent(fxMode, ulaz.fxSellPercent);

  await prisma.$transaction([
    prisma.business.update({
      where: { id: biznis.id },
      data: { autoSendMode: ulaz.autoSendMode, fxMode, fxSellPercent, sifraOsnova: ulaz.sifraOsnova },
    }),
    // Tenant-safe preko businessId u WHERE (ne samo id) - klijent koji ne pripada ovoj firmi (izmenjen
    // formData) jednostavno ne pogađa nijedan red, bez greške (isti princip kao poveziSaPostojecomFakturom).
    ...ulaz.izuzeci.map((i) =>
      prisma.client.updateMany({
        where: { id: i.clientId, businessId: biznis.id },
        data: { autoSendMode: i.auto ? "auto" : "ask" },
      }),
    ),
  ]);

  return { ok: true };
}

// Korak 6b (Mb9/PhMb9, prozor "Kako da obrađujem mejlove banke?") - da li ga treba prikazati pri ulasku u
// /mejlovi-banke. Samo prikazuje, NE menja ništa (zato poseban poziv od ucitajPodesavanjaSlanja - lista
// mejlova ne učitava klijente/izuzetke koji su ovoj proveri nepotrebni).
export async function ucitajOdlukuAutoSend(userId: string): Promise<{ prikaziProzor: boolean } | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return { prikaziProzor: biznis.autoSendOdlukaDonetaAt === null };
}

export type UlazOdluke =
  | { akcija: "ostavi" }
  | { akcija: "ukljuci"; autoSendMode: string; fxMode: string };

export type RezultatOdluke =
  | { ok: true }
  | { ok: false; greske: ReturnType<typeof validirajPodesavanjaSlanja> };

// "Uključi automatsku obradu" upisuje TAČNO ono što je izabrano u prozoru (zadatak), "Ostavi odobravanje"
// ne dira autoSendMode/fxMode - u oba slučaja autoSendOdlukaDonetaAt ide na sada. updateMany sa uslovom
// autoSendOdlukaDonetaAt:null (ne prisma.business.update po id) čini ovo atomski i idempotentno: dupli
// klik ili drugi tab jednostavno pogodi 0 redova drugi put (odluka je VEĆ doneta), ne greška - vraća se
// { ok: true } jer je željeno krajnje stanje (odluka postoji) već tačno.
export async function resiOdlukuAutoSend(userId: string, ulaz: UlazOdluke): Promise<RezultatOdluke> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, greske: { autoSendMode: "Firma ne postoji." } };

  if (ulaz.akcija === "ostavi") {
    await prisma.business.updateMany({
      where: { id: biznis.id, autoSendOdlukaDonetaAt: null },
      data: { autoSendOdlukaDonetaAt: new Date() },
    });
    return { ok: true };
  }

  const greske = validirajPodesavanjaSlanja({
    autoSendMode: ulaz.autoSendMode,
    fxMode: ulaz.fxMode,
    fxSellPercent: null,
  });
  if (Object.keys(greske).length > 0) return { ok: false, greske };

  await prisma.business.updateMany({
    where: { id: biznis.id, autoSendOdlukaDonetaAt: null },
    data: {
      autoSendMode: ulaz.autoSendMode,
      fxMode: ulaz.fxMode,
      fxSellPercent: null,
      autoSendOdlukaDonetaAt: new Date(),
    },
  });
  return { ok: true };
}
