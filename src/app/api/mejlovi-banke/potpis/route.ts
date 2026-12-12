// Mejlovi banke, Korak 8d - zaštićena ruta za PNG potpisa firme (Mb19 pregled, ObrasciZaBankuKartica).
// Isti obrazac kao /api/porez/dokumenti/[id]: provera sesije + vlasništvo preko getBusinessForUser (nikad
// preko id-a sa klijenta), 404 (ne 403 - ne otkriva da li TUĐA firma ima potpis) kad potpis ne postoji ili
// firma ne pripada prijavljenom korisniku. Cache-Control: no-store (zadatak - potpis se nikad ne keš-uje,
// ni u browseru ni na CDN-u).
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { nadjiPotpisFirme } from "@/lib/potpis-db";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new NextResponse("Nisi prijavljen.", { status: 401 });

  const png = await nadjiPotpisFirme(session.user.id);
  if (!png) return new NextResponse("Potpis ne postoji.", { status: 404 });

  return new NextResponse(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
