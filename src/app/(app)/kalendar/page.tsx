// Kalendar (Korak 10f-1, spec 7.11, Kl1/Kl3/Kl9) - server komponenta, čita mesec/pogled/filter iz URL-a
// (searchParams), ne iz klijentskog stanja - navigacija meseca/čipovi/prebacivanje Mesec|Lista su obični
// <Link>, isti princip kao ostatak aplikacije (DodajResenjeForm.tsx, PorezPregled.tsx). Nema "use client"
// komponente u ovom koraku (nema interakcije van navigacije - zadatak tačka 6).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { datumOdDanKljuca } from "@/lib/kalendar";
import {
  ucitajPodatkeMeseca,
  ucitajPodatkeGodine,
  ucitajListuDogadjaja,
  ucitajDetaljDrzave,
  ucitajDetaljFakture,
  ucitajDetaljMog,
} from "@/lib/kalendar-db";
import { getNotificationSettings } from "@/lib/notification-settings";
import { KalendarEkran, type Pogled, type ListaFilter } from "./KalendarEkran";

export const instant = false;

function parsirajMesec(mesecParam: string | undefined, danas: Date): { godina: number; mesecIndeks: number } {
  const poklapanje = mesecParam ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mesecParam) : null;
  if (!poklapanje) return { godina: danas.getFullYear(), mesecIndeks: danas.getMonth() };
  return { godina: Number(poklapanje[1]), mesecIndeks: Number(poklapanje[2]) - 1 };
}

function parsirajPogled(pogledParam: string | undefined): Pogled {
  return pogledParam === "lista" || pogledParam === "godina" ? pogledParam : "mesec";
}

// "godina" (Korak 10f-5, Kl8/PhKl8) - NEZAVISAN searchParam od "mesec" (ne dele vrednost - prelaz
// Mesec<->Godina ima sopstveno pravilo, videti KalendarDesktop.tsx/Segment), isti odbrambeni obrazac kao
// parsirajMesec (neispravan/nedostajuć param -> tekuća godina, tiho, bez rušenja stranice).
function parsirajGodinu(godinaParam: string | undefined, danas: Date): number {
  const poklapanje = godinaParam ? /^\d{4}$/.exec(godinaParam) : null;
  return poklapanje ? Number(godinaParam) : danas.getFullYear();
}

function parsirajListaFilter(filterParam: string | undefined): ListaFilter {
  return filterParam === "drzava" || filterParam === "fakture" || filterParam === "kasne" ? filterParam : "svi";
}

// "detalj" (ispravka 10f-2, Kl4/Kl5; Korak 10f-6 dodaje "moj-<id>") - "drzava", "faktura-<id>" ili
// "moj-<id>" (kljuc KalendarDogadjaj-a, ponovo iskorišćen). "ponavljajuca-<id>" NEMA definisan sadržaj
// panela u zadatku (videti izveštaj) - namerno se ovde ne parsira, pa takav URL (do kog se ionako ne
// dolazi klikom, dugme "Detalji" za ponavljajuću nema href) jednostavno ne otvara ništa.
type DetaljOtvoren = { tip: "drzava" } | { tip: "faktura"; invoiceId: string } | { tip: "moj"; id: string };

function parsirajDetalj(detaljParam: string | undefined): DetaljOtvoren | null {
  if (!detaljParam) return null;
  if (detaljParam === "drzava") return { tip: "drzava" };
  if (detaljParam.startsWith("faktura-")) return { tip: "faktura", invoiceId: detaljParam.slice("faktura-".length) };
  if (detaljParam.startsWith("moj-")) return { tip: "moj", id: detaljParam.slice("moj-".length) };
  return null;
}

