// Obaveštenja u zvoncu (Korak 10e-13) - dva nezavisna dela, isti obrazac kao porez-resenje-db.ts prema
// porez-resenje.ts (DB sloj poziva čistu logiku, ne duplira je):
// 1. azurirajPodsetnikeZaKorisnika - IDEMPOTENTNO pravljenje podsetnika (zadatak: "pozivaj je kad
//    korisnik otvori aplikaciju... napiši je tako da se kasnije može pozvati i iz zakazanog posla bez
//    izmene" - zato prima samo userId/danas, ne nešto specifično za HTTP zahtev, da isti potpis radi i
//    iz cron posla kasnije).
// 2. ucitajObavestenjaZaZvonce - čitanje za panel (poziva deo 1 interno, da layout.tsx treba samo JEDAN
//    pozi). "Da li se dugme Plati prikazuje" se računa OVDE, iz TRENUTNOG stanja plaćanja/načina
//    plaćanja (ne iz zapisanog akcijaAdresa/akcijaNaziv) - zadatak: "obaveštenje ostaje u istoriji ali
//    se dugme Plati više ne prikazuje" kad se obaveza plati NAKON što je obaveštenje napravljeno.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { jeMesecPlacen } from "./porez-rokovi";
import { ucitajStanjePodeseno } from "./porez-pregled-db";
import { getNotificationSettings } from "./notification-settings";
import { vrstaPodsetnikaZaRok, naslovPodsetnika, tekstPodsetnika, type VrstaPodsetnika } from "./porez-podsetnici";
import { rokFakture, brojDanaKasnjenja } from "./invoice-status";
import { formatNovacKompaktno } from "./money";
import { naslovUplataPodsetnika, tekstUplataPodsetnika } from "./uplata-podsetnici";

// "Prihod na čekanju" (zadatak tačka 3): isti ključ čuvan i u Notification.vrstaPodsetnika i u Income.id
// (obavezaKljuc) - jedan podsetnik PO prihodu, idempotentno (isti obrazac kao rok_poreza, @@unique na
// Notification).
const VRSTA_PODSETNIKA_UPLATA = "potvrda_uplate";

// Korak 10f-4 (panel "Podsetnici", Kalendar), ispravka: "Obaveštenje u aplikaciji" isključeno (rokoviPush)
// - generator ne pravi NIJEDAN podsetnik za rok_poreza (master prekidač). Svaka ponuda (sedam_dana/
// tri_dana/na_dan) ima SOPSTVENO polje (rokoviSedamDana/rokoviTriDana/rokoviNaDan, migracija
// 20261204211542_korak_10f4_rokovi_po_ponudi) - isključena ponuda se ne generiše, ostale rade normalno.
// Već napravljena obaveštenja (postojeći redovi) OSTAJU - ovo gejtuje samo upsert ispod, ne i
// ucitajObavestenjaZaZvonce (čitanje istorije ostaje nepromenjeno).
export async function azurirajPodsetnikeZaKorisnika(userId: string, danas: Date): Promise<void> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return;

  const postavke = await getNotificationSettings(userId);
  if (!postavke.rokoviPush) return;

  const pregled = await ucitajStanjePodeseno(userId, danas);
  const sledeca = pregled?.sledeceUplate[0];
  if (!sledeca) return;

  const vrsta = vrstaPodsetnikaZaRok(sledeca.rok, danas);
  if (!vrsta) return;

  const ukljucenoPoVrsti: Record<VrstaPodsetnika, boolean> = {
    sedam_dana: postavke.rokoviSedamDana,
    tri_dana: postavke.rokoviTriDana,
    na_dan: postavke.rokoviNaDan,
  };
  if (!ukljucenoPoVrsti[vrsta]) return;

  await prisma.notification.upsert({
    where: {
      businessId_obavezaKljuc_vrstaPodsetnika: {
        businessId: biznis.id,
        obavezaKljuc: sledeca.kljucMeseca,
        vrstaPodsetnika: vrsta,
      },
    },
    create: {
      businessId: biznis.id,
      tip: "rok_poreza",
      naslov: naslovPodsetnika(vrsta),
      tekst: tekstPodsetnika(sledeca.nazivMesecaUsluge, sledeca.ukupno),
      akcijaNaziv: "Plati",
      akcijaAdresa: `/porez/placanje/${sledeca.kljucMeseca}`,
      obavezaKljuc: sledeca.kljucMeseca,
      vrstaPodsetnika: vrsta,
    },
    update: {},
  });
}

