"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { parsirajIznosRucnogUnosa, STAVKE_RESENJA } from "@/lib/porez-resenje";
import { sacuvajRucniUnosPoreza, type IznosiPoVrsti, type KontaktPoVrsti } from "@/lib/porez-resenje-db";
import { validirajPozivNaBroj, validirajRacunPrimaoca } from "@/lib/racun-primaoca";
import { nadjiNepotvrdjenUpload, oznaciUploadPotvrdjenim } from "@/lib/resenje-potvrda-db";
import type { ProcitanoResenje } from "@/lib/resenje-citanje";

// Korak 10c-1: nazivi polja u formi za račun primaoca/poziv na broj - "<vrsta>_racun"/"<vrsta>_poziv",
// pored postojećeg "<vrsta>" za iznos.
function imePoljaRacuna(vrsta: string) {
  return `${vrsta}_racun`;
}
function imePoljaPoziva(vrsta: string) {
  return `${vrsta}_poziv`;
}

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
  const greske: Record<string, string> = {};
  const iznosi = {} as IznosiPoVrsti;
  const kontakt = {} as KontaktPoVrsti;

  for (const stavka of STAVKE_RESENJA) {
    const sirovo = String(formData.get(stavka.vrsta) ?? "");
    values[stavka.vrsta] = sirovo;
    const rezultat = parsirajIznosRucnogUnosa(sirovo);
    if (!rezultat.ok) {
      greske[stavka.vrsta] = rezultat.greska;
    } else {
      iznosi[stavka.vrsta] = rezultat.iznosPara;
    }

    const sirovRacun = String(formData.get(imePoljaRacuna(stavka.vrsta)) ?? "");
    values[imePoljaRacuna(stavka.vrsta)] = sirovRacun;
    const racunRezultat = validirajRacunPrimaoca(sirovRacun);
    if (!racunRezultat.ok) {
      greske[imePoljaRacuna(stavka.vrsta)] = racunRezultat.greska;
    }

    const sirovPoziv = String(formData.get(imePoljaPoziva(stavka.vrsta)) ?? "");
    values[imePoljaPoziva(stavka.vrsta)] = sirovPoziv;
    const pozivRezultat = validirajPozivNaBroj(sirovPoziv);
    if (!pozivRezultat.ok) {
      greske[imePoljaPoziva(stavka.vrsta)] = pozivRezultat.greska;
    }

    kontakt[stavka.vrsta] = {
      racun: racunRezultat.ok ? racunRezultat.cifre || null : null,
      poziv: pozivRezultat.ok ? pozivRezultat.vrednost || null : null,
    };
  }

  if (Object.keys(greske).length > 0) {
    return { greske, values };
  }

  // Korak 10e-3 ("Ispravi iznose", Rez4c): id uploada se PONOVO provera ovde (nikad se ne veruje
  // vrednosti iz skrivenog polja bez provere vlasništva/statusa) - ako je ispravan, godina/pib/fileName
  // dolaze iz STVARNO pročitanog rešenja, ne iz tekuće godine/null (podrazumevano ponašanje ručnog unosa).
  const uploadIdSirov = String(formData.get("uploadId") ?? "").trim();
  const upload = uploadIdSirov ? await nadjiNepotvrdjenUpload(korisnik.id, uploadIdSirov) : null;
  const procitano = upload?.parsedResult as unknown as ProcitanoResenje | null;

  const godina = procitano?.godina ?? new Date().getFullYear();
  const rezultat = await sacuvajRucniUnosPoreza(
    korisnik.id,
    godina,
    iznosi,
    kontakt,
    upload ? { pib: procitano?.pib ?? null, fileName: upload.fileName, source: "procitano" } : undefined,
  );
  if (!rezultat.ok) {
    return { greske: { _opste: rezultat.razlog }, values };
  }

  if (upload) {
    await oznaciUploadPotvrdjenim(upload);
  }

  revalidatePath("/porez");
  redirect("/porez");
}
