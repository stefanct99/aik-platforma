import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { formatNovacPuno } from "@/lib/money";
import { getTrenutnoResenje } from "@/lib/porez-resenje-db";
import { STAVKE_RESENJA, type VrstaStavke } from "@/lib/porez-resenje";
import { formatirajRacunPrimaoca } from "@/lib/racun-primaoca";
import { nadjiSpojenoZaUpload } from "@/lib/resenje-potvrda-db";
import { UnosIznosaForma } from "./UnosIznosaForma";

export const instant = false;

// Korak 10e-3 ("Ispravi iznose", Rez4c): ?uploadId=... prepunjava formu pročitanim (ali ne nužno
// potpunim) vrednostima ulogovanog korisnika, UMESTO postojećeg rešenja za tekuću godinu. Vlasništvo se
// provera u nadjiNepotvrdjenUpload (zadatak: "u URL sme najviše sam id uploada, uz proveru vlasništva") -
// tuđi/nepostojeći/već potvrđen id se TIHO zanemaruje (ne postoji frejm za grešku ovde), forma se tad
// ponaša kao i do sada (tekuća godina, postojeće rešenje ako ga ima).
export default async function UnosIznosaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const uploadIdSirov = (await searchParams).uploadId;
  const uploadId = typeof uploadIdSirov === "string" ? uploadIdSirov : null;
  // Korak 10e-7c: server sam spoji eventualno VIŠE nepotvrđenih uploada (porez + doprinosi otpremljeni
  // zasebno) - klijent šalje samo id uploada, isto ponašanje kao i do sada za jedan dokument.
  const rezultat = uploadId ? await nadjiSpojenoZaUpload(session.user.id, uploadId) : null;
  const spojeno = rezultat?.spojeno ?? null;

  // Godina pročitanog (spojenog) rešenja se koristi kao godina rešenja (zadatak tačka 6) - ako nije
  // pročitana, nema polja za godinu u ovoj formi (frejm Rez6b/UnosIznosaForma ga nema), zato se koristi
  // tekuća godina kao razuman podrazumevan izbor (navedeno u izveštaju - ograničenje, ne nešto frejm
  // pokazuje).
  const godina = spojeno?.godina ?? new Date().getFullYear();
  const postojece = spojeno ? null : await getTrenutnoResenje(session.user.id, godina);

  // Popunjeno polje prikazuje srpski zapis (mobilna popravka: "4.950,00", ne "4950.00") - isti
  // formatter kao svuda u aplikaciji. parsirajIznosRucnogUnosa (porez-resenje.ts) sad ume da pročita
  // ovaj format nazad (hiljadarska tačka + decimalni zarez).
  const vrednosti = {} as Record<VrstaStavke, string>;
  // Korak 10c-1: račun primaoca se prikazuje sa crticama (formatirajRacunPrimaoca), poziv na broj tačno
  // kako je sačuvan (ništa se ne reformatira - zadatak ne traži poseban format za poziv).
  const racuni = {} as Record<VrstaStavke, string>;
  const pozivi = {} as Record<VrstaStavke, string>;
  for (const stavka of STAVKE_RESENJA) {
    if (spojeno) {
      const s = spojeno.stavke[stavka.vrsta];
      vrednosti[stavka.vrsta] = s.mesecniIznosPara !== null
        ? formatNovacPuno(s.mesecniIznosPara, "RSD").replace(" din", "")
        : "";
      racuni[stavka.vrsta] = s.racunPrimaoca ? formatirajRacunPrimaoca(s.racunPrimaoca) : "";
      pozivi[stavka.vrsta] = s.pozivNaBroj ?? "";
    } else {
      vrednosti[stavka.vrsta] = postojece
        ? formatNovacPuno(postojece.iznosi[stavka.vrsta], "RSD").replace(" din", "")
        : "";
      racuni[stavka.vrsta] = postojece
        ? formatirajRacunPrimaoca(postojece.kontakt[stavka.vrsta].racun ?? "")
        : "";
      pozivi[stavka.vrsta] = postojece ? (postojece.kontakt[stavka.vrsta].poziv ?? "") : "";
    }
  }

  return (
    <UnosIznosaForma initial={{ vrednosti, racuni, pozivi, uploadId: rezultat ? uploadId : null }} />
  );
}