// "Prihod na čekanju" (zadatak tačka 3) - isti NEMA-crona obrazac kao azurirajPodsetnikeZaKorisnika iznad
// (poziva se inline iz ucitajObavestenjaZaZvonce, ne iz zakazanog posla). Za razliku od rok_poreza (tačno
// jedan dan - sedam/tri/na_dan), ovde je uslov "rok danas ILI prošao" (zadatak: "rok danas ili prošao") -
// zato se generiše (idempotentno, upsert) na SVAKI poziv dok god je prihod "na_cekanju" i rok je stigao,
// ne samo tačno na dan roka - propušten dan (app nije otvorena) ovde NE gubi podsetnik, za razliku od
// rok_poreza (prihvaćen gep samo tamo, videti taj komentar).
export async function azurirajUplataPodsetnike(userId: string, danas: Date): Promise<void> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return;

  const naCekanju = await prisma.income.findMany({
    where: { businessId: biznis.id, status: "na_cekanju", invoiceId: { not: null } },
    include: {
      invoice: {
        select: { number: true, issueDate: true, dueDays: true, client: { select: { name: true } } },
      },
    },
  });

  for (const prihod of naCekanju) {
    if (!prihod.invoice) continue;
    const rok = rokFakture(prihod.invoice.issueDate, prihod.invoice.dueDays);
    if (danas.getTime() < rok.getTime()) continue;

    const dani = brojDanaKasnjenja(prihod.invoice.issueDate, prihod.invoice.dueDays, danas);
    await prisma.notification.upsert({
      where: {
        businessId_obavezaKljuc_vrstaPodsetnika: {
          businessId: biznis.id,
          obavezaKljuc: prihod.id,
          vrstaPodsetnika: VRSTA_PODSETNIKA_UPLATA,
        },
      },
      create: {
        businessId: biznis.id,
        tip: "uplata",
        naslov: naslovUplataPodsetnika(),
        tekst: tekstUplataPodsetnika(
          prihod.invoice.client.name,
          formatNovacKompaktno(prihod.amount, prihod.currency),
          prihod.invoice.number,
          dani,
        ),
        akcijaNaziv: "Potvrdi",
        obavezaKljuc: prihod.id,
        vrstaPodsetnika: VRSTA_PODSETNIKA_UPLATA,
      },
      update: {},
    });
  }
}

export type ObavestenjeZaPanel = {
  id: string;
  naslov: string;
  tekst: string;
  vreme: Date;
  procitano: boolean;
  // "Prihod na čekanju" (zadatak tačka 3): akcija je ILI link (href, kao do sada) ILI dugme koje otvara
  // deljeni dijalog "Stigla je uplata?" (incomeId) - UserMenu/CekaTebeKartica/Zvonce sva tri biraju grananje
  // na osnovu toga koje polje postoji, nikad oba.
  akcija: { naziv: string; href: string } | { naziv: string; incomeId: string } | null;
};

// Da li je mesec ("YYYY-MM") plaćen - isti upit/logika kao napraviProveruPlacenosti
// (porez-pregled-db.ts), ali za JEDAN mesec (ovde nije potrebna provera za sve unapred, broj različitih
// meseci među poslednjih 20 obaveštenja je u praksi 1-2). "Automatski iz banke" (trajni_nalog) takođe
// gasi dugme "Plati" - isti uslov kao kartica "Sledeća uplata" (PorezPregled.tsx), nema ručnog plaćanja
// kad je potvrđen trajni nalog.
async function jePlatiSakriveno(
  obligacije: { id: string }[],
  automatskoPlacanje: boolean,
  businessId: string,
  kljucMeseca: string,
): Promise<boolean> {
  if (automatskoPlacanje || obligacije.length === 0) return true;

  const godina = Number(kljucMeseca.slice(0, 4));
  const mesec = Number(kljucMeseca.slice(5, 7));
  const uplate = await prisma.taxPayment.findMany({
    where: { businessId, year: godina, month: mesec, obligationId: { in: obligacije.map((o) => o.id) } },
    select: { status: true },
  });
  return jeMesecPlacen(uplate.map((u) => u.status), obligacije.length);
}

