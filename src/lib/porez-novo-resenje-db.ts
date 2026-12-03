// "Novo rešenje za {godina}." (Korak 10e-12, PorNov, /porez/novo-resenje) - deo koji dotiče bazu/kolačić,
// odvojen od porez-novo-resenje.ts (čiste funkcije) iz istog razloga kao porez-resenje.ts/porez-resenje-
// db.ts. Dva nezavisna izvora "nacrta" (zadatak tačka "Do klika na Primeni ništa se ne čuva"):
// - upload/mejl (/porez/dodaj-resenje): nacrt je VEĆ u bazi - TaxDocumentUpload status "procitano",
//   nepromenjeno od ranijih koraka. Ovde se samo PONOVO proverava da je ciljna godina NOVIJA od najnovije
//   (jePrikaziPorNov) - ako nije (neko je u međuvremenu sačuvao drugo rešenje), ekran se ne prikazuje.
// - ručni unos (/porez/unos, SA ili BEZ uploadId-a): nema gde da se privremeno upiše bez izmene šeme
//   (zadatak: "bez izmene šeme ako je moguće") - čuva se u httpOnly kolačić, SIROVE (nevalidirane) vrednosti
//   iz forme, da bi "Primeni" mogao da ih PONOVO validira (porez-unos-validacija.ts) umesto da im veruje.
import { cookies } from "next/headers";
import {
  getTrenutnoResenje,
  najnovijaGodinaZaKorisnika,
  sacuvajRucniUnosPoreza,
  type IznosiPoVrsti,
  type SacuvajRucniUnosRezultat,
} from "./porez-resenje-db";
import { izracunajPoredjenje, jePrikaziPorNov, type PoredjenjeIznosa } from "./porez-novo-resenje";
import { validirajUnosIznosa } from "./porez-unos-validacija";
import { STAVKE_RESENJA } from "./porez-resenje";
import { nadjiSpojenoZaUpload, zatvoriSpojenoPoCuvanju } from "./resenje-potvrda-db";

const KOLACIC_NACRTA = "porez_nacrt_novog_resenja";
const TRAJANJE_NACRTA_SEKUNDI = 30 * 60; // 30 min - dovoljno da korisnik pogleda poređenje i odluči

type NacrtNovogResenja = {
  godina: number;
  values: Record<string, string>;
  uploadId: string | null;
};

// Poziva GA /porez/unos/actions.ts kad ustanovi da je ciljna godina novija od najnovije sačuvane - NIŠTA
// se ovde ne validira (zadatak: "server ponovo validira" se dešava tek pri Primeni, ne pri ovom upisu).
export async function sacuvajNacrtNovogResenja(nacrt: NacrtNovogResenja): Promise<void> {
  const kolacici = await cookies();
  kolacici.set(KOLACIC_NACRTA, JSON.stringify(nacrt), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TRAJANJE_NACRTA_SEKUNDI,
  });
}

async function ucitajNacrtNovogResenja(): Promise<NacrtNovogResenja | null> {
  const kolacici = await cookies();
  const sirovo = kolacici.get(KOLACIC_NACRTA)?.value;
  if (!sirovo) return null;
  try {
    const parsirano = JSON.parse(sirovo) as Partial<NacrtNovogResenja>;
    if (
      typeof parsirano.godina !== "number" ||
      typeof parsirano.values !== "object" ||
      parsirano.values === null
    ) {
      return null;
    }
    return {
      godina: parsirano.godina,
      values: parsirano.values as Record<string, string>,
      uploadId: typeof parsirano.uploadId === "string" ? parsirano.uploadId : null,
    };
  } catch {
    return null; // nevalidan/oštećen kolačić - tretira se kao da nacrta nema
  }
}

export async function obrisiNacrtNovogResenja(): Promise<void> {
  const kolacici = await cookies();
  kolacici.delete(KOLACIC_NACRTA);
}

export type PoredjenjeZaEkran = {
  godina: number;
  staraGodina: number;
  poredjenje: PoredjenjeIznosa;
  // Šta "Primeni nove iznose" treba da uradi - "upload" ponovo koristi POSTOJEĆU potvrdiResenjeAction
  // (dodaj-resenje/actions.ts, zadatak tačka "Kako već radi dugme Ispravi iznose..." - ista logika važi i
  // za samo čuvanje: ne pravi NOVU putanju čuvanja kad već postoji ispravna), "nacrt" ide kroz
  // primeniNacrtNovogResenjaAction (novo-resenje/actions.ts).
  primeni: { tip: "upload"; uploadId: string } | { tip: "nacrt" };
  ispraviHref: string;
};

async function sastaviStaro(userId: string, najnovijaGodina: number): Promise<IznosiPoVrsti | null> {
  const staro = await getTrenutnoResenje(userId, najnovijaGodina);
  return staro?.iznosi ?? null;
}

