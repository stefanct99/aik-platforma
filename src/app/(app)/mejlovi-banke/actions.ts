"use server";

// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - server akcije pozvane direktno iz
// klijentskih komponenti (isti princip kao posaljiFakturuAction u fakture/actions.ts - obične async
// funkcije, ne <form action>, pozivalac čita povratnu vrednost).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { azurirajIznosProdaje, oznaciMejlPoslatim } from "@/lib/bank-emails-odobri-db";
import {
  dopuniStaSamUradio,
  izgradiIstoriju,
  izracunajPrilozi,
  nazivFajlaPriloga,
  validirajIznosProdaje,
  validirajOdobrenje,
  type GreskeForme,
} from "@/lib/mejl-banke-odobri";
import { izracunajProdajuDeviza } from "@/lib/mejl-banke-dokumenti";
import { posaljiMejlBanci } from "@/lib/mail";

async function userIdIliNull(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export type PromeniIznosRezultat = { ok: true } | { ok: false; greska: string };

// "Promeni iznos" (Mb12) - validacija pa upis; klijent dalje sam preračunava procenat/"Ostaje" preko
// izracunajProdajuDeviza (čista funkcija, bezbedna i na klijentu) sa NOVIM iznosom iz ovog rezultata.
export async function promeniIznosProdajeAction(id: string, iznosProdaje: number): Promise<PromeniIznosRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, greska: "Nisi prijavljen." };

  const mejl = await ucitajDetaljMejla(userId, id);
  if (!mejl) return { ok: false, greska: "Mejl ne postoji." };
  if (mejl.amount == null) return { ok: false, greska: "Iznos priliva nije poznat." };

  const greska = validirajIznosProdaje(iznosProdaje, mejl.amount);
  if (greska) return { ok: false, greska };

  const rezultat = await azurirajIznosProdaje(userId, id, iznosProdaje);
  if (!rezultat.ok) return { ok: false, greska: "Mejl više ne čeka odobrenje." };
  return { ok: true };
}

export type OdobriISaljiRezultat = { ok: false; errors: GreskeForme } | { ok: false; opstaGreska: string };

// "Odobri i pošalji banci" (zadatak tačka 2) - uspeh NIKAD ne vraća vrednost (redirect() baca interni
// signal koji Next.js hvata), zato tip povratne vrednosti pokriva samo neuspeh. Idempotentnost: ako mejl
// VEĆ ima status "poslato_banci" (drugi klik, dupli zahtev), odmah preusmerava na /poslato bez ičega
// novog - ne vraća grešku niti ponovo validira formu.
export async function odobriISaljiAction(id: string, formData: FormData): Promise<OdobriISaljiRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, opstaGreska: "Nisi prijavljen." };

  const mejl = await ucitajDetaljMejla(userId, id);
  if (!mejl) return { ok: false, opstaGreska: "Mejl ne postoji." };

  if (mejl.status === "poslato_banci") redirect(`/mejlovi-banke/${id}/poslato`);
  if (mejl.status !== "ceka_odobrenje") return { ok: false, opstaGreska: "Ovaj mejl više ne čeka odobrenje." };

  const adresa = String(formData.get("adresa") ?? "");
  const naslov = String(formData.get("naslov") ?? "");
  const poruka = String(formData.get("poruka") ?? "");
  const kopijaMeni = formData.get("kopijaMeni") === "1";

  const errors = validirajOdobrenje(adresa, naslov, poruka);
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const prilozi = izracunajPrilozi({ invoiceNumber: mejl.invoice?.number ?? null, fxProdatoAmount: mejl.fxProdatoAmount });
  const naziviPriloga = prilozi.map((vrsta) => nazivFajlaPriloga(vrsta, mejl.invoice?.number ?? null));

  try {
    await posaljiMejlBanci({
      to: adresa.trim(),
      cc: kopijaMeni ? mejl.senderEmail : null,
      naslov: naslov.trim(),
      poruka,
      prilozi: naziviPriloga,
    });
  } catch {
    // Status ostaje ceka_odobrenje (zadatak - ovde se dešava PRE bilo kakvog upisa u bazu), korisnik vidi
    // grešku i može da pokuša ponovo.
    return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };
  }

  const sada = new Date();
  const jeDinarski = mejl.currency === "RSD";
  const proracun =
    mejl.amount != null && mejl.fxProdatoAmount != null ? izracunajProdajuDeviza(mejl.amount, mejl.fxProdatoAmount) : null;

  const rezultat = await oznaciMejlPoslatim(userId, id, {
    adresa: adresa.trim(),
    istorija: izgradiIstoriju({ receivedAt: mejl.receivedAt, sada, adresa: adresa.trim() }),
    staSamUradio: dopuniStaSamUradio({
      postojece: mejl.staSamUradio,
      jeDinarski,
      fxProdatoAmount: mejl.fxProdatoAmount,
      fxProcenat: proracun?.procenat ?? null,
    }),
    sada,
  });

  if (rezultat.ishod === "nije_moguce") return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };

  revalidatePath("/mejlovi-banke");
  revalidatePath(`/mejlovi-banke/${id}`);
  redirect(`/mejlovi-banke/${id}/poslato`);
}