export default async function KalendarPage({
  searchParams,
}: {
  searchParams: Promise<{
    mesec?: string;
    pogled?: string;
    filter?: string;
    dan?: string;
    detalj?: string;
    podsetnici?: string;
    godina?: string;
    noviDogadjaj?: string;
  }>;
}) {
  const { mesec, pogled, filter, dan, detalj, podsetnici, godina: godinaParam, noviDogadjaj } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const danas = new Date();
  const { godina, mesecIndeks } = parsirajMesec(mesec, danas);
  const pogledVrednost = parsirajPogled(pogled);
  const godinaPrikaza = parsirajGodinu(godinaParam, danas);

  // Izabrani dan (Kl2/PhKl2) važi SAMO ako je u TRENUTNO prikazanom mesecu - ako korisnik promeni mesec
  // dok je "dan" još u URL-u (stara veza, ručno menjan URL...), kartica dana se jednostavno ne prikazuje
  // (odbrambeno, isto pravilo kao ostali neispravni/zastareli searchParam-i na ovom ekranu).
  const danDatum = dan ? datumOdDanKljuca(dan) : null;
  const izabraniDan =
    danDatum && danDatum.getFullYear() === godina && danDatum.getMonth() === mesecIndeks ? danDatum : null;

  const detaljOtvoren = parsirajDetalj(detalj);
  // "podsetnici=1" (Korak 10f-4, Kl7/PhKl7) - nezavisan panel od "detalj" (ne zavisi od izabranog dana).
  const podsetniciOtvoreni = podsetnici === "1";
  // "noviDogadjaj=1" (Korak 10f-6) - isti princip kao "podsetnici=1" (nezavisan panel, ne zavisi od
  // izabranog dana - otvara se i iz zaglavlja i iz praznog stanja, nijedno ne zahteva izabran dan).
  const noviDogadjajOtvoren = noviDogadjaj === "1";

  // Lista (ispravka 10f-1) je nezavisna od "mesec" parametra (kasne fakture + narednih 60 dana) - čita se
  // samo kad JESTE prikazana (oba uređaja - Desktop/Telefon - su u DOM-u istovremeno, CSS bira koji se
  // vidi, pa oba traže ove podatke kad je pogled "lista"). Detalj (drawer/list, Kl4/Kl5) se čita samo kad
  // je i izabran dan I otvoren - sprečava upit uzalud na svakom učitavanju ekrana.
  const [podaci, podaciGodine, listaDogadjaji, detaljDrzave, detaljFakture, detaljMog, postavkeObavestenja] =
    await Promise.all([
      ucitajPodatkeMeseca(session.user.id, godina, mesecIndeks, danas),
      // Godina (Korak 10f-5) - čita se SAMO kad je i prikazana (isti princip kao Lista ispod - sprečava
      // upit uzalud kad je pogled "mesec"/"lista").
      pogledVrednost === "godina" ? ucitajPodatkeGodine(session.user.id, godinaPrikaza, danas) : Promise.resolve(null),
      pogledVrednost === "lista" ? ucitajListuDogadjaja(session.user.id, danas) : Promise.resolve([]),
      detaljOtvoren?.tip === "drzava" && izabraniDan
        ? ucitajDetaljDrzave(session.user.id, izabraniDan.getFullYear(), izabraniDan.getMonth())
        : Promise.resolve(null),
      detaljOtvoren?.tip === "faktura"
        ? ucitajDetaljFakture(session.user.id, detaljOtvoren.invoiceId, danas)
        : Promise.resolve(null),
      detaljOtvoren?.tip === "moj" ? ucitajDetaljMog(session.user.id, detaljOtvoren.id) : Promise.resolve(null),
      podsetniciOtvoreni ? getNotificationSettings(session.user.id) : Promise.resolve(null),
    ]);
  if (!podaci) redirect("/pocetna");

  return (
    <KalendarEkran
      podaci={podaci}
      podaciGodine={podaciGodine}
      godina={godinaPrikaza}
      danas={danas}
      pogled={pogledVrednost}
      listaFilter={parsirajListaFilter(filter)}
      listaDogadjaji={listaDogadjaji ?? []}
      izabraniDan={izabraniDan}
      detaljDrzave={detaljOtvoren?.tip === "drzava" ? detaljDrzave : null}
      detaljFakture={detaljOtvoren?.tip === "faktura" ? detaljFakture : null}
      detaljMog={detaljOtvoren?.tip === "moj" ? detaljMog : null}
      noviDogadjajOtvoren={noviDogadjajOtvoren}
      podsetnici={
        podsetniciOtvoreni
          ? {
              obavestenjeUAplikaciji: postavkeObavestenja!.rokoviPush,
              sedamDana: postavkeObavestenja!.rokoviSedamDana,
              triDana: postavkeObavestenja!.rokoviTriDana,
              naDan: postavkeObavestenja!.rokoviNaDan,
            }
          : null
      }
    />
  );
}
