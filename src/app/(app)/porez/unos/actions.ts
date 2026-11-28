"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { parsirajIznosRucnogUnosa, STAVKE_RESENJA } from "@/lib/porez-resenje";
import { sacuvajRucniUnosPoreza, type IznosiPoVrsti } from "@/lib/porez-resenje-db";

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

  for (const stavka of STAVKE_RESENJA) {
    const sirovo = String(formData.get(stavka.vrsta) ?? "");
    values[stavka.vrsta] = sirovo;
    const rezultat = parsirajIznosRucnogUnosa(sirovo);
    if (!rezultat.ok) {
      greske[stavka.vrsta] = rezultat.greska;
    } else {
      iznosi[stavka.vrsta] = rezultat.iznosPara;
    }
  }

  if (Object.keys(greske).length > 0) {
    return { greske, values };
  }

  const godina = new Date().getFullYear();
  const rezultat = await sacuvajRucniUnosPoreza(korisnik.id, godina, iznosi);
  if (!rezultat.ok) {
    return { greske: { _opste: rezultat.razlog }, values };
  }

  revalidatePath("/porez");
  redirect("/porez");
}
