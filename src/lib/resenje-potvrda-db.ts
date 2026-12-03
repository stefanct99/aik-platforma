// Provera i čuvanje pročitanog rešenja (Korak 10e-3/10e-4, frejm Rez4c/PhRez4c, Rez5/PhRez5). NE dira
// čitač (resenje-citanje.ts) - PIB poređenje samo (Korak 10e-4) je u resenje-citanje-db.ts, odmah posle
// čitanja (mora da upiše status pre nego što se bilo šta drugo desi). Ovde se SAMO čita već upisan
// TaxDocumentUpload i poziva POSTOJEĆA funkcija za čuvanje (sacuvajRucniUnosPoreza, Korak 10b-1), sa
// istim validacijama. Pristup isključivo preko prijavljenog korisnika i njegove firme, nikad preko id-a
// sa klijenta bez provere vlasništva.
import { Prisma } from "../../generated/prisma/client";
import { getBusinessForUser } from "./business";
import { prisma } from "./prisma";
import { fileStorage } from "./file-storage";
import {
  najnovijaGodinaZaFirmu,
  sacuvajRucniUnosPoreza,
  type IznosiPoVrsti,
  type KontaktPoVrsti,
  type SacuvajRucniUnosRezultat,
} from "./porez-resenje-db";
import { jePrikaziPorNov } from "./porez-novo-resenje";
import { STAVKE_RESENJA, type VrstaStavke } from "./porez-resenje";
import { STAVKE_ZA_VRSTU_DOKUMENTA, type ProcitanoResenje, type StavkaCitanja } from "./resenje-citanje";

function jeStavkaPotpuna(s: StavkaCitanja): boolean {
  return s.mesecniIznosPara !== null && s.racunPrimaoca !== null && s.pozivNaBroj !== null;
}

// Da li je SVE pročitano i potvrđeno (Korak 10e-3 tačka 6 + Korak 10e-4 tačka 2): godina bez vrednosti,
// bilo koje polje bilo koje stavke, ILI nepotvrđen PIB (pročitan PIB ili PIB firme nedostaje - STVARNO
// neslaganje nikad ne stigne dovde, to je već "pogresna_firma", rešeno u resenje-citanje-db.ts) - sve se
// tretira isto, "treba ručna provera" (samo "Ispravi iznose", bez dugmeta za čuvanje).
export function jePregledPotpun(parsedResult: ProcitanoResenje, pibFirme: string | null): boolean {
  if (parsedResult.godina === null) return false;
  if (parsedResult.pib === null || !pibFirme) return false;
  return STAVKE_RESENJA.every((s) => jeStavkaPotpuna(parsedResult.stavke[s.vrsta]));
}

async function vecPostojiResenjeZaGodinu(businessId: string, godina: number | null): Promise<boolean> {
  if (godina === null) return false;
  const postojece = await prisma.taxDecision.findUnique({
    where: { businessId_year: { businessId, year: godina } },
  });
  return postojece !== null;
}

export type PregledZaPotvrdu = {
  uploadId: string;
  fileName: string;
  // Korak 10e-7d: SVI uključeni fajlovi (ne samo "predstavnik") - ekran prikazuje listu imena.
  uploadi: { id: string; fileName: string }[];
  stanjePrikaza: StanjePrikazaResenja;
  parsedResult: ProcitanoResenje;
  svePotpuno: boolean;
  vecPostojiZaGodinu: boolean;
  // Korak 10e-12 (PorNov): true kad je pročitana/spojena godina NOVIJA od najnovije već sačuvane rešenja
  // firme - tad "Sve je tačno, sačuvaj" ne čuva direktno, nego vodi na /porez/novo-resenje (poređenje).
  jeNovijaGodina: boolean;
};

// ===== Korak 10e-7c: spajanje dva (ili više) nepotvrđena uploada u jednu celinu =====
//
// Poreska uprava šalje porez i doprinose kao DVA odvojena rešenja (Korak 10e-7a/7b) - korisnik ih
// otprema jedno po jedno, u bilo kom redosledu. Ništa se ne upisuje u TaxDecision/TaxObligation dok
// korisnik ne potvrdi (odluka A) - spajanje se radi OVDE, u memoriji, iz TaxDocumentUpload redova sa
// statusom "procitano" (nepotvrđeni).

