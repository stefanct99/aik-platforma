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
    // Korak "Mejlovi banke 2" je uklonio "nepoznat_posiljalac" (svaki pošiljalac koji nije vlasnik+PDF sad
    // ide u mejlBanke granu ispod). Ispravka (korisnikov zahtev): "previse_mejlova" - limit mejlova banke
    // na sat (mejl-banke-obrada-db.ts) je dostignut, mejl NIJE sačuvan - 429 (Too Many Requests).
    if (rezultat.razlog === "previse_mejlova") {
      return new NextResponse("Previše mejlova banke u poslednjem satu.", { status: 429 });
    }
    return new NextResponse("Nepoznata adresa.", { status: 404 });
  }

  // Korak "Mejlovi banke 2" (zadatak tačka 5): oblik odgovora za STARI tok (rešenje) je NEPROMENJEN -
  // "rezultati" se šalje TAČNO kao do sada. Novi tok (mejl banke) dodaje SAMO novo polje "mejlBanke",
  // razlikovano prisustvom tog polja - ništa se ne dodaje/oduzima iz starog oblika.
  if ("mejlBanke" in rezultat) {
    return NextResponse.json({ ok: true, mejlBanke: rezultat.mejlBanke }, { status: 200 });
  }
  // Korak 9j: Gmail-ov potvrdni mejl za prosleđivanje - odgovor NIKAD ne sadrži kod (upisan je, ekran
  // prosleđivanja ga čita preko /api/mejlovi-banke/gmail-potvrda, ne iz ovog odgovora).
  if ("gmailPotvrda" in rezultat) {
    return NextResponse.json({ ok: true, gmailPotvrda: true }, { status: 200 });
  }
  return NextResponse.json({ ok: true, rezultati: rezultat.rezultati }, { status: 200 });
}
