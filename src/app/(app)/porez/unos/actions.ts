"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { STAVKE_RESENJA } from "@/lib/porez-resenje";
import { najnovijaGodinaZaKorisnika, sacuvajRucniUnosPoreza } from "@/lib/porez-resenje-db";
import { jePrikaziPorNov } from "@/lib/porez-novo-resenje";
import { sacuvajNacrtNovogResenja } from "@/lib/porez-novo-resenje-db";
import { imePoljaRacuna, imePoljaPoziva, validirajUnosIznosa } from "@/lib/porez-unos-validacija";
import { nadjiSpojenoZaUpload, zatvoriSpojenoPoCuvanju } from "@/lib/resenje-potvrda-db";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

export type UnosIznosaStanje = {
  greske: Partial<Record<string, string>>;
  values: Record<string, string>;
};

// Ručni unos rešenja (Korak 10b-1, frejm Rez6b) - isti obrazac kao onboarding saveStep1Action: greška +
// unete vrednosti se vraćaju zajedno (korisnik ne mora ponovo da kuca), redirect na uspeh.
export async function sacuvajRucniUnosPoreskogResenjaAction(
  _prethodnoStanje: UnosIznosaStanje,
  formData: FormData,
): Promise<UnosIznosaStanje> {
  const korisnik = await trenutniKorisnik();

  const values: Record<string, string> = {};
  for (const stavka of STAVKE_RESENJA) {
    values[stavka.vrsta] = String(formData.get(stavka.vrsta) ?? "");
    values[imePoljaRacuna(stavka.vrsta)] = String(formData.get(imePoljaRacuna(stavka.vrsta)) ?? "");
    values[imePoljaPoziva(stavka.vrsta)] = String(formData.get(imePoljaPoziva(stavka.vrsta)) ?? "");
  }

  // Korak 10e-12: ista validacija je sada deljena sa "Primeni nove iznose" (PorNov, nacrt iz kolačića) -
  // videti porez-unos-validacija.ts.
  const validacija = validirajUnosIznosa(values);
  if (!validacija.ok) {
    return { greske: validacija.greske, values };
  }
  const { iznosi, kontakt } = validacija;

  // Korak 10e-3 ("Ispravi iznose", Rez4c): id uploada se PONOVO provera ovde (nikad se ne veruje
  // vrednosti iz skrivenog polja bez provere vlasništva/statusa) - ako je ispravan, godina/pib/fileName
  // dolaze iz STVARNO pročitanog (spojenog, Korak 10e-7c) rešenja, ne iz tekuće godine/null
  // (podrazumevano ponašanje ručnog unosa). Server sam spoji ostatak - klijent šalje samo id uploada.
  const uploadIdSirov = String(formData.get("uploadId") ?? "").trim();
  const spojeno = uploadIdSirov ? await nadjiSpojenoZaUpload(korisnik.id, uploadIdSirov) : null;

  const godina = spojeno?.spojeno.godina ?? new Date().getFullYear();

  // Korak 10e-12 (PorNov): ciljna godina NOVIJA od najnovije već sačuvane - ništa se još ne čuva, prvo
  // ekran poređenja (/porez/novo-resenje). Isto važi za "ispravi iznose" preko uploadId-a i za potpuno
  // ručni unos bez ikakvog uploada (zadatak: "i ekran provere i ručni unos treba da ga koriste").
  const najnovijaGodina = await najnovijaGodinaZaKorisnika(korisnik.id);
  if (jePrikaziPorNov(godina, najnovijaGodina)) {
    await sacuvajNacrtNovogResenja({ godina, values, uploadId: spojeno ? uploadIdSirov : null });
    redirect("/porez/novo-resenje");
  }

  const rezultat = await sacuvajRucniUnosPoreza(
    korisnik.id,
    godina,
    iznosi,
    kontakt,
    spojeno
      ? {
          pib: spojeno.spojeno.pibPotvrdjen ? spojeno.biznis.pib : null,
          fileName: spojeno.upload.fileName,
          source: "procitano",
        }
      : undefined,
  );
  if (!rezultat.ok) {
    return { greske: { _opste: rezultat.razlog }, values };
  }

  if (spojeno) {
    // Ispravka vrednosti u formi je i dalje korisnikov RUČNI unos (iznosi/kontakt iznad), ali se uvek
    // čuva kao JEDNA celina za ciljnu godinu - zato se zatvaraju SVI uključeni uploadi (Korak 10e-7c,
    // odluka F), ne samo onaj čiji je id bio u URL-u, kao i svi suvišni (druga godina/stariji pokriveni).
    // Korak 10e-8: originalni fajlovi se povezuju sa odlukom (decisionId), ne brišu.
    await zatvoriSpojenoPoCuvanju(spojeno, rezultat.decisionId);
  }

  revalidatePath("/porez");
  // Korak 10e-11: PRVO rešenje firme vodi na ekran "Sve je podešeno" (PorOk) - isto pravilo kao
  // /porez/dodaj-resenje (actions.ts), ovde pokriva i "ispravi iznose" posle čitanja i potpuno ručni unos.
  redirect(rezultat.jePrvoResenje ? "/porez/podeseno" : "/porez");
}