// Grana upload/mejl (/porez/dodaj-resenje) - uploadId dolazi iz ?uploadId=... (isti obrazac kao /porez/
// unos?uploadId=..., vlasništvo/status se UVEK ponovo proverava ovde, URL parametar se nikad ne veruje).
export async function ucitajPoredjenjeIzUploada(
  userId: string,
  uploadId: string,
): Promise<PoredjenjeZaEkran | null> {
  const rezultat = await nadjiSpojenoZaUpload(userId, uploadId);
  if (!rezultat || !rezultat.spojeno.spremnoZaCuvanje) return null;

  const najnovijaGodina = await najnovijaGodinaZaKorisnika(userId);
  if (!jePrikaziPorNov(rezultat.spojeno.godina, najnovijaGodina)) return null;
  const staro = najnovijaGodina !== null ? await sastaviStaro(userId, najnovijaGodina) : null;
  if (!staro || najnovijaGodina === null) return null;

  const novo = {} as IznosiPoVrsti;
  for (const s of STAVKE_RESENJA) {
    novo[s.vrsta] = rezultat.spojeno.stavke[s.vrsta].mesecniIznosPara as number; // spremnoZaCuvanje garantuje non-null
  }

  return {
    godina: rezultat.spojeno.godina,
    staraGodina: najnovijaGodina,
    poredjenje: izracunajPoredjenje(staro, novo),
    primeni: { tip: "upload", uploadId },
    ispraviHref: `/porez/unos?uploadId=${encodeURIComponent(uploadId)}`,
  };
}

// Grana ručnog unosa (/porez/unos, sa ili bez uploadId-a) - nacrt iz kolačića, PONOVO validiran
// (zadatak: server ne veruje ni sopstvenom kolačiću "na reč" - neko ga je mogao izmeniti iz alata za
// razvojnike u pregledaču).
export async function ucitajPoredjenjeIzNacrta(userId: string): Promise<PoredjenjeZaEkran | null> {
  const nacrt = await ucitajNacrtNovogResenja();
  if (!nacrt) return null;
  const validacija = validirajUnosIznosa(nacrt.values);
  if (!validacija.ok) return null;

  const najnovijaGodina = await najnovijaGodinaZaKorisnika(userId);
  if (!jePrikaziPorNov(nacrt.godina, najnovijaGodina)) return null;
  const staro = najnovijaGodina !== null ? await sastaviStaro(userId, najnovijaGodina) : null;
  if (!staro || najnovijaGodina === null) return null;

  return {
    godina: nacrt.godina,
    staraGodina: najnovijaGodina,
    poredjenje: izracunajPoredjenje(staro, validacija.iznosi),
    primeni: { tip: "nacrt" },
    ispraviHref: "/porez/unos",
  };
}

// Vrednosti nacrta (SIROVE, za predpopunjavanje /porez/unos kad korisnik klikne "Ispravi iznose" - zadatak
// tačka "Ispravi iznose vodi na postojeći ekran za ispravku SA VEĆ POPUNJENIM iznosima"). Odvojeno od
// ucitajPoredjenjeIzNacrta (ta zahteva da je i dalje "novija godina"; ispravka treba da radi i ako se
// međuvremenu nešto promenilo - ista blagonaklonost kao postojeći uploadId tok).
export async function ucitajSiroveVrednostiNacrta(): Promise<{
  values: Record<string, string>;
  uploadId: string | null;
} | null> {
  const nacrt = await ucitajNacrtNovogResenja();
  if (!nacrt) return null;
  return { values: nacrt.values, uploadId: nacrt.uploadId };
}

export type PrimeniNacrtaRezultat = SacuvajRucniUnosRezultat;

// "Primeni nove iznose" za nacrt ručnog unosa - PONOVO validira (validirajUnosIznosa), PONOVO proverava
// da je i dalje "novija godina" (zadatak: ne veruje se ni sopstvenom kolačiću), tek onda čuva preko ISTE
// funkcije kao prvi unos (sacuvajRucniUnosPoreza) - stare iznose/plaćene uplate ne dira (nova godina =
// nov TaxDecision red, Korak 10a šema).
export async function primeniNacrtNovogResenja(userId: string): Promise<PrimeniNacrtaRezultat> {
  const nacrt = await ucitajNacrtNovogResenja();
  if (!nacrt) return { ok: false, razlog: "Nacrt novog rešenja nije pronađen." };

  // Napomena: kolačić se OVDE NE briše na grešci (samo na stvarnom uspehu, ispod) - Next.js server akcija
  // sama osveži TRENUTNU stranicu posle poziva (čak i kad se samo vrati {ok:false}, bez redirect-a), a
  // zaštita rute (/porez/novo-resenje/page.tsx) ponovo čita OVAJ isti nacrt da odluči da li uopšte postoji
  // - brisanje ovde bi izbacilo korisnika na /porez PRE nego što stigne da pročita poruku o grešci
  // (primećeno u e2e testu).
  const validacija = validirajUnosIznosa(nacrt.values);
  if (!validacija.ok) {
    return { ok: false, razlog: "Neki od unetih podataka više nisu važeći - unesi ih ponovo." };
  }

  const najnovijaGodina = await najnovijaGodinaZaKorisnika(userId);
  if (!jePrikaziPorNov(nacrt.godina, najnovijaGodina)) {
    return { ok: false, razlog: "Ovo rešenje više nije novije od poslednjeg sačuvanog." };
  }

  const spojeno = nacrt.uploadId ? await nadjiSpojenoZaUpload(userId, nacrt.uploadId) : null;
  const rezultat = await sacuvajRucniUnosPoreza(
    userId,
    nacrt.godina,
    validacija.iznosi,
    validacija.kontakt,
    spojeno
      ? {
          pib: spojeno.spojeno.pibPotvrdjen ? spojeno.biznis.pib : null,
          fileName: spojeno.upload.fileName,
          source: "procitano",
        }
      : undefined,
  );
  if (!rezultat.ok) return rezultat;

  if (spojeno) {
    await zatvoriSpojenoPoCuvanju(spojeno, rezultat.decisionId);
  }
  await obrisiNacrtNovogResenja();
  return rezultat;
}
