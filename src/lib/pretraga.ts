// Pretraga (gornja traka, zadatak "Zvono, meni korisnika i pretraga"): klijenti, fakture, uplate - SAMO
// za firmu trenutnog korisnika (getBusinessForUser je jedino mesto koje čita firmu po korisniku, isti
// princip kao svuda drugde u aplikaciji - business.ts). Najviše 3 rezultata po grupi, minimum 2 karaktera.
//
// Bezbednost (zadatak, tačka 3): parametrizovani upiti kroz Prisma (contains/equals, nikad raw SQL),
// escape znakova % _ \ pre "contains" (Prisma/Postgres ILIKE ih tretira kao džoker/escape znakove - bez
// ovoga korisnik bi mogao da upiše "%" i dobije SVE redove, ili "_" da pogodi po jedan nepoznat znak),
// ograničena dužina upita (100), obavezno businessId u svakom upitu, ograničena učestalost zahteva
// (proveriOgranicenjePretrage).

import { getBusinessForUser } from "./business";
import { izracunajUkupno } from "./invoice-status";
import { formatDatumSrpski } from "./datum";
import { formatNovacPuno } from "./money";
import { prisma } from "./prisma";

const NAJVISE_PO_GRUPI = 3;
const NAJVECA_DUZINA_UPITA = 100;
const NAJVISE_FAKTURA_ZA_SKENIRANJE_PO_IZNOSU = 300;

export function escapeZaLike(tekst: string): string {
  return tekst.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

// Prepoznaje iznos upisan na dva načina (zadatak): "1200" (prost zapis, tačka/zarez kao decimala) ili
// "1.200,00" (srpski zapis, tačka razdvaja hiljade, zarez je decimala). Vraća iznos u najmanjoj jedinici
// valute (para/cent), isti oblik kao Invoice/Income.amount, ili null ako upit ne liči na iznos.
export function parsirajUpitIznosa(sirovUpit: string): number | null {
  const upit = sirovUpit.trim();
  if (!upit) return null;

  let normalizovan: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(upit)) {
    // Srpski zapis sa hiljadama: "1.200" ili "1.200,00".
    normalizovan = upit.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+,\d{1,2}$/.test(upit)) {
    // Srpski zapis bez hiljada: "1200,50".
    normalizovan = upit.replace(",", ".");
  } else if (/^\d+(\.\d{1,2})?$/.test(upit)) {
    // Prost zapis: "1200" ili "1200.50".
    normalizovan = upit;
  } else {
    return null;
  }

  const broj = Number(normalizovan);
  if (!Number.isFinite(broj)) return null;
  return Math.round(broj * 100);
}

// Ograničenje učestalosti (zadatak, tačka 3) - prost prozor u memoriji po korisniku (ova aplikacija nema
// Redis/deljeno stanje između procesa, isti obim kao ostatak servera). 30 zahteva u 10 sekundi je
// dovoljno da pokrije i najbrže kucanje uz debounce od ~200ms (zadatak), a zaustavi skript koji bombarduje
// akciju. Mapa se povremeno čisti da ne raste neograničeno.
const ZAHTEVI_PO_KORISNIKU = new Map<string, number[]>();
const PROZOR_MS = 10_000;
const NAJVISE_ZAHTEVA_U_PROZORU = 30;

export function proveriOgranicenjePretrage(userId: string, sada: number = Date.now()): boolean {
  const postojeci = ZAHTEVI_PO_KORISNIKU.get(userId) ?? [];
  const uProzoru = postojeci.filter((t) => sada - t < PROZOR_MS);
  if (uProzoru.length >= NAJVISE_ZAHTEVA_U_PROZORU) {
    ZAHTEVI_PO_KORISNIKU.set(userId, uProzoru);
    return false;
  }
  uProzoru.push(sada);
  ZAHTEVI_PO_KORISNIKU.set(userId, uProzoru);
  if (ZAHTEVI_PO_KORISNIKU.size > 500) {
    for (const [kljuc, vremena] of ZAHTEVI_PO_KORISNIKU) {
      if (vremena.every((t) => sada - t >= PROZOR_MS)) ZAHTEVI_PO_KORISNIKU.delete(kljuc);
    }
  }
  return true;
}

export type StavkaPretrage = {
  id: string;
  naslov: string;
  opis: string;
  iznosTekst: string | null;
  href: string;
};

export type RezultatPretrage = {
  klijenti: StavkaPretrage[];
  fakture: StavkaPretrage[];
  uplate: StavkaPretrage[];
  ogranicenje: boolean;
};

const PRAZAN_REZULTAT: RezultatPretrage = { klijenti: [], fakture: [], uplate: [], ogranicenje: false };

