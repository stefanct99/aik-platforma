"use server";

// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8) - server akcija, isti obrazac useActionState kao
// src/app/(app)/podesavanja/jezik-i-izgled/actions.ts. SAMO čuva (zadatak tačka 4) - ne šalje mejlove, ne
// menja status nijednog BankEmail reda.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { sacuvajPodesavanjaSlanja } from "@/lib/bank-emails-podesavanja-db";
import type { GreskePodesavanjaSlanja } from "@/lib/mejl-banke-podesavanja";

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
    izuzeci,
  });

  if (!rezultat.ok) return { greske: rezultat.greske, sacuvano: false };
  return { greske: {}, sacuvano: true };
}