// Stavka nakon spajanja - DODATO polje izUploadaId (iz kog je uploada uzeta), zadatak tačka E. null kad
// nijedan uključeni upload ne pokriva tu stavku (nedostaje ceo taj dokument).
export type StavkaSpojena = StavkaCitanja & { izUploadaId: string | null };

// Stanje prikaza ekrana provere (Korak 10e-7d): "potpuno" (sve 4 stavke, nudi se čuvanje), "fali_porez"/
// "fali_doprinosi" (TAČNO jedna grupa u potpunosti nedostaje - nijedan upload je ne pokriva - a DRUGA
// grupa je potpuno valjana; ekran nudi "Otpremi rešenje o ..." umesto generičkog "Proveri ručno"),
// "nepotpuno_drugo" (svaki drugi slučaj - npr. dokument JE otpremljen ali ima nevaljano/neobeleženo
// polje, ili fale OBE grupe - ostaje generičko ponašanje od pre ovog koraka, bez nove značke/dugmeta).
export type StanjePrikazaResenja = "potpuno" | "fali_porez" | "fali_doprinosi" | "nepotpuno_drugo";

export function odrediStanjePrikaza(
  stavke: Record<VrstaStavke, StavkaSpojena>,
  svePotpuno: boolean,
): StanjePrikazaResenja {
  if (svePotpuno) return "potpuno";
  const potpunoNedostaje = (grupa: readonly VrstaStavke[]) => grupa.every((v) => stavke[v].izUploadaId === null);
  const grupaValjana = (grupa: readonly VrstaStavke[]) => grupa.every((v) => jeStavkaPotpuna(stavke[v]));
  const porezNedostaje = potpunoNedostaje(STAVKE_ZA_VRSTU_DOKUMENTA.porez);
  const doprinosiNedostaju = potpunoNedostaje(STAVKE_ZA_VRSTU_DOKUMENTA.doprinosi);
  if (porezNedostaje && !doprinosiNedostaju && grupaValjana(STAVKE_ZA_VRSTU_DOKUMENTA.doprinosi)) {
    return "fali_porez";
  }
  if (doprinosiNedostaju && !porezNedostaje && grupaValjana(STAVKE_ZA_VRSTU_DOKUMENTA.porez)) {
    return "fali_doprinosi";
  }
  return "nepotpuno_drugo";
}

// Ugovor koji koristi ekran (Korak 10e-7d) - zadatak tačka E, tačno ova polja (+ stanjePrikaza, dodato u
// 10e-7d - ekranu treba jasna odluka, ne samo sirovi podaci da je sam izvodi).
export type SpojenoStanje = {
  godina: number;
  stavke: Record<VrstaStavke, StavkaSpojena>;
  uploadi: { id: string; fileName: string }[];
  faleGrupe: ("porez" | "doprinosi")[];
  svePotpuno: boolean;
  pibPotvrdjen: boolean;
  spremnoZaCuvanje: boolean;
  stanjePrikaza: StanjePrikazaResenja;
};

type UploadZaSpajanje = {
  id: string;
  fileName: string;
  storageKey: string;
  createdAt: Date;
  parsedResult: ProcitanoResenje;
};

// Cilj godina (odluka B): godina NAJNOVIJEG uploada; ako on nema pročitanu godinu, uzima se godina
// PRVOG sledećeg (po createdAt desc) koji je ima; ako je nema NIJEDAN, tekuća godina (isto ponašanje
// kao i do sada za nepročitanu godinu, /porez/unos). Lista MORA biti sortirana createdAt desc.
function odrediCiljnuGodinu(uploadiDesc: UploadZaSpajanje[]): number {
  for (const u of uploadiDesc) {
    if (u.parsedResult.godina !== null) return u.parsedResult.godina;
  }
  return new Date().getFullYear();
}

