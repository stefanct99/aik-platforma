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

export type ObavestenjeZaPanel = {
  id: string;
  naslov: string;
  tekst: string;
  vreme: Date;
  procitano: boolean;
  akcija: { naziv: string; href: string } | null;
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

  const sakrivenoPoMesecu = new Map<string, boolean>();
  const obavestenja: ObavestenjeZaPanel[] = [];
  for (const red of redovi) {
    let akcija: ObavestenjeZaPanel["akcija"] = null;
    if (red.akcijaNaziv && red.akcijaAdresa) {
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
