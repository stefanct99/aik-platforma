// Mejlovi banke, Korak "Mejlovi banke 8h" (tačka 3: "pregled pre slanja prikazuje PRAVI PDF") - server-
// side renderovan PNG PRVE strane stvarno popunjenog obrasca (A/B preko pravog priloga banke, C preko
// sopstvenog šablona), koristi se SAMO za pregled na ekranu "Odobri i pošalji banci" (Mb4/Mb12). Isti
// zaštitni obrazac kao /api/mejlovi-banke/potpis (sesija + vlasništvo preko getBusinessForUser, 404 za
// tuđe/nepostojeće, Cache-Control: no-store - pregled NIKAD ne sme da ostane keširan, menja se dok
// korisnik kuca partiju knjiženja). Dostupno SAMO dok mejl čeka odobrenje (isti uslov kao page.tsx) - posle
// slanja nema šta da se menja u pregledu.
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { getAccountsForUser } from "@/lib/bank-accounts";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { ucitajPrilogObrascaZaMejl } from "@/lib/obrasci-banke-prilog-db";
import { nadjiPotpisFirme } from "@/lib/potpis-db";
import { getInvoiceForUser } from "@/lib/invoices";
import { popuniPravoObavestenje, popuniPraviZahtev } from "@/lib/obrasci/popuni-za-bankemail";
import { renderujStranicu } from "@/lib/obrasci/render-obrasca";

const SKALA_PREGLEDA = 1.6;

export async function GET(
  zahtev: Request,
  { params }: { params: Promise<{ id: string; vrsta: string }> },
) {
  const { id, vrsta } = await params;
  if (vrsta !== "raspored" && vrsta !== "prodaja") {
    return new NextResponse("Nepoznata vrsta obrasca.", { status: 404 });
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new NextResponse("Nisi prijavljen.", { status: 401 });

  const mejl = await ucitajDetaljMejla(session.user.id, id);
  if (!mejl || mejl.kind !== "priliv" || mejl.status !== "ceka_odobrenje") {
    return new NextResponse("Mejl ne postoji.", { status: 404 });
  }

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) return new NextResponse("Firma ne postoji.", { status: 404 });

  const jeDinarski = mejl.currency === "RSD";
  if (vrsta === "prodaja" && jeDinarski) {
    return new NextResponse("Zahtev postoji samo za devizni priliv.", { status: 404 });
  }

  const racuni = await getAccountsForUser(session.user.id);
  const devizniRacun =
    racuni.find((r) => r.type === "devizni" && r.currency === mejl.currency) ??
    racuni.find((r) => r.type === "devizni" && r.isDefault) ??
    null;
  const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;

  const potpisPng = await nadjiPotpisFirme(session.user.id);

  const rezultat =
    vrsta === "raspored"
      ? await (async () => {
          // Korak 8h NASTAVAK 3 (zadatak tačka 2): ekran odobravanja (page.tsx) već garantuje da ovde uvek
          // postoji sačuvan pravi prilog pre nego što se ovaj ekran uopšte prikaže - ako ipak nedostaje
          // (npr. direktan poziv rute), to je genuinska greška, ne fallback (aplikacija nikad ne šalje/
          // prikazuje sopstveni imitiran dokument).
          const bajtovi = await ucitajPrilogObrascaZaMejl(session.user.id, id);
          if (!bajtovi) return { ok: false as const, razlog: "Obrazac banke nije sačuvan za ovaj priliv." };

          let brojFakture: string | null = null;
          let godinaFakture: string | null = null;
          if (mejl.invoice) {
            const faktura = await getInvoiceForUser(session.user.id, mejl.invoice.id);
            if (faktura) {
              brojFakture = faktura.number;
              godinaFakture = String(faktura.issueDate.getFullYear());
            }
          }

          if (mejl.amount == null) return { ok: false as const, razlog: "Iznos priliva nije poznat." };

          const url = new URL(zahtev.url);
          const partijaKnjizenjaUpit = url.searchParams.get("partijaKnjizenja");

          return popuniPravoObavestenje({
            bajtovi,
            jeDinarski,
            sifraOsnova: biznis.sifraOsnova,
            brojFakture,
            godinaFakture,
            netoIznosPara: mejl.amount,
            partijaKnjizenja: jeDinarski ? partijaKnjizenjaUpit : null,
            potpisPng,
          });
        })()
      : await (async () => {
          // Korak 9i-2 (zamenjuje raniju odluku "UVEK pun iznos priliva"): iznos Zahteva u pregledu je sad
          // iznos koji korisnik upravo bira na ekranu odobravanja (Mb25 "Prodaj ceo iznos"/Mb26 "Prodaj
          // deo", query parametar "iznosProdaje" u parama) - isti popuni-za-bankemail.ts poziv kao slanje
          // (obrasci-banke-slanje.ts), pregled i slanje se ne smeju razlikovati u logici popune.
          if (!mejl.currency) return { ok: false as const, razlog: "Valuta priliva nije poznata." };
          const iznosProdajeUpit = new URL(zahtev.url).searchParams.get("iznosProdaje");
          const iznosProdaje = iznosProdajeUpit != null ? Number(iznosProdajeUpit) : null;
          if (iznosProdaje == null || !Number.isFinite(iznosProdaje)) {
            return { ok: false as const, razlog: "Iznos prodaje nije poznat." };
          }
          return popuniPraviZahtev({
            naziv: biznis.name,
            telefon: biznis.phone,
            maticniBroj: biznis.mb,
            iznosPara: iznosProdaje,
            valuta: mejl.currency,
            deviznRacun: devizniRacun?.iban ?? null,
            tekuciRacun: rsdRacun?.number ?? null,
            datum: new Date(),
            potpisPng,
          });
        })();

  if (!rezultat.ok) {
    console.error("DEBUG pregled greska:", vrsta, rezultat.razlog);
    return NextResponse.json({ greska: rezultat.razlog }, { status: 422, headers: { "Cache-Control": "no-store" } });
  }

  const { png } = await renderujStranicu(rezultat.pdf, 0, SKALA_PREGLEDA);
  return new NextResponse(new Uint8Array(png), {
    status: 200,
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