// Odluka C: spajanje ide po STAVKAMA, ne po dokumentima - za svaku od 4 stavke pobeđuje NOVIJI upload
// (prvi u createdAt desc redosledu) čija vrstaDokumenta grupa (STAVKE_ZA_VRSTU_DOKUMENTA) tu stavku
// pokriva. Upload koji ne pobedi NIJEDNU stavku je u potpunosti pokriven novijim (duplikat/stariji) -
// zatvara se tiho, bez poruke korisniku. Odluka B: upload DRUGE (pročitane, različite) godine od ciljne
// se zatvara tiho, van ove funkcije (ne učestvuje u nadmetanju po stavkama ni u rezultatu).
function izracunajSpajanje(uploadiDesc: UploadZaSpajanje[]): {
  godina: number;
  pobednici: Map<VrstaStavke, UploadZaSpajanje>;
  ukljuceniDesc: UploadZaSpajanje[];
  zaZatvaranje: UploadZaSpajanje[];
} {
  const godina = odrediCiljnuGodinu(uploadiDesc);
  const ciljnaGrupa = uploadiDesc.filter((u) => u.parsedResult.godina === null || u.parsedResult.godina === godina);
  const drugaGodina = uploadiDesc.filter((u) => u.parsedResult.godina !== null && u.parsedResult.godina !== godina);

  const pobednici = new Map<VrstaStavke, UploadZaSpajanje>();
  for (const s of STAVKE_RESENJA) {
    const pobednik = ciljnaGrupa.find((u) => STAVKE_ZA_VRSTU_DOKUMENTA[u.parsedResult.vrstaDokumenta].includes(s.vrsta));
    if (pobednik) pobednici.set(s.vrsta, pobednik);
  }

  const pobedniciIdovi = new Set([...pobednici.values()].map((u) => u.id));
  const ukljuceniDesc = ciljnaGrupa.filter((u) => pobedniciIdovi.has(u.id));
  const nepobednici = ciljnaGrupa.filter((u) => !pobedniciIdovi.has(u.id));

  return { godina, pobednici, ukljuceniDesc, zaZatvaranje: [...drugaGodina, ...nepobednici] };
}

// Odluka D: PIB je za SPOJENO stanje potvrđen samo ako je SVAKI uključeni (pobednički) upload imao
// pročitan PIB - PIB se poredi sa firmom već pri otpremanju (resenje-citanje-db.ts, nepromenjeno), pa
// non-null pib na "procitano" redu ovde znači "poklapa se" (neslaganje nikad ne stigne do statusa
// "procitano"). Ako je ijedan uključeni upload bez pročitanog PIB-a (ili nema uključenih uopšte),
// spojeno stanje je "nepotvrđen PIB".
function sastaviSpojenoStanje(
  godina: number,
  pobednici: Map<VrstaStavke, UploadZaSpajanje>,
  ukljuceniDesc: UploadZaSpajanje[],
): SpojenoStanje {
  const stavke = Object.fromEntries(
    STAVKE_RESENJA.map((s) => {
      const pobednik = pobednici.get(s.vrsta);
      if (!pobednik) {
        const prazna: StavkaSpojena = {
          mesecniIznosPara: null,
          racunPrimaoca: null,
          pozivNaBroj: null,
          trebaRucnuProveru: false,
          izUploadaId: null,
        };
        return [s.vrsta, prazna];
      }
      return [s.vrsta, { ...pobednik.parsedResult.stavke[s.vrsta], izUploadaId: pobednik.id }];
    }),
  ) as Record<VrstaStavke, StavkaSpojena>;

  const faleGrupe: ("porez" | "doprinosi")[] = [];
  if (!jeStavkaPotpuna(stavke.porez)) faleGrupe.push("porez");
  if (!jeStavkaPotpuna(stavke.pio) || !jeStavkaPotpuna(stavke.zdravstveno) || !jeStavkaPotpuna(stavke.nezaposlenost)) {
    faleGrupe.push("doprinosi");
  }

  // Tačka H: SA JEDNIM dokumentom ponašanje mora biti identično današnjem - a danas nepročitana godina
  // blokira čuvanje (jePregledPotpun, "Sve je tačno" se ne nudi). "godina" iznad UVEK ima vrednost (cilj
  // godina, odluka B - tekuća kao fallback) radi grupisanja/prikaza, ali to NIJE isto što i "stvarno
  // pročitana" - zato svePotpuno traži da je BAR JEDAN uključeni upload stvarno pročitao godinu (odluka
  // B izričito dozvoljava da samo JEDAN od dva ima pročitanu godinu - to se NE tretira kao nedostatak).
  const godinaPotvrdjena = ukljuceniDesc.some((u) => u.parsedResult.godina !== null);
  const svePotpuno = godinaPotvrdjena && STAVKE_RESENJA.every((s) => jeStavkaPotpuna(stavke[s.vrsta]));
  const pibPotvrdjen = ukljuceniDesc.length > 0 && ukljuceniDesc.every((u) => u.parsedResult.pib !== null);

  return {
    godina,
    stavke,
    uploadi: ukljuceniDesc.map((u) => ({ id: u.id, fileName: u.fileName })),
    faleGrupe,
    svePotpuno,
    pibPotvrdjen,
    spremnoZaCuvanje: svePotpuno && pibPotvrdjen,
    stanjePrikaza: odrediStanjePrikaza(stavke, svePotpuno),
  };
}

