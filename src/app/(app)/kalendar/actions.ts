// Kalendar (Korak 10f-3) - "Označi kao plaćeno" za državu (ceo mesec odjednom). ISTA logika/upsert kao
// /porez/placanje/[mesec]/actions.ts (oznaciMesecPlacenim je u istom fajlu/istoj logici kao
// oznaciStavkuPlacenom - porez-placanje-db.ts), samo za svih 4 stavke u jednoj transakciji - ne pravi
// drugi put beleženja plaćanja (zadatak).
"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { oznaciMesecPlacenim } from "@/lib/porez-placanje-db";
import { kreirajMojDogadjaj, izmeniMojDogadjaj, obrisiMojDogadjaj } from "@/lib/kalendar-db";
import { sacuvajPodsetnikeKalendara, type PodsetniciKalendara } from "@/lib/notification-settings";
import { parseDatumSrpski, pocetakDanaUtc } from "@/lib/datum";
import { danKljuc, validirajNaslovDogadjaja, validirajNapomenuDogadjaja } from "@/lib/kalendar";
import type { Pogled, ListaFilter } from "./KalendarEkran";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// "mesec" je uvek "YYYY-MM" (isti oblik kao KalendarDogadjaj/PodaciMeseca ključ meseca i ruta
// /porez/placanje/[mesec]) - raščlanjen ovde, isti princip kao placanje/[mesec]/actions.ts.
function raščlani(mesec: string): { godina: number; mesecBroj: number } {
  return { godina: Number(mesec.slice(0, 4)), mesecBroj: Number(mesec.slice(5, 7)) };
}

// Dijalog "Označi kao plaćeno" (ispravka 10f-3b, Kl6/PhKl6) - sad MEĐUKORAK pre same radnje (ranije je
// dugme plaćalo direktno). "Plaćeni iznos" iz forme se NAMERNO ne čita - TaxPayment ne čuva iznos ni po
// stavci ni ukupno (videti schema.prisma), a ni postojeći /porez tok (oznaciStavkuPlacenom/markInvoicePaid)
// nigde ne prima/upisuje iznos - polje je u dijalogu čisto informativno/potvrdno (frejm ga traži), isto
// ponašanje kao da ga korisnik uopšte ne menja (prijavljeno u izveštaju, ne izmišlja se raspodela).
// Isti obrazac kao postojeći OznaciPlacenomDialog.tsx (fakture) - useActionState, parseDatumSrpski, greška
// u istom stilu. "Datum ne u budućnosti" NE postoji nigde u postojećem /porez toku da bi se "koristila"
// (ni oznaciStavkuPlacenom ni markInvoicePaid je nemaju) - dodato ovde iznova jer ga zadatak eksplicitno
// traži kao primer validacije, prijavljeno u izveštaju.
//
// ISPRAVKA (bug nađen tokom e2e testiranja ove runde): kad je dugme UNUTAR drawer-a/donjeg lista
// (zatvoriHref postoji), zatvaranje panela NE SME da se radi klijentskim router.push u useEffect-u koji
// reaguje na stanje.sacuvano - revalidatePath("/kalendar") ispod implicitno osvežava RSC stablo TRENUTNE
// rute (iste ?detalj=drzava) KAO DEO ODGOVORA same server akcije, pa roditelj (DetaljPoreza/PanelDetalja)
// ume da ukloni ceo dijalog iz stabla (detaljDrzave postaje null kad je mesec plaćen) PRE nego što klijentski
// efekat stigne da izvrši svoj router.push - navigacija se nikad ne desi, URL ostaje sa &detalj=drzava
// (dijalog i sadržaj panela i dalje vizuelno nestanu, pošto podaci postanu null - samo URL ne menja). Zato
// redirect() radi OVDE, kao deo same akcije (zvanično preporučen Next.js obrazac za navigaciju posle
// Server Action mutacije) - nema trke, nema klijentskog efekta koji treba da "stigne na vreme".
export type OznaciMesecPlacenimStanje = { greska: string | null; sacuvano: boolean };