export async function ucitajObavestenjaZaZvonce(
  userId: string,
  danas: Date,
): Promise<{ obavestenja: ObavestenjeZaPanel[]; imaNeprocitanih: boolean }> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { obavestenja: [], imaNeprocitanih: false };

  await azurirajPodsetnikeZaKorisnika(userId, danas);
  await azurirajUplataPodsetnike(userId, danas);

  const [redovi, najnovijaOdluka] = await Promise.all([
    prisma.notification.findMany({
      where: { businessId: biznis.id },
      orderBy: { vremeNastanka: "desc" },
      take: 20,
    }),
    prisma.taxDecision.findFirst({
      where: { businessId: biznis.id },
      orderBy: { year: "desc" },
      include: { obligations: true },
    }),
  ]);

  // "Prihod na čekanju" (zadatak tačka 3) - isto "ne veruj upisanom polju" pravilo kao jePlatiSakriveno:
  // dugme "Potvrdi" se dinamički sakriva kad je prihod u međuvremenu potvrđen DRUGIM putem (mejl banke,
  // "Označi kao plaćenu", ili sam dijalog) - obaveštenje ostaje u istoriji, dugme nestaje. JEDAN upit za
  // SVE "uplata" redove na stranici (ne po redu, kao jePlatiSakriveno radi po mesecu) - obaveze poreza i
  // uplate su različiti tipovi, retko ih ima mnogo zajedno.
  const uplataKljucevi = redovi.filter((r) => r.tip === "uplata").map((r) => r.obavezaKljuc);
  const naCekanjuJos =
    uplataKljucevi.length > 0
      ? new Set(
          (
            await prisma.income.findMany({
              where: { id: { in: uplataKljucevi }, status: "na_cekanju" },
              select: { id: true },
            })
          ).map((i) => i.id),
        )
      : new Set<string>();

  const sakrivenoPoMesecu = new Map<string, boolean>();
  const obavestenja: ObavestenjeZaPanel[] = [];
  for (const red of redovi) {
    let akcija: ObavestenjeZaPanel["akcija"] = null;
    if (red.tip === "uplata") {
      if (red.akcijaNaziv && naCekanjuJos.has(red.obavezaKljuc)) {
        akcija = { naziv: red.akcijaNaziv, incomeId: red.obavezaKljuc };
      }
    } else if (red.akcijaNaziv && red.akcijaAdresa) {
      if (!sakrivenoPoMesecu.has(red.obavezaKljuc)) {
        sakrivenoPoMesecu.set(
          red.obavezaKljuc,
          await jePlatiSakriveno(
            najnovijaOdluka?.obligations ?? [],
            najnovijaOdluka?.paymentMode === "trajni_nalog",
            biznis.id,
            red.obavezaKljuc,
          ),
        );
      }
      if (!sakrivenoPoMesecu.get(red.obavezaKljuc)) {
        akcija = { naziv: red.akcijaNaziv, href: red.akcijaAdresa };
      }
    }
    obavestenja.push({
      id: red.id,
      naslov: red.naslov,
      tekst: red.tekst,
      vreme: red.vremeNastanka,
      procitano: red.procitano,
      akcija,
    });
  }

  return { obavestenja, imaNeprocitanih: obavestenja.some((o) => !o.procitano) };
}

export async function oznaciSveKaoProcitano(userId: string): Promise<void> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return;
  await prisma.notification.updateMany({
    where: { businessId: biznis.id, procitano: false },
    data: { procitano: true },
  });
}
