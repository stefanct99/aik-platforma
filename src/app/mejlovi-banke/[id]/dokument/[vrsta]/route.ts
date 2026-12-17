// Pregled dokumenata mejlova banke (Korak "Mejlovi banke 3") - JEDNA ruta (zadatak):
// /mejlovi-banke/[id]/dokument/[vrsta], vrsta je "raspored-priliva" | "prodaja-deviza" | "faktura". Bez
// dugmeta/linka nigde u aplikaciji - dostupna SAMO preko direktnog URL-a. Podrazumevano vraća HTML
// stranicu; "?format=pdf" vraća STVARAN PDF (isti puppeteer sloj kao fakture - src/lib/pdf.ts
// renderujFakturuUPdf, NEIZMENJENO - headless Chrome otvori OVU ISTU rutu bez "?format=pdf" i snimi je).
//
// Ovo je route.ts (Route Handler), NE page.tsx: mora da ume da vrati i HTML i binarni PDF na ISTOJ adresi
// (zadatak), što page.tsx ne može (samo HTML) niti route.ts+page.tsx mogu da deli istu putanju (sudar
// ruta). Posledica: HTML grana NE renderuje RasporedPrilivaDoc.tsx/NalogZaProdajuDevizaDoc.tsx direktno
// (kao što /fakture/[id]/dokument/page.tsx radi za fakture) - ovaj Next.js build odbija import
// "react-dom/server" iz Route Handler-a (probano uživo, build puca - "render or return the content
// directly as a Server Component instead"). Zato src/lib/mejl-banke-dokumenti-html.ts gradi IDENTIČAN HTML
// ručno (string) - detaljnije obrazloženje i vizuelna veza sa React komponentama su tamo, navedeno i u
// izveštaju kao odstupanje od principa "ista komponenta za pregled i PDF" koji fakture koriste.
//
// Vlasništvo (tačka "Tenant isolation je obavezan"): ucitajDetaljMejla već filtrira po businessId
// prijavljenog korisnika (isti princip kao ucitajDetaljMejla svuda u projektu) - tuđ/nepostojeći id vraća
// null, ovde se to prevodi u 404 (Route Handler, ne Server Component - notFound() iz next/navigation ovde
// ne radi, zato ručan NextResponse 404).
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAccountsForUser } from "@/lib/bank-accounts";
import { nazivPlatiocaIliZamena } from "@/lib/bank-emails";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { getBusinessForUser } from "@/lib/business";
import { formatDinarskiRacun } from "@/lib/identifiers";
import { pripremiNalogZaProdajuDeviza, pripremiRasporedPriliva } from "@/lib/mejl-banke-dokumenti";
import { nalogZaProdajuDevizaHtml, rasporedPrilivaHtml } from "@/lib/mejl-banke-dokumenti-html";
import { renderujFakturuUPdf } from "@/lib/pdf";

const VRSTE_DOKUMENATA = ["raspored-priliva", "prodaja-deviza", "faktura"] as const;
type VrstaDokumenta = (typeof VRSTE_DOKUMENATA)[number];