export async function oznaciMesecPlacenimAction(
  mesec: string,
  zatvoriHref: string | undefined,
  _prethodnoStanje: OznaciMesecPlacenimStanje,
  formData: FormData,
): Promise<OznaciMesecPlacenimStanje> {
  const korisnik = await trenutniKorisnik();

  const datum = parseDatumSrpski(String(formData.get("datumPlacanja") || ""));
  if (!datum) return { greska: "Unesi ispravan datum u formatu dd.mm.gggg.", sacuvano: false };
  if (datum.getTime() > pocetakDanaUtc().getTime()) {
    return { greska: "Datum plaćanja ne može biti u budućnosti.", sacuvano: false };
  }

  const { godina, mesecBroj } = raščlani(mesec);
  const rezultat = await oznaciMesecPlacenim(korisnik.id, godina, mesecBroj, datum);
  if (!rezultat.ok) return { greska: rezultat.razlog, sacuvano: false };

  // revalidatePath je OVDE da i /porez i /porez/placanje/<mesec> (isti podaci, druga ruta) odmah
  // pokažu "Plaćeno" ako se korisnik tamo vrati, bez čekanja na njihov sopstveni revalidate.
  revalidatePath("/kalendar");
  revalidatePath("/porez");
  revalidatePath(`/porez/placanje/${mesec}`);

  // Dugme je unutar drawer-a/donjeg lista - zatvori panel OVDE (vidi napomenu iznad), ne na klijentu.
  if (zatvoriHref) redirect(zatvoriHref);

  // Dugme je u kartici dana/Listi (van panela) - nema navigacije, samo osveži stranicu na mestu
  // (router.refresh na pozivaocu, isti princip kao KarticaStavke u PlacanjeMeseca.tsx).
  return { greska: null, sacuvano: true };
}

// Panel "Podsetnici" (Korak 10f-4, ispravka) - "Sačuvaj" upisuje sva 4 prekidača u JEDNOM pozivu
// (sacuvajPodsetnikeKalendara - notification-settings.ts, jedan Prisma update, već atomičan). "Obaveštenje
// u aplikaciji" piše POSTOJEĆE polje rokoviPush (ista vrednost koju čita i Podešavanja › Obaveštenja),
// ostala tri su nova polja po ponudi (rokoviSedamDana/rokoviTriDana/rokoviNaDan, Korak 10f-4 migracija).
export type SacuvajPodsetnikeRezultat = { ok: true } | { ok: false; razlog: string };

export async function sacuvajPodsetnikeAction(vrednosti: PodsetniciKalendara): Promise<SacuvajPodsetnikeRezultat> {
  const korisnik = await trenutniKorisnik();
  try {
    await sacuvajPodsetnikeKalendara(korisnik.id, vrednosti);
  } catch {
    return { ok: false, razlog: "Čuvanje nije uspelo. Pokušaj ponovo." };
  }
  revalidatePath("/kalendar");
  revalidatePath("/podesavanja/obavestenja");
  return { ok: true };
}

// "Moj događaj" (Korak 10f-6, zadatak B/C) - panel Dodaj/Izmeni događaj (isti obrazac kao Podsetnici:
// PanelDetalja + URL), ali koristi useActionState + <form action> + redirect() OVDE (ne klijentski
// router.push u useEffect-u) - ISTI razlog kao oznaciMesecPlacenimAction iznad (bug iz 10f-3b): datum
// događaja se MOŽE promeniti pri izmeni, pa redirekcija mora da se računa OVDE, posle snimanja, iz
// SAČUVANOG datuma - ne iz nekog unapred poznatog zatvoriHref kao kod oznaciMesecPlacenimAction (tamo se
// mesec ne menja).
export type DogadjajFormStanje = { greska: string | null };

// Cilj redirekcije posle snimanja (zadatak: "panel se zatvara... na isti pogled i mesec, a kalendar
// prikazuje izabrani dan događaja") - "isti pogled" se ovde čita kao "isti REŽIM prikaza" (mesec/lista),
// "mesec" kao "mesec KOJI SADRŽI sačuvan događaj" (ne nužno mesec koji je bio otvoren PRE izmene datuma -
// zadatak inače ne bi imao smisla za događaj čiji se datum promeni). Odluka (nije izričito navedeno u
// zadatku): otvaranje iz pogleda "godina" (SAMO dugme u zaglavlju - prazno stanje meseca se ne prikazuje
// u Godini) se posle snimanja prebacuje na "mesec" (Godina nema "izabran dan" prikaz na koji bi se mogla
// vratiti), prijavljeno u izveštaju.
function hrefPoslePromeneDogadjaja(datum: Date, pogled: Pogled, filter: ListaFilter): string {
  const stvarniPogled = pogled === "godina" ? "mesec" : pogled;
  const mesec = `${datum.getFullYear()}-${String(datum.getMonth() + 1).padStart(2, "0")}`;
  const dodatno = stvarniPogled === "lista" ? `&filter=${filter}` : "";
  return `/kalendar?mesec=${mesec}&pogled=${stvarniPogled}${dodatno}&dan=${danKljuc(datum)}`;
}

