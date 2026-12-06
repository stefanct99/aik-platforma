// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - ekran odobravanja, standalone ruta
// (NAMERNO van (app) grupe - bez Sidebar/TopBar na desktopu, isti princip kao /fakture/nova i
// src/app/mejlovi-banke/[id]/dokument/[vrsta]/route.ts iz Koraka 3). Isti jednostavan zaštitni kod kao
// ta ruta (session + redirect na /prijava) - NE onboarding-guard/admin-dev-gate (ti postoje samo u
// /fakture/posalji-ponovo, ovde nema tog zahteva, videti izveštaj).
//
// Zaštita (zadatak tačka 1): dostupno SAMO kad je status "ceka_odobrenje" i kind "priliv" - u suprotnom
// redirect na /mejlovi-banke/[id] (ne 404 - mejl POSTOJI i pripada firmi, samo nije u pravom stanju za
// ovaj ekran). Tenant izolacija je već ugrađena u ucitajDetaljMejla (filtrira po businessId) - tuđ/
// nepostojeći id vraća null, ovde se to prevodi u 404.
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { getAccountsForUser } from "@/lib/bank-accounts";
import { nazivPlatiocaIliZamena } from "@/lib/bank-emails";
import { ucitajBrojCekaOdobrenje, ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { formatDinarskiRacun } from "@/lib/identifiers";
import { pripremiNalogZaProdajuDeviza, pripremiRasporedPriliva } from "@/lib/mejl-banke-dokumenti";
import { getInvoiceForUser } from "@/lib/invoices";
import { ucitajSablonZaFakturu } from "@/lib/invoice-templates-db";
import { ucitajObavestenjaZaZvonce } from "@/lib/obavestenja-db";
import { formatRelativnoVreme } from "@/lib/obavestenja-vreme";
import { isValidTema } from "@/lib/theme";
import type { InvoiceDocProps } from "@/components/invoice/InvoiceDoc";
import { OdobriEkran } from "./OdobriEkran";

export const instant = false;

export default async function OdobriPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const mejl = await ucitajDetaljMejla(session.user.id, id);
  if (!mejl) notFound();
  if (mejl.status !== "ceka_odobrenje" || mejl.kind !== "priliv") redirect(`/mejlovi-banke/${id}`);

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) notFound();
  const racuni = await getAccountsForUser(session.user.id);

  const devizniRacun =
    racuni.find((r) => r.type === "devizni" && r.currency === mejl.currency) ??
    racuni.find((r) => r.type === "devizni" && r.isDefault) ??
    null;
  const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;

  const posiljalac = nazivPlatiocaIliZamena(mejl.kind, mejl.client?.name ?? null, mejl.posiljaocNaziv);

  // Isti recept kao Korak 3 (mejl-banke-dokumenti.ts) - datum je trenutak otvaranja ekrana, ne vreme
  // prijema mejla (ta dva se po pravilu poklapaju, ali dokument opisuje "danas", ne mejl).
  const danasZaDokument = new Date();

  const rasporedPodaci = pripremiRasporedPriliva({
    datum: danasZaDokument,
    ownerName: biznis.ownerName,
    businessName: biznis.name,
    pib: biznis.pib,
    deviznaBanka: devizniRacun?.bank ?? null,
    deviznaIban: devizniRacun?.iban ?? null,
    iznosPriliva: mejl.amount,
    valutaPriliva: mejl.currency,
    posiljalac,
    brojFakture: mejl.invoice?.number ?? null,
  });

  const prodajaPodaci =
    mejl.fxProdatoAmount != null
      ? pripremiNalogZaProdajuDeviza({
          datum: danasZaDokument,
          ownerName: biznis.ownerName,
          businessName: biznis.name,
          pib: biznis.pib,
          deviznaBanka: devizniRacun?.bank ?? null,
          deviznaIban: devizniRacun?.iban ?? null,
          valutaPriliva: mejl.currency,
          iznosPriliva: mejl.amount,
          prodajaAmount: mejl.fxProdatoAmount,
          racunDinaraFormatted: rsdRacun?.number ? formatDinarskiRacun(rsdRacun.number) : null,
        })
      : null;

  // Faktura (tab "Faktura" u panelu "Dokumenta koja šaljem", SAMO ako je mejl povezan sa fakturom) -
  // ISTI podaci kao /fakture/[id]/dokument/page.tsx, preko InvoiceDoc komponente direktno (bez iframe-a,
  // odluka navedena u izveštaju).
  let fakturaDoc: InvoiceDocProps | null = null;
  if (mejl.invoice) {
    const faktura = await getInvoiceForUser(session.user.id, mejl.invoice.id);
    if (faktura) {
      const sablon = await ucitajSablonZaFakturu(faktura);
      fakturaDoc = {
        broj: faktura.number,
        valuta: faktura.currency,
        jezik: faktura.lang === "sr" ? "sr" : "en",
        datumIzdavanja: faktura.issueDate,
        dueDays: faktura.dueDays,
        stavke: faktura.items.map((st) => ({ desc: st.desc, qty: st.qty, price: st.price })),
        klijent: faktura.client,
        firma: {
          ownerName: biznis.ownerName,
          name: biznis.name,
          mb: biznis.mb,
          pib: biznis.pib,
          street: biznis.street,
          city: biznis.city,
        },
        racun: faktura.account,
        sablon,
        napomena: faktura.note,
      };
    }
  }

  // Isti sadržaj kao (app)/layout.tsx - TopBar/BottomNav na telefonu ovde treba istu zvonce/bedž logiku,
  // pošto ovaj ekran ne prolazi kroz AppShell (standalone ruta).
  const danas = new Date();
  const [{ obavestenja, imaNeprocitanih }, mejloviBankeBrojCekaOdobrenje] = await Promise.all([
    ucitajObavestenjaZaZvonce(session.user.id, danas),
    ucitajBrojCekaOdobrenje(session.user.id),
  ]);
  const obavestenjaZaPrikaz = obavestenja.map((o) => ({
    id: o.id,
    naslov: o.naslov,
    tekst: o.tekst,
    vreme: formatRelativnoVreme(o.vreme, danas),
    procitano: o.procitano,
    akcija: o.akcija,
  }));

  const ime = session.user.name || "Korisnik";
  const inicijal = (ime.trim().charAt(0) || "?").toUpperCase();

  return (
    <OdobriEkran
      id={id}
      mejl={{
        subject: mejl.subject,
        senderEmail: mejl.senderEmail,
        replyTo: mejl.replyTo,
        amount: mejl.amount,
        currency: mejl.currency,
        posiljalac,
        invoiceNumber: mejl.invoice?.number ?? null,
        fxProdatoAmount: mejl.fxProdatoAmount,
      }}
      fakturaDoc={fakturaDoc}
      rasporedPodaci={rasporedPodaci}
      prodajaPodaci={prodajaPodaci}
      tema={isValidTema(session.user.theme) ? session.user.theme : "sistem"}
      ownerName={biznis.ownerName}
      ime={ime}
      firma={biznis.name}
      inicijal={inicijal}
      mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje}
      obavestenja={obavestenjaZaPrikaz}
      imaNeprocitanih={imaNeprocitanih}
    />
  );
}