async function pretraziKlijente(businessId: string, escapovan: string): Promise<StavkaPretrage[]> {
  const klijenti = await prisma.client.findMany({
    where: {
      businessId,
      OR: [
        { name: { contains: escapovan, mode: "insensitive" } },
        { billingEmail: { contains: escapovan, mode: "insensitive" } },
      ],
    },
    orderBy: { name: "asc" },
    take: NAJVISE_PO_GRUPI,
  });
  return klijenti.map((k) => ({
    id: k.id,
    naslov: k.name,
    opis: [k.country, k.billingEmail].filter(Boolean).join(", "),
    iznosTekst: null,
    // Klijenti/fakture/klijenti nema zaseban ekran ni query-parametar po stavci (edituje se kroz panel sa
    // lokalnim stanjem, ClientPanel.tsx) - vodi na POSTOJEĆI ekran (listu), ne na tačan red (videti
    // izveštaj, isti princip kao "Potvrdi"/"Plati" u zadatku: ne izmišljati novu funkcionalnost).
    href: `/fakture/klijenti`,
  }));
}

async function pretraziFakture(
  businessId: string,
  escapovan: string,
  iznosUpita: number | null,
): Promise<StavkaPretrage[]> {
  const tekstualno = await prisma.invoice.findMany({
    where: {
      businessId,
      OR: [
        { number: { contains: escapovan, mode: "insensitive" } },
        { client: { name: { contains: escapovan, mode: "insensitive" } } },
      ],
    },
    include: { client: { select: { name: true } }, items: true },
    orderBy: { issueDate: "desc" },
    take: NAJVISE_PO_GRUPI,
  });

  const nadjeniIdovi = new Set(tekstualno.map((f) => f.id));
  let poIznosu: typeof tekstualno = [];
  // Invoice nema upisan ukupan iznos (izracunajUkupno je zbir stavki) - ne postoji kolona po kojoj Prisma
  // može da filtrira direktno, zato se po iznosu skenira samo najskorijih N faktura (isti obrazac kao
  // getOtvoreneFaktureZaPovezivanje u invoices.ts, koji takođe računa iznos u JS-u posle učitavanja).
  if (iznosUpita !== null && tekstualno.length < NAJVISE_PO_GRUPI) {
    const kandidati = await prisma.invoice.findMany({
      where: { businessId },
      include: { client: { select: { name: true } }, items: true },
      orderBy: { issueDate: "desc" },
      take: NAJVISE_FAKTURA_ZA_SKENIRANJE_PO_IZNOSU,
    });
    poIznosu = kandidati.filter((f) => !nadjeniIdovi.has(f.id) && izracunajUkupno(f.items) === iznosUpita);
  }

  return [...tekstualno, ...poIznosu].slice(0, NAJVISE_PO_GRUPI).map((f) => ({
    id: f.id,
    naslov: `Faktura ${f.number}`,
    opis: `${f.client.name}, ${formatDatumSrpski(f.issueDate)}`,
    iznosTekst: formatNovacPuno(izracunajUkupno(f.items), f.currency),
    href: `/fakture/${f.id}`,
  }));
}

async function pretraziUplate(
  businessId: string,
  escapovan: string,
  iznosUpita: number | null,
): Promise<StavkaPretrage[]> {
  const uplate = await prisma.income.findMany({
    where: {
      businessId,
      OR: [
        { client: { name: { contains: escapovan, mode: "insensitive" } } },
        ...(iznosUpita !== null ? [{ amount: iznosUpita }] : []),
      ],
    },
    include: { client: { select: { name: true } } },
    orderBy: { date: "desc" },
    take: NAJVISE_PO_GRUPI,
  });
  return uplate.map((u) => ({
    id: u.id,
    naslov: `Uplata od ${u.client?.name ?? "nepoznatog klijenta"}`,
    opis: `${formatDatumSrpski(u.date)}, ${u.source === "mejl_banke" ? "Mejl banke" : "Ručno"}`,
    iznosTekst: formatNovacPuno(u.amount, u.currency),
    // Uplata VEZANA za fakturu vodi na tu fakturu (postoji ruta /fakture/[id]). Uplata BEZ fakture (ručni
    // prihod) nema zaseban ekran/query-parametar po stavci (KnjigaPrihodaTab.tsx je isti obrazac kao
    // klijenti - lokalno stanje panela) - vodi na POSTOJEĆI ekran (Knjiga prihoda), ne na tačan red
    // (videti izveštaj).
    href: u.invoiceId ? `/fakture/${u.invoiceId}` : `/knjiga-prihoda`,
  }));
}

export async function izvrsiPretragu(userId: string, sirovUpit: string): Promise<RezultatPretrage> {
  if (!proveriOgranicenjePretrage(userId)) return { ...PRAZAN_REZULTAT, ogranicenje: true };

  const upit = sirovUpit.slice(0, NAJVECA_DUZINA_UPITA).trim();
  if (upit.length < 2) return PRAZAN_REZULTAT;

  const biznis = await getBusinessForUser(userId);
  if (!biznis) return PRAZAN_REZULTAT;

  const escapovan = escapeZaLike(upit);
  const iznosUpita = parsirajUpitIznosa(upit);

  const [klijenti, fakture, uplate] = await Promise.all([
    pretraziKlijente(biznis.id, escapovan),
    pretraziFakture(biznis.id, escapovan, iznosUpita),
    pretraziUplate(biznis.id, escapovan, iznosUpita),
  ]);

  return { klijenti, fakture, uplate, ogranicenje: false };
}
