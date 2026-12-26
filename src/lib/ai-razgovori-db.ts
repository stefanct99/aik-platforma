// AI knjigovođa, Korak 1 od 3 (baza za razgovore) - CRUD nad AiConversation/AiMessage. Firma se, kao
// svuda u projektu, uzima ISKLJUČIVO preko getBusinessForUser(userId) (vidi prihodi-db.ts/business.ts) -
// businessId NIKAD ne dolazi spolja. Svaki upit nad POSTOJEĆIM razgovorom dodatno filtrira i po userId
// (ne samo businessId) - odbrana unapred za budući višekorisnički pristup istoj firmi (danas je userId
// uvek isti kao Business.ownerId, vidi komentar na AiConversation u schema.prisma): korisnik A ne vidi
// ni poruke ni razgovor korisnika B čak ni u ISTOJ firmi. Pogrešan id ili tuđi razgovor uvek vraća
// "nije pronađeno" (findFirst sa svim filterima, nikad findUnique sa samo id) - nikad podatke druge firme.
import { prisma } from "./prisma";
import { getBusinessForUser } from "./business";

export type AiPoruka = {
  id: string;
  role: "user" | "assistant";
  content: unknown;
  toolsUsed: string[];
  createdAt: Date;
};

export type AiRazgovorRed = {
  id: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AiRazgovorSaPorukama = AiRazgovorRed & {
  poruke: AiPoruka[];
};

function uPoruku(red: { id: string; role: string; content: unknown; toolsUsed: string[]; createdAt: Date }): AiPoruka {
  return {
    id: red.id,
    role: red.role === "assistant" ? "assistant" : "user",
    content: red.content,
    toolsUsed: red.toolsUsed,
    createdAt: red.createdAt,
  };
}

// Novi razgovor - naslov je null dok se ne generiše (budući korak) ili dok korisnik ručno ne preimenuje.
export async function kreirajRazgovor(userId: string): Promise<AiRazgovorRed | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return prisma.aiConversation.create({
    data: { businessId: biznis.id, userId },
    select: { id: true, title: true, createdAt: true, updatedAt: true },
  });
}

// Lista razgovora (najnoviji prvo) - za bočni panel okvira Ai3/Ai4 ("Razgovori").
export async function listaRazgovora(userId: string): Promise<AiRazgovorRed[]> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return [];
  return prisma.aiConversation.findMany({
    where: { businessId: biznis.id, userId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, createdAt: true, updatedAt: true },
  });
}

// Razgovor sa svim porukama (hronološki, najstarija prvo - redosled čitanja u okviru). null kad razgovor
// ne postoji ILI ne pripada ovom korisniku/firmi (nikad ne otkriva da li id uopšte postoji nekom drugom).
export async function citajRazgovor(userId: string, conversationId: string): Promise<AiRazgovorSaPorukama | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const razgovor = await prisma.aiConversation.findFirst({
    where: { id: conversationId, businessId: biznis.id, userId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!razgovor) return null;
  return {
    id: razgovor.id,
    title: razgovor.title,
    createdAt: razgovor.createdAt,
    updatedAt: razgovor.updatedAt,
    poruke: razgovor.messages.map(uPoruku),
  };
}

// AI knjigovođa, Korak 2 od 3 - poslednjih `limit` poruka razgovora, hronološki (najstarija prvo), za
// kontekst koji se šalje modelu (zadatak: "poslednjih 20 poruka"). Za razliku od citajRazgovor (SVE poruke,
// za budući UI razgovora), ovo je OGRANIČENO - uzima najnovije `limit` (DESC, take), pa ih vraća u
// hronološkom redu (reverse) da odgovara redosledu razgovora. null kad razgovor ne postoji/nije ovog
// korisnika (isti princip kao citajRazgovor).
export async function ucitajIstorijuPoruka(userId: string, conversationId: string, limit = 20): Promise<AiPoruka[] | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const razgovor = await prisma.aiConversation.findFirst({ where: { id: conversationId, businessId: biznis.id, userId } });
  if (!razgovor) return null;

  const poruke = await prisma.aiMessage.findMany({
    where: { conversationId: razgovor.id },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return poruke.reverse().map(uPoruku);
}

export type DodajPorukuPodaci = {
  role: "user" | "assistant";
  content: unknown;
  toolsUsed?: string[];
};

export type DodajPorukuRezultat = { ok: true; poruka: AiPoruka } | { ok: false; razlog: string };

// Dodaje poruku i pomera updatedAt razgovora (da lista u bočnom panelu ostane sortirana po poslednjoj
// aktivnosti, ne po vremenu nastanka). Jedna transakcija - poruka i updatedAt se menjaju zajedno.
export async function dodajPoruku(
  userId: string,
  conversationId: string,
  podaci: DodajPorukuPodaci,
): Promise<DodajPorukuRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Razgovor ne postoji." };

  const razgovor = await prisma.aiConversation.findFirst({
    where: { id: conversationId, businessId: biznis.id, userId },
  });
  if (!razgovor) return { ok: false, razlog: "Razgovor ne postoji." };

  const [poruka] = await prisma.$transaction([
    prisma.aiMessage.create({
      data: {
        conversationId: razgovor.id,
        role: podaci.role,
        content: podaci.content as never,
        toolsUsed: podaci.toolsUsed ?? [],
      },
    }),
    prisma.aiConversation.update({
      where: { id: razgovor.id },
      data: { updatedAt: new Date() },
    }),
  ]);
  return { ok: true, poruka: uPoruku(poruka) };
}

export type PreimenujRazgovorRezultat = { ok: true } | { ok: false; razlog: string };

export async function preimenujRazgovor(
  userId: string,
  conversationId: string,
  title: string,
): Promise<PreimenujRazgovorRezultat> {
  const naslov = title.trim();
  if (!naslov) return { ok: false, razlog: "Naslov ne sme biti prazan." };

  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Razgovor ne postoji." };

  const razgovor = await prisma.aiConversation.findFirst({
    where: { id: conversationId, businessId: biznis.id, userId },
  });
  if (!razgovor) return { ok: false, razlog: "Razgovor ne postoji." };

  await prisma.aiConversation.update({ where: { id: razgovor.id }, data: { title: naslov } });
  return { ok: true };
}

export type ObrisiRazgovorRezultat = { ok: true } | { ok: false; razlog: string };

// Trajno brisanje (hard delete - schema.prisma: AiConversation.archivedAt je za buduću "Istoriju", ne
// za ovo). Poruke se brišu kaskadno (onDelete: Cascade na AiMessage.conversationId).
export async function obrisiRazgovor(userId: string, conversationId: string): Promise<ObrisiRazgovorRezultat> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Razgovor ne postoji." };

  const razgovor = await prisma.aiConversation.findFirst({
    where: { id: conversationId, businessId: biznis.id, userId },
  });
  if (!razgovor) return { ok: false, razlog: "Razgovor ne postoji." };

  await prisma.aiConversation.delete({ where: { id: razgovor.id } });
  return { ok: true };
}
