// AI knjigovođa, Korak 2 od 3 (zadatak tačka 1) - ruta ostaje TANKA (isti princip kao prijem-mejla/route.ts):
// sva stvarna logika (validacija, ograničenje, petlja alata) je u src/lib/ai-knjigovodja.ts, ovde se samo
// proverava sesija/poreklo i sirov HTTP oblik pretvara u tok događaja (Server-Sent Events). Nema PRE
// postojećeg strimovanog endpointa u projektu (nema šta da se "koristi isto") - videti IZVESTAJ-KORAK-2.md
// za obrazloženje izbora SSE i provere porekla ispod.
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pripremiObraduPoruke, type DogadjajAiKnjigovodje } from "@/lib/ai-knjigovodja";

// Next.js Server Action-i (projekat ih koristi za SVE ostale mutacije - nema drugog POST endpointa sa
// sesijom čiji bi se obrazac ovde "isto" primenio) PODRAZUMEVANO odbijaju zahtev čiji Origin ne odgovara
// Host-u (nema podešen experimental.serverActions.allowedOrigins u next.config.ts - videti izveštaj) - ista
// provera je ovde ručno napisana jer ruta MORA biti Route Handler (zbog strimovanja), ne Server Action.
// Origin zaglavlje nedostaje za zahteve van browsera (npr. buduća skripta/CLI) - to se NAMERNO dozvoljava
// (isto ponašanje kao Next.js), sesijski kolačić je i dalje osnovna zaštita.
function isteOrigineKaoHost(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function sseDogadjaj(ime: string, podaci: unknown): string {
  return `event: ${ime}\ndata: ${JSON.stringify(podaci)}\n\n`;
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Nisi prijavljen.", { status: 401 });

  if (!isteOrigineKaoHost(request)) {
    return new Response("Zahtev odbijen.", { status: 403 });
  }

  let telo: unknown;
  try {
    telo = await request.json();
  } catch {
    return new Response("Telo zahteva nije ispravan JSON.", { status: 400 });
  }

  const priprema = await pripremiObraduPoruke(session.user.id, telo);
  if (!priprema.ok) {
    return new Response(priprema.poruka, { status: priprema.status });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(sseDogadjaj("razgovor", { razgovorId: priprema.razgovorId })));

      const posalji = (dogadjaj: DogadjajAiKnjigovodje) => {
        const podaci =
          dogadjaj.tip === "alat"
            ? { naziv: dogadjaj.naziv }
            : dogadjaj.tip === "tekst"
              ? { deo: dogadjaj.deo }
              : dogadjaj.tip === "kraj"
                ? { porukaId: dogadjaj.porukaId }
                : { poruka: dogadjaj.poruka };
        controller.enqueue(encoder.encode(sseDogadjaj(dogadjaj.tip, podaci)));
      };

      try {
        await priprema.pokreniTok(posalji);
      } catch {
        // pokreniTok već hvata greške Anthropic poziva interno (emituje "greska" SSE događaj) - ovo je
        // SAMO poslednja odbrana za nešto zaista neočekivano, da tok uvek uredno zatvori konekciju.
        posalji({ tip: "greska", poruka: "AI knjigovođa trenutno nije dostupan, pokušaj ponovo malo kasnije." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}