// Zatvara (status "zatvoreno", parsedResult null) i briše fajl svakog uploada koji NIJE deo spojenog
// rezultata - redovi druge godine (odluka B) i stariji redovi potpuno pokriveni novijim (odluka C).
// NAMERNO se poziva SAMO pri stvarnom ČUVANJU (potvrdiProcitanoResenje / /porez/unos akcija), NE pri
// svakom čitanju/prikazu: zatvaranje menja status "procitano" u "zatvoreno", a dnevni limit čitanja
// (resenje-citanje-db.ts, NAJVISE_CITANJA_DNEVNO) broji TAČNO status "procitano" - da se zatvaranje
// pokreće na svaki prikaz ekrana, limit bi se nenamerno pražnjeno (van ovog koraka, zadatak: "ne diraj
// dnevno ograničenje"). Bez poruke korisniku (zadatak) - radi se tiho.
async function zatvoriSuvisneUploade(uploadi: { id: string; storageKey: string }[]): Promise<void> {
  if (uploadi.length === 0) return;
  await Promise.all(uploadi.map((u) => fileStorage.delete(u.storageKey)));
  await prisma.taxDocumentUpload.updateMany({
    where: { id: { in: uploadi.map((u) => u.id) } },
    data: { status: "zatvoreno", parsedResult: Prisma.DbNull },
  });
}

// Čita SVE nepotvrđene ("procitano") uploade firme i IZRAČUNA (bez upisa u bazu) spojeno stanje +
// listu suvišnih (druga godina / potpuno pokriveni stariji) - upis (zatvaranje suvišnih) radi pozivalac,
// SAMO pri čuvanju (vidi zatvoriSuvisneUploade). null kad firma nema NIJEDAN nepotvrđen pročitan upload.
async function izracunajSpajanjeZaFirmu(
  biznis: { id: string },
): Promise<{ spojeno: SpojenoStanje; zaZatvaranje: UploadZaSpajanje[] } | null> {
  const redovi = await prisma.taxDocumentUpload.findMany({
    where: { businessId: biznis.id, status: "procitano" },
    orderBy: { createdAt: "desc" },
  });
  const uploadiDesc: UploadZaSpajanje[] = redovi
    .filter((u) => u.parsedResult !== null)
    .map((u) => ({
      id: u.id,
      fileName: u.fileName,
      storageKey: u.storageKey,
      createdAt: u.createdAt,
      parsedResult: u.parsedResult as unknown as ProcitanoResenje,
    }));
  if (uploadiDesc.length === 0) return null;

  const { godina, pobednici, ukljuceniDesc, zaZatvaranje } = izracunajSpajanje(uploadiDesc);
  return { spojeno: sastaviSpojenoStanje(godina, pobednici, ukljuceniDesc), zaZatvaranje };
}

// Glavna funkcija spajanja (zadatak, odluka A) - ugovor za ekran (Korak 10e-7d) i direktno testiranje.
// Čisto računanje, BEZ upisa u bazu (vidi zatvoriSuvisneUploade/izracunajSpajanjeZaFirmu iznad).
export async function spojiNepotvrdjeneUploade(biznis: { id: string }): Promise<SpojenoStanje | null> {
  const rezultat = await izracunajSpajanjeZaFirmu(biznis);
  return rezultat?.spojeno ?? null;
}

type SpojenoZaUpload = {
  upload: { id: string; fileName: string };
  spojeno: SpojenoStanje;
  biznis: { id: string; pib: string };
  zaZatvaranje: UploadZaSpajanje[];
};

