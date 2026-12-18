// Mejlovi banke, Korak 9i-2 ("Prodaj devize", Mb27/PhMb27) - pregled pre slanja, ISTI princip kao
// /mejlovi-banke/[id]/obrazac/[vrsta]/pregled/route.ts (server-side renderovan PNG prve strane stvarno
// popunjenog Zahteva), samo bez bindinga na konkretan BankEmail - "racunId" i "iznosPara" dolaze iz upit
// parametara (uživo, dok korisnik bira račun/kuca iznos), ne iz sačuvanog priliva.
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { getAccountsForUser } from "@/lib/bank-accounts";
import { nadjiPotpisFirme } from "@/lib/potpis-db";
import { popuniPraviZahtev } from "@/lib/obrasci/popuni-za-bankemail";
import { renderujStranicu } from "@/lib/obrasci/render-obrasca";

const SKALA_PREGLEDA = 1.6;

export async function GET(zahtev: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new NextResponse("Nisi prijavljen.", { status: 401 });

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) return new NextResponse("Firma ne postoji.", { status: 404 });

  const url = new URL(zahtev.url);
  const racunId = url.searchParams.get("racunId");
  const iznosParaUpit = url.searchParams.get("iznosPara");
  const iznosPara = iznosParaUpit != null ? Number(iznosParaUpit) : null;

  if (!racunId || iznosPara == null || !Number.isFinite(iznosPara) || iznosPara <= 0) {
    return NextResponse.json({ greska: "Iznos prodaje nije poznat." }, { status: 422, headers: { "Cache-Control": "no-store" } });
  }

  const racuni = await getAccountsForUser(session.user.id);
  const racun = racuni.find((r) => r.id === racunId && r.type === "devizni");
  if (!racun) return new NextResponse("Devizni račun ne postoji.", { status: 404 });
  const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;

  const potpisPng = await nadjiPotpisFirme(session.user.id);

  const rezultat = await popuniPraviZahtev({
    naziv: biznis.name,
    telefon: biznis.phone,
    maticniBroj: biznis.mb,
    iznosPara,
    valuta: racun.currency,
    deviznRacun: racun.iban,
    tekuciRacun: rsdRacun?.number ?? null,
    datum: new Date(),
    potpisPng,
  });

  if (!rezultat.ok) {
    return NextResponse.json({ greska: rezultat.razlog }, { status: 422, headers: { "Cache-Control": "no-store" } });
  }

  const { png } = await renderujStranicu(rezultat.pdf, 0, SKALA_PREGLEDA);
  return new NextResponse(new Uint8Array(png), {
    status: 200,
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
