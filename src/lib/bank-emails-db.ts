// Mejlovi banke (Korak "Mejlovi banke 1") - DB sloj: SAMO čitanje (prikaz), bez pisanja. Firma se, kao
// svuda u projektu, uzima ISKLJUČIVO preko getBusinessForUser(userId) (vidi clients.ts/invoices.ts).
// Prijem mejlova (api/prijem-mejla) i obrada ostaju nedirnuti - ovaj sloj čita isključivo BankEmail/
// BankEmailAttachment, koje ovaj korak ne puni van scripts/e2e-db.ts (aik_test).
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { composeInboundAddress } from "./inbound-mail";
import type { BankEmailKind, BankEmailStatus } from "./bank-emails";
import type { KlijentAutoSendMode } from "./mejl-banke-podesavanja";
import type { IstorijaStavka } from "./mejl-banke-odobri";

export type MejlRed = {
  id: string;
  senderName: string;
  subject: string;
  kind: BankEmailKind;
  amount: number | null;
  currency: string | null;
  clientNaziv: string | null;
  posiljaocNaziv: string | null;
  replyTo: string;
  status: BankEmailStatus;
  receivedAt: Date;
};

export type ListaMejlova = {
  adresa: string;
  mejlovi: MejlRed[];
};

// "Tvoja adresa za prijem" (Mb1/PhMb1/Mb2/PhMb2): isti sastav kao api/prijem-mejla, SAMO čitanje -
// composeInboundAddress se koristi i ovde bez izmena (ne dirati taj fajl, zadatak tačka 1).
export async function ucitajAdresuZaPrijem(userId: string): Promise<string | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return composeInboundAddress(biznis.inboundSlug, biznis.inboundCode);
}

export async function ucitajListuMejlova(userId: string): Promise<ListaMejlova | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const mejlovi = await prisma.bankEmail.findMany({
    where: { businessId: biznis.id },
    orderBy: { receivedAt: "desc" },
    select: {
      id: true,
      senderName: true,
      subject: true,
      kind: true,
      amount: true,
      currency: true,
      posiljaocNaziv: true,
      replyTo: true,
      status: true,
      receivedAt: true,
      client: { select: { name: true } },
    },
  });

  return {
    adresa: composeInboundAddress(biznis.inboundSlug, biznis.inboundCode),
    mejlovi: mejlovi.map((m) => ({
      id: m.id,
      senderName: m.senderName,
      subject: m.subject,
      kind: m.kind as BankEmailKind,
      amount: m.amount,
      currency: m.currency,
      clientNaziv: m.client?.name ?? null,
      posiljaocNaziv: m.posiljaocNaziv,
      replyTo: m.replyTo,
      status: m.status as BankEmailStatus,
      receivedAt: m.receivedAt,
    })),
  };
}

// Mejl koji je najnovije STIGAO (ne poslat) - za "Tvoja adresa za prijem" status red ("Povezano,
// poslednji mejl pre X") na Mb1/PhMb1. Null kad ni jedan mejl još nije stigao (prazno stanje, Mb2 - ta
// kartica se tad i ne prikazuje, videti MejloviBankeDesktop/Telefon).
export async function ucitajVremePoslednjegMejla(userId: string): Promise<Date | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const najnoviji = await prisma.bankEmail.findFirst({
    where: { businessId: biznis.id },
    orderBy: { receivedAt: "desc" },
    select: { receivedAt: true },
  });
  return najnoviji?.receivedAt ?? null;
}

// Broj mejlova koji čekaju odobrenje - značka u meniju (Sidebar/BottomNav), SAMO za stavku "Mejlovi
// banke" (zadatak tačka 4 - ne dodaje se nijednoj drugoj stavci, ni "Porez i rokovi").
export async function ucitajBrojCekaOdobrenje(userId: string): Promise<number> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return 0;
  return prisma.bankEmail.count({ where: { businessId: biznis.id, status: "ceka_odobrenje" } });
}

// Korak 6d - ISTI tip kao mejl-banke-odobri.ts (koji ga ispisuje pri slanju), ponovo izvezen ovde (ne
// duplirano) da postojeći uvoznici ("@/lib/bank-emails-db") ostanu nepromenjeni.
export type { IstorijaStavka } from "./mejl-banke-odobri";

export type DetaljMejla = {
  id: string;
  senderName: string;
  senderEmail: string;
  posiljaocNaziv: string | null;
  subject: string;
  body: string;
  receivedAt: Date;
  kind: BankEmailKind;
  amount: number | null;
  currency: string | null;
  status: BankEmailStatus;
  replyTo: string;
  sentAt: Date | null;
  staSamUradio: string[];
  istorija: IstorijaStavka[] | null;
  fxProdatoAmount: number | null;
  fxKurs: number | null;
  fxDobijenoRsd: number | null;
  // Korak 6d - kad je kurs naknadno upisan (fxKurs/fxDobijenoRsd), do Koraka 7c nije postojala posebna
  // kolona za TAJ trenutak - updatedAt je bio najbliža stvarna oznaka vremena. Korak 7c dodaje
  // fxKursZabelezenAt (ispod) - za STARIJE redove (upisane pre te kolone) ostaje null, pozivalac
  // (DetaljMejlaDesktop/Telefon.tsx) tad pada na updatedAt - navedeno u izveštaju.
  updatedAt: Date;
  fxKursZabelezenAt: Date | null;
  attachments: { id: string; naziv: string; velicina: number | null }[];
  client: { id: string; name: string; autoSendMode: KlijentAutoSendMode } | null;
  invoice: { id: string; number: string } | null;
};

export async function ucitajDetaljMejla(userId: string, id: string): Promise<DetaljMejla | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const mejl = await prisma.bankEmail.findFirst({
    where: { id, businessId: biznis.id },
    include: {
      attachments: { orderBy: { createdAt: "asc" }, select: { id: true, naziv: true, velicina: true } },
      client: { select: { id: true, name: true, autoSendMode: true } },
      invoice: { select: { id: true, number: true } },
    },
  });
  if (!mejl) return null;

  return {
    id: mejl.id,
    senderName: mejl.senderName,
    senderEmail: mejl.senderEmail,
    posiljaocNaziv: mejl.posiljaocNaziv,
    subject: mejl.subject,
    body: mejl.body,
    receivedAt: mejl.receivedAt,
    kind: mejl.kind as BankEmailKind,
    amount: mejl.amount,
    currency: mejl.currency,
    status: mejl.status as BankEmailStatus,
    replyTo: mejl.replyTo,
    sentAt: mejl.sentAt,
    staSamUradio: mejl.staSamUradio,
    istorija: (mejl.istorija as IstorijaStavka[] | null) ?? null,
    fxProdatoAmount: mejl.fxProdatoAmount,
    fxKurs: mejl.fxKurs,
    fxDobijenoRsd: mejl.fxDobijenoRsd,
    updatedAt: mejl.updatedAt,
    fxKursZabelezenAt: mejl.fxKursZabelezenAt,
    attachments: mejl.attachments,
    client: mejl.client ? { id: mejl.client.id, name: mejl.client.name, autoSendMode: mejl.client.autoSendMode as KlijentAutoSendMode } : null,
    invoice: mejl.invoice,
  };
}
