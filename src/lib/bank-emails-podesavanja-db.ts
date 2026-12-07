// Mejlovi banke, Korak 6a ("Podešavanja slanja") - DB sloj za ekran Mb8, odvojen od ostalih mejlovi-banke
// DB fajlova (isti princip izolacije kao bank-emails-odobri-db.ts/bank-emails-pomoc-db.ts). Čuva SAMO -
// ovaj ekran nema nikakav efekat na obradu mejlova (zadatak tačka 4), to dolazi u Koraku 6b.
import { getBusinessForUser } from "./business";
import { composeInboundAddress } from "./inbound-mail";
import { prisma } from "./prisma";
import {
  efektivnoAutoSendKlijenta,
  ocisciFxSellPercent,
  validirajPodesavanjaSlanja,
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
  klijenti: KlijentIzuzetak[];
};

export async function ucitajPodesavanjaSlanja(userId: string): Promise<PodesavanjaSlanjaPodaci | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const klijenti = await prisma.client.findMany({
    where: { businessId: biznis.id, archived: false },
    select: { id: true, name: true, autoSendMode: true },
    orderBy: { name: "asc" },
  });

  const autoSendMode = (biznis.autoSendMode === "auto" ? "auto" : "ask") as AutoSendMode;

  return {
    adresa: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
    autoSendMode,
    fxMode: (["proknjizi", "prodaj_deo", "prodaj_sve"].includes(biznis.fxMode) ? biznis.fxMode : "proknjizi") as FxMode,
    fxSellPercent: biznis.fxSellPercent,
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
  if (Object.keys(greske).length > 0) return { ok: false, greske };

  const fxMode = ulaz.fxMode as FxMode;
  const fxSellPercent = ocisciFxSellPercent(fxMode, ulaz.fxSellPercent);

  await prisma.$transaction([
    prisma.business.update({
      where: { id: biznis.id },
      data: { autoSendMode: ulaz.autoSendMode, fxMode, fxSellPercent },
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
