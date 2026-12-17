// Plaćanje za jedan mesec (Korak 10c-2, frejm Pay1/Pay2/PhPay1/PhPay2, BEZ QR-a i šifre plaćanja - to
// dolazi u sledećem koraku) - čita stavke rešenja + status plaćanja za dati "YYYY-MM" i označava/poništava
// plaćeno. Logika rokova (sledeciMeseciZaPlacanje, rokPoreza, nazivMesecaUsluge) ostaje u porez-rokovi.ts,
// nepromenjena - ova datoteka samo čita/piše bazu, isti obrazac kao porez-pregled-db.ts.
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { napraviIpsQrPayload } from "./porez-ips-qr";
import { generisiQrSliku } from "./porez-ips-qr-slika";
import { STAVKE_RESENJA, type NacinPlacanja, type VrstaStavke } from "./porez-resenje";
import { godinaResenjaZaMesec, nazivMesecaUsluge, rokPoreza } from "./porez-rokovi";

export type StavkaPlacanja = {
  vrsta: VrstaStavke;
  naziv: string;
  obligationId: string;
  iznos: number; // para
  racun: string | null; // normalizovane cifre (kao u bazi), null ako nije uneto na /porez/unos
  poziv: string | null;
  placeno: boolean;
  // IPS QR (Korak 10c-3) - PNG data URL ako postoje račun i poziv na broj, inače null (ekran tad i dalje
  // prikazuje "Dodaj podatke", ništa se ne pravi za tu stavku).
  qrDataUrl: string | null;
};

export type PodaciPlacanja = {
  mesec: string; // "YYYY-MM"
  nazivMesecaUsluge: string;
  rok: Date;
  ukupno: number;
  stavke: StavkaPlacanja[];
  brojPlacenih: number;
  // Način plaćanja REŠENJA (Korak 10d-1) - "manual" ili "trajni_nalog", za tab "Trajni nalog u banci"
  // (dugme "Podesio sam trajne naloge"/"Podešeno").
  nacinPlacanja: NacinPlacanja;
} | null;

const SAMO_GODINA_MESEC = /^(\d{4})-(0[1-9]|1[0-2])$/;

// Čita podatke za ekran plaćanja - null znači "nema šta da se prikaže" (neispravan format meseca, nema
// rešenja za tu godinu, ili rešenju nedostaje neka stavka - odbrambeno) - page.tsx na null vraća
// korisnika na /porez. Mesec KOJI JE VEĆ U CELINI PLAĆEN i dalje vraća podatke normalno (Korak 10c-2
// popravka) - ekran mora da radi i tada, da se pogrešno označena uplata može poništiti direktno sa ove
// rute (/porez karticu "Sledeća uplata" posle toga ne vodi ovamo - nema novog ulaza, samo ruta mora da
// radi kad se otvori direktno, zadatak).
export async function getPodaciZaPlacanje(userId: string, mesec: string): Promise<PodaciPlacanja> {
  const poklapanje = SAMO_GODINA_MESEC.exec(mesec);
  if (!poklapanje) return null;

  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  // Rešenje je uvek za godinu USLUGE (period na koji se obaveza odnosi), ne za godinu u kojoj rok pada
  // niti za "trenutnu" (danas) godinu u trenutku čitanja - mesec URL-a može upasti u SLEDEĆU kalendarsku
  // godinu (npr. akontacija za decembar dospeva u januaru). POPRAVKA - ranije se ovde koristilo
  // "danas.getFullYear()" (rešenje tekuće godine), što kvari slučaj kad je "danas" već u januaru i
  // postoji (ili NE postoji) novo rešenje za tu (januarsku) godinu - obaveza za decembar ostaje vezana za
  // staro rešenje bez obzira na to. Godina rešenja se zato izvodi ISKLJUČIVO iz perioda obaveze
  // (godinaResenjaZaMesec, isto pravilo kao nazivMesecaUsluge), nikad iz "danas" - isto rešenje kao
  // oznaciMesecPlacenim ispod.
  const resenje = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId: biznis.id, year: godinaResenjaZaMesec(mesec) } },
    include: { obligations: true },
  });
  if (!resenje) return null;

  const godina = Number(poklapanje[1]);
  const mesecBroj = Number(poklapanje[2]);

  const placeniRedovi = await prisma.taxPayment.findMany({
    where: { businessId: biznis.id, year: godina, month: mesecBroj, status: "placeno" },
    select: { obligationId: true },
  });
  const placeniSet = new Set(placeniRedovi.map((p) => p.obligationId));

  const stavkeIliNull = await Promise.all(
    STAVKE_RESENJA.map(async (s): Promise<StavkaPlacanja | null> => {
      const obligation = resenje.obligations.find((o) => o.kind === s.vrsta);
      if (!obligation) return null; // isto odbrambeno pravilo kao getPoreskiPregled/getTrenutnoResenje

      const payload = napraviIpsQrPayload({
        vrsta: s.vrsta,
        racun: obligation.recipientAccount,
        poziv: obligation.referenceNumber,
        iznosPara: obligation.monthlyAmount,
        godinaResenja: resenje.year,
      });
      const qrDataUrl = payload.ok ? await generisiQrSliku(payload.payload) : null;

      return {
        vrsta: s.vrsta,
        naziv: s.naziv,
        obligationId: obligation.id,
        iznos: obligation.monthlyAmount,
        racun: obligation.recipientAccount,
        poziv: obligation.referenceNumber,
        placeno: placeniSet.has(obligation.id),
        qrDataUrl,
      };
    }),
  );
  if (stavkeIliNull.some((s) => s === null)) return null;
  const stavke = stavkeIliNull as StavkaPlacanja[];

  const brojPlacenih = stavke.filter((s) => s.placeno).length;

  return {
    mesec,
    nazivMesecaUsluge: nazivMesecaUsluge(mesec),
    rok: rokPoreza(mesec),
    ukupno: stavke.reduce((zbir, s) => zbir + s.iznos, 0),
    stavke,
    brojPlacenih,
    nacinPlacanja: resenje.paymentMode as NacinPlacanja,
  };
}