// Deljeni ulaz za "Sve je tačno, sačuvaj", /porez/unos (predpopuna i čuvanje) i sastaviPregled/
// ucitajStanjeDodajResenje ispod - klijent šalje SAMO id JEDNOG (najnovijeg) uploada (zadatak tačka F:
// "iz klijenta se ne uzima ništa osim id-a najnovijeg uploada, uz proveru vlasništva"), server sam
// pronađe i spoji ostatak. Najnoviji upload NIKAD ne može biti zatvoren kao "suvišan" u spajanju iznad
// (uvek pobeđuje svaku stavku koju njegova grupa pokriva, pošto se nadmetanje gleda od najnovijeg ka
// najstarijem) - zato je bezbedno koristiti njegov fileName kao predstavnika celine (zadatak tačka H).
// Korak 10e-9: jezgro PO FIRMI (deljeno sa prijemom mejla) - prima biznis koji pozivalac VEĆ ima
// (mejl ruta ga mora pročitati i ranije, da proveri pošiljaoca), ne traži ga ponovo. nadjiSpojenoZaUpload
// ispod je tanak omotač preko ULOGOVANOG korisnika, ponašanje nepromenjeno (isti testovi).
export async function nadjiSpojenoZaUploadZaFirmu(
  biznis: { id: string; pib: string },
  uploadId: string,
): Promise<SpojenoZaUpload | null> {
  const upload = await nadjiNepotvrdjenUploadZaFirmu(biznis.id, uploadId);
  if (!upload) return null;
  const rezultat = await izracunajSpajanjeZaFirmu(biznis);
  if (!rezultat) return null; // ne treba da se desi - upload je upravo pronađen kao "procitano"
  return {
    upload: { id: upload.id, fileName: upload.fileName },
    spojeno: rezultat.spojeno,
    biznis: { id: biznis.id, pib: biznis.pib },
    zaZatvaranje: rezultat.zaZatvaranje,
  };
}

export async function nadjiSpojenoZaUpload(userId: string, uploadId: string): Promise<SpojenoZaUpload | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return nadjiSpojenoZaUploadZaFirmu(biznis, uploadId);
}

// Zajednički završni korak ČUVANJA (potvrdiProcitanoResenje i /porez/unos akcija) - zatvara SVE
// uključene uploade kao potvrđene I sve suvišne (druga godina/stariji pokriveni) kao zatvorene, u ISTOM
// trenutku kad se spajanje stvarno "koristi" (zadatak tačka F, "gde je moguće").
export async function zatvoriSpojenoPoCuvanju(rezultat: SpojenoZaUpload, decisionId: string): Promise<void> {
  await povezujUploadeSaOdlukom(rezultat.spojeno.uploadi.map((u) => u.id), decisionId);
  await zatvoriSuvisneUploade(rezultat.zaZatvaranje);
}

// Pretvara SpojenoStanje u PregledZaPotvrdu - OBLIK koji ekran (DodajResenjeForm.tsx) već crta,
// nepromenjen u kodu izgleda (zadatak tačka H). parsedResult.pib je PIB firme SAMO kad je spojeno PIB
// potvrđen (inače null) - vrstaDokumenta je "oba" kao bezopasan predstavnik spojenog stanja (ekran ovo
// polje ne čita, samo postoji da tip ProcitanoResenje odgovara).
// Izvezeno (Korak 10e-7d popravka) - direktno testirano u resenje-potvrda-db.test.ts (provera da dugme
// "Sve je tačno, sačuvaj" i značka "Sve provere prošle" NIKAD ne mogu da se razdvoje - oba čitaju TAČNO
// ovo polje, pregled.svePotpuno, videti izveštaj).
export function pregledOdSpojenog(rezultat: SpojenoZaUpload): PregledZaPotvrdu {
  const { upload, spojeno, biznis } = rezultat;
  const stavke = Object.fromEntries(
    STAVKE_RESENJA.map((s) => {
      const spojena = spojeno.stavke[s.vrsta];
      const stavka: StavkaCitanja = {
        mesecniIznosPara: spojena.mesecniIznosPara,
        racunPrimaoca: spojena.racunPrimaoca,
        pozivNaBroj: spojena.pozivNaBroj,
        trebaRucnuProveru: spojena.trebaRucnuProveru,
      };
      return [s.vrsta, stavka];
    }),
  ) as Record<VrstaStavke, StavkaCitanja>;
  return {
    uploadId: upload.id,
    fileName: upload.fileName,
    uploadi: spojeno.uploadi,
    stanjePrikaza: spojeno.stanjePrikaza,
    parsedResult: {
      godina: spojeno.godina,
      pib: spojeno.pibPotvrdjen ? biznis.pib : null,
      vrstaDokumenta: "oba",
      stavke,
    },
    svePotpuno: spojeno.spremnoZaCuvanje,
    vecPostojiZaGodinu: false, // postavlja pozivalac ispod (treba businessId, ovde ga nema smisla duplirati)
    jeNovijaGodina: false, // postavlja pozivalac ispod, isti razlog kao vecPostojiZaGodinu
  };
}

