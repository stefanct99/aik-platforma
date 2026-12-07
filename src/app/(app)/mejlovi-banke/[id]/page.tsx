// Detalj mejla banke (Korak "Mejlovi banke 1", Mb3/Mb10/Mb11/PhMb3) - server komponenta, isti princip kao
// /fakture/[id] (notFound za tuđ/nepostojeć id - ucitajDetaljMejla već skraćuje po businessId).
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { odrediPrikazDetalja } from "@/lib/bank-emails";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { getClientsForUser } from "@/lib/clients";
import { getUnpaidInvoicesForCurrency } from "@/lib/invoices";
import { getBusinessForUser } from "@/lib/business";
import { DetaljMejlaEkran } from "../DetaljMejlaEkran";

export const instant = false;

export default async function MejlBankeDetaljPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const mejl = await ucitajDetaljMejla(session.user.id, id);
  if (!mejl) notFound();

  const prikaz = odrediPrikazDetalja(mejl);

  // Klijenti/fakture za opcije 1/2 (Mb6, Korak "Mejlovi banke 5") - učitano samo kad je stvarno potrebno
  // (treba_pomoc_priliv), da ostali prikazi ne nose nepotreban upit.
  const [klijenti, fakture] =
    prikaz === "treba_pomoc_priliv"
      ? await Promise.all([
          getClientsForUser(session.user.id),
          getUnpaidInvoicesForCurrency(session.user.id, mejl.currency!),
        ])
      : [[], []];

  // Potpis u podrazumevanom odgovoru banci (Mb7, Korak "Mejlovi banke 5") - isto polje kao Mb4/Mb12.
  const ownerName = prikaz === "treba_pomoc_dokument" ? (await getBusinessForUser(session.user.id))?.ownerName ?? "" : "";

  return (
    <DetaljMejlaEkran
      mejl={mejl}
      prikaz={prikaz}
      sada={new Date()}
      klijenti={klijenti.map((k) => ({ id: k.id, name: k.name }))}
      fakture={fakture}
      ownerName={ownerName}
    />
  );
}