export type RezultatOznake = { ok: true } | { ok: false; razlog: string };

// Potvrđuje da TaxObligation stvarno pripada firmi OVOG korisnika (isti princip kao sve ostale akcije u
// aplikaciji - id dolazi iz forme/dugmeta, nikad se ne veruje slepo).
async function obligationBiznis(obligationId: string, userId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const obligation = await prisma.taxObligation.findUnique({
    where: { id: obligationId },
    include: { decision: true },
  });
  if (!obligation || obligation.decision.businessId !== biznis.id) return null;
  return { biznis, obligation };
}

// "Označi kao plaćeno" - upsert (ne create, da dvostruki klik ili ponovljen zahtev ne pukne na
// jedinstvenom (obligationId, year, month) paru).
export async function oznaciStavkuPlacenom(
  userId: string,
  obligationId: string,
  godina: number,
  mesecBroj: number,
): Promise<RezultatOznake> {
  const nadjeno = await obligationBiznis(obligationId, userId);
  if (!nadjeno) return { ok: false, razlog: "Obaveza ne postoji." };

  await prisma.taxPayment.upsert({
    where: { obligationId_year_month: { obligationId, year: godina, month: mesecBroj } },
    create: {
      businessId: nadjeno.biznis.id,
      obligationId,
      year: godina,
      month: mesecBroj,
      status: "placeno",
      paidDate: new Date(),
      method: "rucno",
    },
    update: { status: "placeno", paidDate: new Date(), method: "rucno" },
  });
  return { ok: true };
}

// "Poništi" - BRIŠE red (ne menja status na "neplaceno") da TaxPayment postoji samo za ono što je stvarno
// plaćeno (zadatak) - briše samo ako red postoji, inače tiho uspeva (već je neplaćeno).
export async function ponistiStavkuPlacenu(
  userId: string,
  obligationId: string,
  godina: number,
  mesecBroj: number,
): Promise<RezultatOznake> {
  const nadjeno = await obligationBiznis(obligationId, userId);
  if (!nadjeno) return { ok: false, razlog: "Obaveza ne postoji." };

  await prisma.taxPayment.deleteMany({
    where: { obligationId, year: godina, month: mesecBroj },
  });
  return { ok: true };
}