// Gradi pregled za TAČNO ODREĐEN upload (poznat id) - koristi otpremiIProcitajResenje(ZaFirmu) odmah
// posle uspešnog čitanja (resenje-citanje-db.ts), da klijent/mejl pozivalac dobije ekran provere BEZ
// čekanja na osvežavanje. sastaviPregled ispod je tanak omotač preko ULOGOVANOG korisnika (Korak 10e-9).
export async function sastaviPregledZaFirmu(
  biznis: { id: string; pib: string },
  uploadId: string,
): Promise<PregledZaPotvrdu | null> {
  const rezultat = await nadjiSpojenoZaUploadZaFirmu(biznis, uploadId);
  if (!rezultat) return null;
  const pregled = pregledOdSpojenog(rezultat);
  const najnovijaGodina = await najnovijaGodinaZaFirmu(biznis.id);
  return {
    ...pregled,
    vecPostojiZaGodinu: await vecPostojiResenjeZaGodinu(biznis.id, rezultat.spojeno.godina),
    jeNovijaGodina: jePrikaziPorNov(rezultat.spojeno.godina, najnovijaGodina),
  };
}

export async function sastaviPregled(userId: string, uploadId: string): Promise<PregledZaPotvrdu | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return sastaviPregledZaFirmu(biznis, uploadId);
}

export type StanjeDodajResenje =
  | { tip: "provera"; pregled: PregledZaPotvrdu }
  | { tip: "pogresna_firma"; uploadId: string; pibNaResenju: string; pibFirme: string };

// Za SSR (page.tsx) - poslednji upload firme ulogovanog korisnika koji JOŠ NIJE zatvoren (ni potvrđen,
// ni "učitaj drugo rešenje" posle pogrešne firme). Zadatak 10e-3: "Ako korisnik osveži stranicu, ekran
// provere se ponovo prikazuje..."; 10e-4: isto važi za Rez5 ("se vidi i posle osvežavanja stranice").
// Korak 10e-7c, odluka G: ako je NAJNOVIJI upload "pogresna_firma", Rez5 se prikazuje BEZ obzira na to
// da li postoji stariji valjan ("procitano") upload ispod njega - taj stariji ostaje netaknut (spajanje
// se ne pokreće dok se Rez5 ne zatvori, "Učitaj drugo rešenje").
export async function ucitajStanjeDodajResenje(userId: string): Promise<StanjeDodajResenje | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;

  const najnoviji = await prisma.taxDocumentUpload.findFirst({
    where: { businessId: biznis.id, status: { in: ["procitano", "pogresna_firma"] } },
    orderBy: { createdAt: "desc" },
  });
  if (!najnoviji) return null;

  if (najnoviji.status === "pogresna_firma") {
    if (!najnoviji.pibNaResenju || !najnoviji.pibFirme) return null; // ne treba da se desi
    return { tip: "pogresna_firma", uploadId: najnoviji.id, pibNaResenju: najnoviji.pibNaResenju, pibFirme: najnoviji.pibFirme };
  }

  const rezultat = await nadjiSpojenoZaUpload(userId, najnoviji.id);
  if (!rezultat) return null; // ne treba da se desi (najnoviji je upravo nađen kao "procitano")
  const pregled = pregledOdSpojenog(rezultat);
  const najnovijaGodina = await najnovijaGodinaZaFirmu(biznis.id);
  return {
    tip: "provera",
    pregled: {
      ...pregled,
      vecPostojiZaGodinu: await vecPostojiResenjeZaGodinu(biznis.id, rezultat.spojeno.godina),
      jeNovijaGodina: jePrikaziPorNov(rezultat.spojeno.godina, najnovijaGodina),
    },
  };
}

