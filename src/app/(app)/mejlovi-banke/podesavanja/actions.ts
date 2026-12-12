"use server";

// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8) - server akcija, isti obrazac useActionState kao
// src/app/(app)/podesavanja/jezik-i-izgled/actions.ts. SAMO čuva (zadatak tačka 4) - ne šalje mejlove, ne
// menja status nijednog BankEmail reda.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { sacuvajPodesavanjaSlanja } from "@/lib/bank-emails-podesavanja-db";
import type { GreskePodesavanjaSlanja } from "@/lib/mejl-banke-podesavanja";
import { generisiPotpisOdImena } from "@/lib/potpis/generisi-potpis";
import { jeStilPotpisa, PODRAZUMEVANI_STIL_POTPISA } from "@/lib/potpis/stilovi";
import { sacuvajPotpisFirme, ukloniPotpisFirme } from "@/lib/potpis-db";

export type PodesavanjaSlanjaStanje = {
  greske: GreskePodesavanjaSlanja;
  sacuvano: boolean;
};

export async function sacuvajPodesavanjaSlanjaAction(
  _prethodnoStanje: PodesavanjaSlanjaStanje,
  formData: FormData,
): Promise<PodesavanjaSlanjaStanje> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const autoSendMode = String(formData.get("autoSendMode") || "");
  const fxMode = String(formData.get("fxMode") || "");
  const fxSellPercentTekst = String(formData.get("fxSellPercent") || "");
  const fxSellPercent = fxSellPercentTekst.trim() ? Number(fxSellPercentTekst) : null;
  const sifraOsnova = String(formData.get("sifraOsnova") || "");
  const izuzeciTekst = String(formData.get("izuzeci") || "[]");

  let izuzeci: { clientId: string; auto: boolean }[] = [];
  try {
    izuzeci = JSON.parse(izuzeciTekst);
  } catch {
    izuzeci = [];
  }

  const rezultat = await sacuvajPodesavanjaSlanja(session.user.id, {
    autoSendMode,
    fxMode,
    fxSellPercent: fxSellPercent != null && Number.isFinite(fxSellPercent) ? Math.trunc(fxSellPercent) : fxSellPercent,
    sifraOsnova,
    izuzeci,
  });

  if (!rezultat.ok) return { greske: rezultat.greske, sacuvano: false };
  return { greske: {}, sacuvano: true };
}

// Mejlovi banke, Korak 8d ("Dodaj potpis") - potpis se čuva ODMAH (sopstveno dugme u modalu, zadatak), NE
// čeka se glavno dugme "Sačuvaj" na dnu (za razliku od šifre osnova iznad). Ista PotpisStanje forma za sve
// tri akcije (ukucaj/nacrtaj/ukloni) - PotpisModal.tsx/ObrasciZaBankuKartica.tsx čitaju samo sacuvano/greska.
export type PotpisStanje = { greska?: string; sacuvano: boolean };

export async function sacuvajPotpisUkucavanjemAction(
  _prethodnoStanje: PotpisStanje,
  formData: FormData,
): Promise<PotpisStanje> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const ime = String(formData.get("ime") || "").trim();
  if (!ime) return { greska: "Unesi ime i prezime.", sacuvano: false };

  const stilTekst = String(formData.get("stil") || "");
  const stil = jeStilPotpisa(stilTekst) ? stilTekst : PODRAZUMEVANI_STIL_POTPISA;

  const png = generisiPotpisOdImena(ime, stil);
  const rezultat = await sacuvajPotpisFirme(session.user.id, png);
  if (!rezultat.ok) return { greska: rezultat.greska, sacuvano: false };
  return { sacuvano: true };
}

// "Nacrtaj" (Mb18) - poziva se DIREKTNO (ne kroz useActionState/<form>, isti obrazac kao
// otpremiResenjeAction u porez/dodaj-resenje/actions.ts) jer PNG dolazi iz canvas.toBlob, ne iz pravog
// <input type="file">.
export async function sacuvajPotpisCrtanjemAction(formData: FormData): Promise<PotpisStanje> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const fajl = formData.get("png");
  if (!(fajl instanceof File)) return { greska: "Nedostaje slika potpisa.", sacuvano: false };

  const bajtovi = Buffer.from(await fajl.arrayBuffer());
  const rezultat = await sacuvajPotpisFirme(session.user.id, bajtovi);
  if (!rezultat.ok) return { greska: rezultat.greska, sacuvano: false };
  return { sacuvano: true };
}

export async function ukloniPotpisAction(): Promise<PotpisStanje> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const rezultat = await ukloniPotpisFirme(session.user.id);
  if (!rezultat.ok) return { greska: rezultat.greska, sacuvano: false };
  return { sacuvano: true };
}
