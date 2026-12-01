// Prijemna tačka za mejl sa rešenjem Poreske uprave (Korak 10e-9) - ruta ostaje TANKA (samo HTTP
// provere/oblik odgovora), stvarna logika je u src/lib/prijem-mejla-db.ts. Servis koji stvarno prima
// mejlove još ne postoji - zato se ruta brani SAMO tajnim zaglavljem (x-inbound-secret), ne sesijom
// (nema ulogovanog korisnika, zadatak tačka 1).
import { NextResponse } from "next/server";
import {
  NAJVECA_VELICINA_TELA_BAJTOVA,
  obradiPrijemMejla,
  proveriInboundSecret,
  raspakujTeloPrijemaMejla,
} from "@/lib/prijem-mejla-db";

export async function POST(request: Request) {
  const tajna = process.env.INBOUND_MAIL_SECRET;
  if (!tajna) {
    // Zadatak tačka 1: promenljiva nije podešena - ruta ne radi ništa (ni proveru tela), 503.
    return new NextResponse("Prijem mejla nije podešen.", { status: 503 });
  }

  // Jeftina provera PRE čitanja tela (zaglavlje, bez baferovanja) - stvaran sadržaj se proverava ispod
  // kao bezbednosna mreža (content-length može nedostajati ili lagati).
  const najavljenaVelicina = Number(request.headers.get("content-length") ?? "0");
  if (najavljenaVelicina > NAJVECA_VELICINA_TELA_BAJTOVA) {
    return new NextResponse("Telo zahteva je preveliko.", { status: 413 });
  }

  if (!proveriInboundSecret(request.headers.get("x-inbound-secret"), tajna)) {
    return new NextResponse("Neispravna ili nedostajuća tajna.", { status: 401 });
  }

  const sirovoTelo = await request.arrayBuffer();
  if (sirovoTelo.byteLength > NAJVECA_VELICINA_TELA_BAJTOVA) {
    return new NextResponse("Telo zahteva je preveliko.", { status: 413 });
  }

  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(sirovoTelo).toString("utf-8"));
  } catch {
    return new NextResponse("Telo zahteva nije ispravan JSON.", { status: 400 });
  }

  const telo = raspakujTeloPrijemaMejla(json);
  if (!telo) {
    return new NextResponse("Telo zahteva nema očekivan oblik.", { status: 400 });
  }

  const rezultat = await obradiPrijemMejla(telo);
  if (!rezultat.ok) {
    if (rezultat.razlog === "nepoznata_adresa") {
      return new NextResponse("Nepoznata adresa.", { status: 404 });
    }
    // "nepoznat_posiljalac" - zadatak tačka 3: 200, ništa se ne čuva/troši.
    return NextResponse.json({ ok: false, razlog: rezultat.razlog }, { status: 200 });
  }

  return NextResponse.json({ ok: true, rezultati: rezultat.rezultati }, { status: 200 });
}