// Za "Ispravi iznose" (/porez/unos?uploadId=...) - PRONAĐI i PROVERI vlasništvo PRE upotrebe (zadatak:
// "u URL sme najviše sam id uploada, uz proveru vlasništva"). Vraća null i za tuđi i za nepostojeći i za
// već potvrđen/zatvoren upload - pozivalac tad tiho prelazi na uobičajen tok (bez uploada). NEMA ovog
// puta za "pogresna_firma" (Rez5 nema vezu ka /porez/unos, samo "Učitaj drugo rešenje"/"Proveri podatke
// firme") - status mora biti TAČNO "procitano".
// Korak 10e-9: jezgro PO FIRMI (deljeno sa prijemom mejla, koji nema userId) - nadjiNepotvrdjenUpload
// ispod je tanak omotač preko ULOGOVANOG korisnika.
export async function nadjiNepotvrdjenUploadZaFirmu(businessId: string, uploadId: string) {
  return prisma.taxDocumentUpload.findFirst({
    where: { id: uploadId, businessId, status: "procitano" },
  });
}

export async function nadjiNepotvrdjenUpload(userId: string, uploadId: string) {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  return nadjiNepotvrdjenUploadZaFirmu(biznis.id, uploadId);
}

// Deli ih "Sve je tačno, sačuvaj" (odmah ispod) i /porez/unos/actions.ts (posle ručne ispravke) - zatvara
// (status "potvrdjeno", parsedResult null) SVE uključene uploade (Korak 10e-7c, odluka F - ceo spojeni
// skup, ne samo onaj čiji je id poslat sa klijenta) i POVEZUJE ih sa odlukom koju su upravo potvrdili
// (Korak 10e-8). parsedResult se BRIŠE (SQL NULL, ne JSON "null") - vrednosti su već upisane u
// TaxDecision/TaxObligation, nema razloga da se čuva duplikat pročitanih podataka (PIB, iznosi, računi)
// duže nego što treba - odluka samostalno doneta, javljeno u izveštaju. Originalni FAJL se od Koraka
// 10e-8 NE briše (ranije se brisao ovde) - "Pogledaj" ga otvara (zadatak tačka 1).
//
// Pravilo "samo najnoviji potvrđeni dokument po firmi, godini i vrsti" (zadatak tačka 1): decisionId već
// jednoznačno određuje (businessId, godina) - TaxDecision.@@unique([businessId, year]). Zato je dovoljno
// da se za SVAKU vrstu dokumenta koju NOVI (upravo potvrđeni) skup pokriva, obriše (fajl + red) SVAKI
// stari "potvrdjeno" red ISTE (decisionId, vrstaDokumenta) kombinacije koji NIJE u novom skupu.
export async function povezujUploadeSaOdlukom(uploadIdovi: string[], decisionId: string): Promise<void> {
  if (uploadIdovi.length === 0) return;
  const uploadi = await prisma.taxDocumentUpload.findMany({
    where: { id: { in: uploadIdovi } },
    select: { id: true, parsedResult: true },
  });
  const vrstaPoUploadu = new Map(
    uploadi.map((u) => [u.id, (u.parsedResult as unknown as ProcitanoResenje | null)?.vrstaDokumenta ?? null]),
  );
  const sveVrste = [...new Set([...vrstaPoUploadu.values()].filter((v): v is NonNullable<typeof v> => v !== null))];

  if (sveVrste.length > 0) {
    const stari = await prisma.taxDocumentUpload.findMany({
      where: { decisionId, status: "potvrdjeno", vrstaDokumenta: { in: sveVrste }, id: { notIn: uploadIdovi } },
      select: { id: true, storageKey: true },
    });
    if (stari.length > 0) {
      await Promise.all(stari.map((u) => fileStorage.delete(u.storageKey)));
      await prisma.taxDocumentUpload.deleteMany({ where: { id: { in: stari.map((u) => u.id) } } });
    }
  }

  await Promise.all(
    uploadIdovi.map((id) =>
      prisma.taxDocumentUpload.update({
        where: { id },
        data: {
          status: "potvrdjeno",
          parsedResult: Prisma.DbNull,
          decisionId,
          vrstaDokumenta: vrstaPoUploadu.get(id) ?? null,
          potvrdjenoDatum: new Date(),
        },
      }),
    ),
  );
}

