// Zaštićena ruta za originalni fajl potvrđenog poreskog rešenja (Korak 10e-8, dugme "Pogledaj" na
// kartici Rešenje, /porez). Isti obrazac kao /api/fakture/[id]/pdf: provera sesije + vlasništvo preko
// businessId (nikad preko id-a sa klijenta bez te provere) - 404 (ne 403, da se ne otkriva da id POSTOJI
// kod tuđe firme) za tuđ, nepostojeći ili nepotvrđen upload. storageKey NIKAD ne ide klijentu - čita se
// ovde, na serveru, preko file-storage sloja.
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { fileStorage } from "@/lib/file-storage";
import { nadjiPotvrdjenDokument } from "@/lib/resenje-potvrda-db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new NextResponse("Nisi prijavljen.", { status: 401 });

  const dokument = await nadjiPotvrdjenDokument(session.user.id, id);
  if (!dokument) return new NextResponse("Dokument ne postoji.", { status: 404 });

  const sadrzaj = await fileStorage.read(dokument.storageKey);
  return new NextResponse(new Uint8Array(sadrzaj), {
    status: 200,
    headers: {
      "Content-Type": dokument.mimeType,
      "Content-Disposition": `inline; filename="${dokument.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "no-store",
    },
  });
}
