// Mejlovi banke, Korak 9j ("Automatsko prosleđivanje", Mb33/Mb34) - zaštićena ruta koju ekran
// prosleđivanja periodično čita (klijentsko pitanje, usePrikazGmailKoda.ts) dok čeka kod od Gmaila, isti
// princip kao /api/mejlovi-banke/potpis: sesija + vlasništvo preko getBusinessForUser. Cache-Control:
// no-store (kod se nikad ne keš-uje).
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ucitajGmailPotvrdniKod } from "@/lib/gmail-prosledjivanje-db";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new NextResponse("Nisi prijavljen.", { status: 401 });

  const kod = await ucitajGmailPotvrdniKod(session.user.id, new Date());
  return NextResponse.json(
    { kod: kod?.kod ?? null },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