// Dokument za zaštićenu rutu (/api/porez/dokumenti/[id]) - SAMO status "potvrdjeno" (nepotvrđeni/zatvoreni
// uploadi se ne serviraju preko ove rute - oni ili čekaju potvrdu ili su obrisani) i SAMO firma
// prijavljenog korisnika (vlasništvo preko businessId, ne preko id-a sa klijenta). null za tuđ, nepostojeći
// ili nepotvrđen upload (ruta to pretvara u 404).
export async function nadjiPotvrdjenDokument(
  userId: string,
  uploadId: string,
): Promise<{ storageKey: string; fileName: string; mimeType: string } | null> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return null;
  const upload = await prisma.taxDocumentUpload.findFirst({
    where: { id: uploadId, businessId: biznis.id, status: "potvrdjeno" },
    select: { storageKey: true, fileName: true, mimeType: true },
  });
  return upload;
}

export type PotvrdiRezultat = SacuvajRucniUnosRezultat;

// "Sve je tačno, sačuvaj" (Rez4c) - NE prima vrednosti sa klijenta, server SAM spoji redove iz baze
// (zadatak tačka F). Odbrambeno PONOVO provera potpunost I PIB (zadatak 10e-3 tačka 2 / 10e-4 tačka 2 -
// UI sakriva dugme kad nešto nedostaje, ali se to NIKAD ne veruje "na reč" ovde).
export async function potvrdiProcitanoResenje(userId: string, uploadId: string): Promise<PotvrdiRezultat> {
  const rezultat = await nadjiSpojenoZaUpload(userId, uploadId);
  if (!rezultat) {
    return { ok: false, razlog: "Rešenje nije pronađeno ili je već potvrđeno." };
  }
  const { spojeno, upload, biznis } = rezultat;
  if (!spojeno.spremnoZaCuvanje) {
    return { ok: false, razlog: "Neka polja nisu pročitana - ispravi ih pre čuvanja." };
  }

  const iznosi = {} as IznosiPoVrsti;
  const kontakt = {} as KontaktPoVrsti;
  for (const s of STAVKE_RESENJA) {
    const stavka = spojeno.stavke[s.vrsta];
    iznosi[s.vrsta] = stavka.mesecniIznosPara as number;
    kontakt[s.vrsta] = { racun: stavka.racunPrimaoca, poziv: stavka.pozivNaBroj };
  }

  // spremnoZaCuvanje===true garantuje pibPotvrdjen===true (vidi sastaviSpojenoStanje) - biznis.pib je
  // zato tačan izvor PIB-a za TaxDecision, isto kao i pre ovog koraka (jednog uploada).
  const sacuvanoRezultat = await sacuvajRucniUnosPoreza(userId, spojeno.godina, iznosi, kontakt, {
    pib: biznis.pib,
    fileName: upload.fileName,
    source: "procitano",
  });
  if (!sacuvanoRezultat.ok) return sacuvanoRezultat;

  await zatvoriSpojenoPoCuvanju(rezultat, sacuvanoRezultat.decisionId);
  return sacuvanoRezultat;
}

// "Učitaj drugo rešenje" (Rez5, Korak 10e-4 tačka 3) - fajl i pročitane vrednosti su VEĆ obrisani u
// trenutku otkrivanja neslaganja (resenje-citanje-db.ts); ovo samo zatvara red (status "zatvoreno") da
// se Rez5 više ne prikazuje posle osvežavanja, i vraća korisnika na praznu zonu za prevlačenje (Rez2).
export async function zatvoriPogresnuFirmu(userId: string, uploadId: string): Promise<void> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return;
  await prisma.taxDocumentUpload.updateMany({
    where: { id: uploadId, businessId: biznis.id, status: "pogresna_firma" },
    data: { status: "zatvoreno" },
  });
}
