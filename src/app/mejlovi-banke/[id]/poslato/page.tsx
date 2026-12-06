// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - ekran potvrde, standalone ruta
// (isti princip kao .../odobri/page.tsx - bez Sidebar/TopBar na desktopu, bez okvira ni na telefonu, Mb5/
// PhMb5 raw HTML nema nikakvu app-shell komponentu).
//
// Zaštita: dostupno SAMO kad je status "poslato_banci" - u suprotnom redirect na /mejlovi-banke/[id]
// (mejl POSTOJI i pripada firmi, samo nije u tom stanju). Tenant izolacija je već ugrađena u
// ucitajDetaljMejla (filtrira po businessId) - tuđ/nepostojeći id vraća null -> 404.
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { tekstPotvrde } from "@/lib/mejl-banke-odobri";
import { isValidTema } from "@/lib/theme";
import { PoslatoEkran } from "./PoslatoEkran";

export const instant = false;

export default async function PoslatoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const mejl = await ucitajDetaljMejla(session.user.id, id);
  if (!mejl) notFound();
  if (mejl.status !== "poslato_banci") redirect(`/mejlovi-banke/${id}`);

  const tekst = tekstPotvrde({
    amount: mejl.amount,
    currency: mejl.currency,
    invoiceNumber: mejl.invoice?.number ?? null,
  });

  return (
    <PoslatoEkran
      istorija={mejl.istorija ?? []}
      tekst={tekst}
      faktura={mejl.invoice}
      tema={isValidTema(session.user.theme) ? session.user.theme : "sistem"}
    />
  );
}