// "Označi kao plaćeno" za CEO mesec odjednom (Korak 10f-3, Kalendar dugme "Označi kao plaćeno" na kartici
// dana/drawer-u/Listi) - ISTI upsert/oblik zapisa kao oznaciStavkuPlacenom iznad (ne pravi drugi put
// beleženja plaćanja), samo primenjen na SVE obaveze meseca u JEDNOJ $transaction (zadatak). Već plaćene
// stavke se PRESKAČU (ne diraju se - ne prepisuje im se paidDate/method), da mesec gde je NEKA stavka već
// ručno plaćena ne duplira ništa i ne menja postojeći datum uplate te stavke. "biznis" se izvodi SAMO iz
// ulogovanog korisnika (nema spoljašnjeg businessId/decisionId parametra) - izolacija po firmi je zato
// strukturna, ne treba posebna provera vlasništva kao obligationBiznis (koja postoji jer oznaciStavkuPlacenom
// prima STRANI obligationId).
//
// POPRAVKA (dijalog u kalendaru se nije zatvarao, otkriveno e2e testiranjem) - "godina"/"mesecBroj" ovde su
// DEADLINE mesec (kljucMeseca iz rokPoreza, videti porez-rokovi.ts:112), ne mesec USLUGE - za decembar
// (usluga) je to januar SLEDEĆE kalendarske godine. Rešenje (TaxDecision) je UVEK za godinu USLUGE (period
// na koji se obaveza odnosi), ne za deadline godinu niti za "trenutnu" (danas) godinu u trenutku plaćanja -
// prva popravka ovde je pogrešno uzimala "danas.getFullYear()" (radi slučaja "danas je decembar, rok je
// januar"), ali bi to kvarilo obrnut slučaj: danas je januar, plaća se decembarska obaveza, a rešenje za
// NOVU (danas) godinu ili još ne postoji (iako staro, ispravno rešenje postoji) ili postoji i razlikuje se
// od starog (tad bi se pogrešno uzelo novo). Zato se godina rešenja izvodi ISKLJUČIVO iz perioda obaveze
// (godinaResenjaZaMesec, isto pravilo kao nazivMesecaUsluge), nikad iz "danas" - isto rešenje kao
// getPodaciZaPlacanje iznad. "godina"/"mesecBroj" i dalje idu u TaxPayment (taj upis JESTE po deadline
// godini/mesecu, dosledno sa oznaciStavkuPlacenom i getPodaciZaPlacanje).
export async function oznaciMesecPlacenim(
  userId: string,
  godina: number,
  mesecBroj: number,
  datumPlacanja: Date = new Date(),
): Promise<RezultatOznake> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Obaveza ne postoji." };

  const kljucMeseca = `${godina}-${String(mesecBroj).padStart(2, "0")}`;
  const resenje = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId: biznis.id, year: godinaResenjaZaMesec(kljucMeseca) } },
    include: { obligations: true },
  });
  if (!resenje || resenje.obligations.length === 0) return { ok: false, razlog: "Obaveza ne postoji." };

  const placeniRedovi = await prisma.taxPayment.findMany({
    where: { businessId: biznis.id, year: godina, month: mesecBroj, status: "placeno" },
    select: { obligationId: true },
  });
  const placeniSet = new Set(placeniRedovi.map((p) => p.obligationId));
  const neplacene = resenje.obligations.filter((o) => !placeniSet.has(o.id));
  // Mesec je VEĆ u celosti plaćen - ne dozvoljava ponovno plaćanje (zadatak; ekran dugme tada i ne
  // prikazuje, ovo je odbrana na nivou servera, isti princip kao obligationBiznis iznad).
  if (neplacene.length === 0) return { ok: false, razlog: "Mesec je već u celosti plaćen." };

  await prisma.$transaction(
    neplacene.map((o) =>
      prisma.taxPayment.upsert({
        where: { obligationId_year_month: { obligationId: o.id, year: godina, month: mesecBroj } },
        create: {
          businessId: biznis.id,
          obligationId: o.id,
          year: godina,
          month: mesecBroj,
          status: "placeno",
          paidDate: datumPlacanja,
          method: "rucno",
        },
        update: { status: "placeno", paidDate: datumPlacanja, method: "rucno" },
      }),
    ),
  );
  return { ok: true };
}