function procitajPodatkeDogadjaja(formData: FormData): { greska: string | null; naslov?: string; datum?: Date; napomena?: string | null } {
  const naslov = String(formData.get("naslov") || "");
  const greskaNaslov = validirajNaslovDogadjaja(naslov);
  if (greskaNaslov) return { greska: greskaNaslov };

  const datum = parseDatumSrpski(String(formData.get("datum") || ""));
  if (!datum) return { greska: "Unesi ispravan datum u formatu dd.mm.gggg." };

  const napomena = String(formData.get("napomena") || "");
  const greskaNapomena = validirajNapomenuDogadjaja(napomena);
  if (greskaNapomena) return { greska: greskaNapomena };

  return { greska: null, naslov: naslov.trim(), datum, napomena: napomena.trim() || null };
}

export async function kreirajDogadjajAction(
  pogled: Pogled,
  filter: ListaFilter,
  _prethodnoStanje: DogadjajFormStanje,
  formData: FormData,
): Promise<DogadjajFormStanje> {
  const korisnik = await trenutniKorisnik();
  const podaci = procitajPodatkeDogadjaja(formData);
  if (podaci.greska) return { greska: podaci.greska };

  const rezultat = await kreirajMojDogadjaj(korisnik.id, {
    naslov: podaci.naslov!,
    datum: podaci.datum!,
    napomena: podaci.napomena ?? null,
  });
  if (!rezultat.ok) return { greska: rezultat.razlog };

  revalidatePath("/kalendar");
  redirect(hrefPoslePromeneDogadjaja(rezultat.datum, pogled, filter));
}

export async function izmeniDogadjajAction(
  id: string,
  pogled: Pogled,
  filter: ListaFilter,
  _prethodnoStanje: DogadjajFormStanje,
  formData: FormData,
): Promise<DogadjajFormStanje> {
  const korisnik = await trenutniKorisnik();
  const podaci = procitajPodatkeDogadjaja(formData);
  if (podaci.greska) return { greska: podaci.greska };

  const rezultat = await izmeniMojDogadjaj(korisnik.id, id, {
    naslov: podaci.naslov!,
    datum: podaci.datum!,
    napomena: podaci.napomena ?? null,
  });
  if (!rezultat.ok) return { greska: rezultat.razlog };

  revalidatePath("/kalendar");
  redirect(hrefPoslePromeneDogadjaja(rezultat.datum, pogled, filter));
}

// "Obriši događaj" (zadatak D) - DVA režima, isti princip kao oznaciMesecPlacenimAction: standalone dugme
// (kartica izabranog dana/Lista, van panela) nema zatvoriHref - ostaje na istom mesecu, ne navigira;
// link UNUTAR panela za izmenu (telefon, "Obriši događaj") MORA da zatvori panel server-side redirektom
// (isti razlog kao gore - panel je vezan za URL, ne za lokalno stanje).
export type ObrisiDogadjajStanje = { greska: string | null; obrisano: boolean };

export async function obrisiDogadjajAction(
  id: string,
  zatvoriHref: string | undefined,
  // useActionState pozicioni oblik (state, formData) - "formData" se ne koristi (forma nema polja, samo
  // dugme "Obriši").
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _prethodnoStanje: ObrisiDogadjajStanje,
): Promise<ObrisiDogadjajStanje> {
  const korisnik = await trenutniKorisnik();
  const rezultat = await obrisiMojDogadjaj(korisnik.id, id);
  if (!rezultat.ok) return { greska: rezultat.razlog, obrisano: false };

  revalidatePath("/kalendar");
  if (zatvoriHref) redirect(zatvoriHref);
  return { greska: null, obrisano: true };
}