function jeVrstaDokumenta(vrsta: string): vrsta is VrstaDokumenta {
  return (VRSTE_DOKUMENATA as readonly string[]).includes(vrsta);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; vrsta: string }> },
) {
  const { id, vrsta } = await params;
  const zaglavlja = await headers();
  const session = await auth.api.getSession({ headers: zaglavlja });
  if (!session) return NextResponse.redirect(new URL("/prijava", request.url));

  if (!jeVrstaDokumenta(vrsta)) return new NextResponse(null, { status: 404 });

  const mejl = await ucitajDetaljMejla(session.user.id, id);
  if (!mejl) return new NextResponse(null, { status: 404 });

  const url = new URL(request.url);
  const format = url.searchParams.get("format");

  // "Faktura" (opcija, zadatak tačka 2) - SAMO ako postoji faktura povezana s ovim mejlom, i SAMO preko
  // redirect-a na POSTOJEĆU, NEIZMENJENU rutu (/fakture/[id]/dokument i api/fakture/[id]/pdf) - ovo je
  // "poziv bez izmene" (zadatak), ne nova kopija te logike.
  if (vrsta === "faktura") {
    if (!mejl.invoice) return new NextResponse(null, { status: 404 });
    const odrediste =
      format === "pdf" ? `/api/fakture/${mejl.invoice.id}/pdf` : `/fakture/${mejl.invoice.id}/dokument`;
    return NextResponse.redirect(new URL(odrediste, request.url));
  }

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) return new NextResponse(null, { status: 404 });
  const racuni = await getAccountsForUser(session.user.id);

  const devizniRacun =
    racuni.find((r) => r.type === "devizni" && r.currency === mejl.currency) ??
    racuni.find((r) => r.type === "devizni" && r.isDefault) ??
    null;
  const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;

  const posiljalac = nazivPlatiocaIliZamena(mejl.kind, mejl.client?.name ?? null, mejl.posiljaocNaziv);
  const jeDinarski = mejl.currency === "RSD";

  let telo: string;
  if (vrsta === "raspored-priliva") {
    // Partija knjiženja (Korak 8g) se unosi RUČNO na ekranu odobravanja - ova ruta je direktan URL, bez
    // pristupa tom ekranskom stanju, zato uvek null (prikazuje "Nije uneto" za dinarski) - isto ograničenje
    // kao i za adresu/naslov/poruku, koje ova ruta takođe ne zna.
    const podaci = pripremiRasporedPriliva({
      jeDinarski,
      datum: new Date(),
      ownerName: biznis.ownerName,
      businessName: biznis.name,
      pib: biznis.pib,
      banka: (jeDinarski ? rsdRacun?.bank : devizniRacun?.bank) ?? null,
      racun: jeDinarski ? (rsdRacun?.number ? formatDinarskiRacun(rsdRacun.number) : null) : (devizniRacun?.iban ?? null),
      iznosPriliva: mejl.amount,
      valutaPriliva: mejl.currency,
      posiljalac,
      brojFakture: mejl.invoice?.number ?? null,
      sifraOsnova: biznis.sifraOsnova,
      partijaKnjizenja: null,
    });
    telo = rasporedPrilivaHtml(podaci);
  } else {
    // Iznos prodaje (zadatak tačka 2, "prodaja deviza"): PRVO iz sopstvenih polja mejla (fxProdatoAmount -
    // već postoji za "Poslato automatski" prikaz, ProdajaDevizaKartica.tsx). Upit-parametar je dozvoljen
    // SAMO kad je E2E_DOZVOLI_UPIT_PRODAJE="1" (postavlja ISKLJUČIVO scripts/e2e-server.ts, isti princip
    // kao FAKE_MEJL_BANKE_CITANJE) - zato ova vrednost NIKAD ne može da promeni stvarno ponašanje u
    // produkciji, ma šta upit sadržao (zadatak - "ne praviti javni/produkcioni upit parametar").
    let prodajaAmount = mejl.fxProdatoAmount;
    if (prodajaAmount == null && process.env.E2E_DOZVOLI_UPIT_PRODAJE === "1") {
      const testni = url.searchParams.get("fxProdatoAmount");
      if (testni !== null && Number.isFinite(Number(testni))) prodajaAmount = Number(testni);
    }
    const podaci = pripremiNalogZaProdajuDeviza({
      datum: new Date(),
      ownerName: biznis.ownerName,
      businessName: biznis.name,
      pib: biznis.pib,
      deviznaBanka: devizniRacun?.bank ?? null,
      deviznaIban: devizniRacun?.iban ?? null,
      valutaPriliva: mejl.currency,
      iznosPriliva: mejl.amount,
      prodajaAmount,
      racunDinaraFormatted: rsdRacun?.number ? formatDinarskiRacun(rsdRacun.number) : null,
    });
    telo = nalogZaProdajuDevizaHtml(podaci);
  }

  const html = `<!doctype html><html lang="sr"><head><meta charset="utf-8" /><title>Dokument</title></head><body style="margin:0;background:#fff">${telo}</body></html>`;

  if (format === "pdf") {
    const pdfUrl = new URL(request.url);
    pdfUrl.searchParams.delete("format");
    const kolacic = request.headers.get("cookie") ?? "";
    const pdf = await renderujFakturuUPdf(pdfUrl.toString(), kolacic);
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    });
  }

  return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
