// "Popravka: ne radi otpremanje slike" - zaštićena ruta za logo firme (Profil i firma, ProfilFirmaForm).
// Isti obrazac kao /api/mejlovi-banke/potpis: provera sesije + vlasništvo preko getBusinessForUser (nikad
// preko id-a sa klijenta), 404 (ne 403 - ne otkriva da li TUĐA firma ima logo) kad logo ne postoji ili
// firma ne pripada prijavljenom korisniku. Cache-Control: no-store (isti razlog kao potpis - nov upload
// odmah zamenjuje stari, klijent nikad ne sme da pokaže keširan stari logo).
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { nadjiLogoFirme } from "@/lib/logo-db";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new NextResponse("Nisi prijavljen.", { status: 401 });

  const logo = await nadjiLogoFirme(session.user.id);
  if (!logo) return new NextResponse("Logo ne postoji.", { status: 404 });

  return new NextResponse(new Uint8Array(logo.bajtovi), {
    status: 200,
    headers: {
      "Content-Type": logo.mimeType,
      "Cache-Control": "no-store",
    },
  });
}
