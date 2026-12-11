// Ručno testiranje toka "Mejlovi banke" sa PRAVIM AI čitanjem (dev alat, vlasnikov zahtev) - čita fajl iz
// test-mejlovi/ (format: Od:/Odgovor-na:(opciono)/Naslov:/prazan red/telo, opciono Prilog:, videti
// test-mejlovi/CITAJ_ME.md) i šalje ga ISTIM ulaznim tokom kao pravi mejl banke: POST /api/prijem-mejla
// (ista tajna iz .env.local, isti oblik tela kao e2e/mejlovi-banke-prijem-posaljiMejl.ts) - BEZ ikakvog
// test markera i BEZ FAKE_MEJL_BANKE_CITANJE (taj env nikad se ovde ne postavlja), pa AI poziv u
// mejl-banke-citanje(-kursa).ts ide stvarno. Čista logika (parser/zaštita "samo lokalno") je izdvojena u
// simuliraj-mejl-banke-logika.ts (testirano u .test.ts, bez mreže/baze/fs).
//
// Bezbednost (zadatak tačka 3): odbija da radi van lokalnog dev okruženja (proveriLokalnoOkruzenje - NE
// production, SAMO lokalna baza) i cilj je UVEK hardkodiran http://localhost:3000 (nikad konfigurabilno -
// ne postoji način da ovaj alat pozove bilo šta osim lokalnog servera). INBOUND_MAIL_SECRET se čita iz
// env-a i NIKAD se ne ispisuje, isto kao u scripts/simuliraj-mejl.ts.
//
// Upotreba: npm run mejl-banke:simuliraj -- <fajl-u-test-mejlovi/-ili-puna-putanja> [--firma "<deo imena>"]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { composeInboundAddress } from "../src/lib/inbound-mail";
import { parsirajMejlSimulatora, proveriLokalnoOkruzenje } from "./simuliraj-mejl-banke-logika";

const SERVER_URL = "http://localhost:3000";
const TEST_MEJLOVI_DIR = path.resolve(process.cwd(), "test-mejlovi");
const MANIFEST_PUTANJA = path.join(TEST_MEJLOVI_DIR, ".simulacije.json");

type ManifestStavka = { id: string; naslov: string; vreme: string };

function procitajFlag(ime: string): string | undefined {
  const indeks = process.argv.indexOf(ime);
  return indeks === -1 ? undefined : process.argv[indeks + 1];
}

function mimeTipZaPrilog(putanja: string): string | null {
  const ext = path.extname(putanja).toLowerCase();
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".txt") return "text/plain";
  return null;
}

function zabeleziUManifest(stavka: ManifestStavka): void {
  let postojece: ManifestStavka[] = [];
  if (existsSync(MANIFEST_PUTANJA)) {
    try {
      postojece = JSON.parse(readFileSync(MANIFEST_PUTANJA, "utf-8"));
    } catch {
      postojece = [];
    }
  }
  postojece.push(stavka);
  mkdirSync(TEST_MEJLOVI_DIR, { recursive: true });
  writeFileSync(MANIFEST_PUTANJA, JSON.stringify(postojece, null, 2));
}

async function main() {
  const provera = proveriLokalnoOkruzenje({ nodeEnv: process.env.NODE_ENV, databaseUrl: process.env.DATABASE_URL });
  if (!provera.ok) {
    console.error(`Odbijeno: ${provera.razlog}`);
    process.exitCode = 1;
    return;
  }

  const argPutanja = process.argv[2];
  if (!argPutanja || argPutanja.startsWith("--")) {
    console.error('Upotreba: npm run mejl-banke:simuliraj -- <fajl-u-test-mejlovi/> [--firma "<deo imena>"]');
    process.exitCode = 1;
    return;
  }

  // Dozvoljava i golo ime fajla (traži se u test-mejlovi/) i punu/relativnu putanju.
  let fajlPutanja = path.resolve(process.cwd(), argPutanja);
  if (!existsSync(fajlPutanja)) fajlPutanja = path.join(TEST_MEJLOVI_DIR, argPutanja);
  if (!existsSync(fajlPutanja)) {
    console.error(`Fajl ne postoji: ${argPutanja} (ni u korenu projekta ni u test-mejlovi/).`);
    process.exitCode = 1;
    return;
  }

  const parsirano = parsirajMejlSimulatora(readFileSync(fajlPutanja, "utf-8"));
  if (!parsirano.ok) {
    console.error(`Greška u formatu fajla: ${parsirano.greska}`);
    process.exitCode = 1;
    return;
  }
  const { od, odgovorNa, naslov, prilozi, telo } = parsirano.mejl;

  const tajna = process.env.INBOUND_MAIL_SECRET;
  if (!tajna) {
    console.error("INBOUND_MAIL_SECRET nije podešen u .env.local.");
    process.exitCode = 1;
    return;
  }

  const fajlFolder = path.dirname(fajlPutanja);
  const attachments: { fileName: string; mimeType: string; contentBase64: string }[] = [];
  for (const prilogPutanja of prilozi) {
    const punaPutanjaPriloga = path.resolve(fajlFolder, prilogPutanja);
    const mimeType = mimeTipZaPrilog(punaPutanjaPriloga);
    if (!mimeType) {
      console.error(`Prilog "${prilogPutanja}" mora biti .pdf ili .txt.`);
      process.exitCode = 1;
      return;
    }
    if (!existsSync(punaPutanjaPriloga)) {
      console.error(`Prilog ne postoji: ${punaPutanjaPriloga}`);
      process.exitCode = 1;
      return;
    }
    attachments.push({
      fileName: path.basename(punaPutanjaPriloga),
      mimeType,
      contentBase64: readFileSync(punaPutanjaPriloga).toString("base64"),
    });
  }

  // aik_dev (DATABASE_URL iz .env.local) - bira firmu ISTIM obrascem kao scripts/simuliraj-mejl.ts
  // (--firma "<deo imena>" bira tačno jednu, bez toga prva firma u bazi - zadatak: "na firmu vlasnika").
  const { prisma } = await import("../src/lib/prisma");
  const firmaDeoImena = procitajFlag("--firma");
  let biznis: { id: string; name: string; inboundSlug: string; inboundCode: string };
  if (firmaDeoImena) {
    const pronadjene = await prisma.business.findMany({
      where: { name: { contains: firmaDeoImena, mode: "insensitive" } },
      select: { id: true, name: true, inboundSlug: true, inboundCode: true },
    });
    if (pronadjene.length !== 1) {
      if (pronadjene.length === 0) console.error(`Nijedna firma ne sadrži "${firmaDeoImena}" u imenu.`);
      else {
        console.error(`Više firmi sadrži "${firmaDeoImena}" u imenu, budi precizniji:`);
        for (const f of pronadjene) console.error(`  - ${f.name}`);
      }
      process.exitCode = 1;
      await prisma.$disconnect();
      return;
    }
    biznis = pronadjene[0];
  } else {
    const prva = await prisma.business.findFirst({
      select: { id: true, name: true, inboundSlug: true, inboundCode: true },
    });
    if (!prva) {
      console.error("Nema nijedne firme u aik_dev - napravi probni nalog (onboarding) pre ovoga.");
      process.exitCode = 1;
      await prisma.$disconnect();
      return;
    }
    biznis = prva;
  }
  console.log(`Firma: ${biznis.name}`);

  const to = composeInboundAddress(biznis.inboundSlug, biznis.inboundCode);
  // "Odgovor-na:" nema posebno polje u ulaznom JSON-u (telo mora da ga sadrži - AI ga čita iz TEKSTA,
  // isto kao iz pravog mejla, polje "odgovoriNa" u mejl-banke-citanje.ts).
  const teloZaSlanje = odgovorNa
    ? `${telo}\n\nMolimo pošaljite odgovor i dodatnu dokumentaciju na adresu: ${odgovorNa}.`
    : telo;

  console.log(`Šaljem "${naslov}" od ${od} na ${SERVER_URL}/api/prijem-mejla (stvaran AI poziv)...`);
  const odgovor = await fetch(`${SERVER_URL}/api/prijem-mejla`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-inbound-secret": tajna },
    body: JSON.stringify({ to, from: od, subject: naslov, text: teloZaSlanje, attachments }),
  });

  const sirovOdgovor = await odgovor.text();
  if (!odgovor.ok) {
    console.error(`Server je odbio zahtev (status ${odgovor.status}): ${sirovOdgovor}`);
    process.exitCode = 1;
    await prisma.$disconnect();
    return;
  }

  let json: { ok: true; mejlBanke?: { ishod: string; bankEmailId?: string } };
  try {
    json = JSON.parse(sirovOdgovor);
  } catch {
    console.error(`Neočekivan odgovor servera: ${sirovOdgovor}`);
    process.exitCode = 1;
    await prisma.$disconnect();
    return;
  }

  if (!json.mejlBanke) {
    console.log("Mejl je obrađen starim tokom (rešenje Poreske uprave), ne tokom 'Mejlovi banke'.");
    console.log(sirovOdgovor);
    await prisma.$disconnect();
    return;
  }

  const ishod = json.mejlBanke;
  if (ishod.ishod === "previse_mejlova") {
    console.error("Previše mejlova banke u poslednjem satu (limit po firmi) - mejl NIJE sačuvan.");
    process.exitCode = 1;
    await prisma.$disconnect();
    return;
  }

  const bankEmailId = ishod.bankEmailId as string;
  const red = await prisma.bankEmail.findUnique({
    where: { id: bankEmailId },
    select: { kind: true, status: true, clientId: true, invoiceId: true, staSamUradio: true },
  });
  await prisma.$disconnect();

  console.log("");
  console.log(`Ishod: ${ishod.ishod === "duplikat" ? "duplikat (već postoji)" : "sačuvano"}`);
  if (red) {
    console.log(`Tip (kind): ${red.kind}`);
    console.log(`Status: ${red.status}`);
    console.log(`Klijent povezan: ${red.clientId ? "da" : "ne"}`);
    console.log(`Faktura povezana: ${red.invoiceId ? "da" : "ne"}`);
    console.log("Šta je sistem uradio:");
    for (const stavka of red.staSamUradio as string[]) console.log(`  - ${stavka}`);
  }
  console.log(`Id mejla: ${bankEmailId}`);
  console.log(`Link: ${SERVER_URL}/mejlovi-banke/${bankEmailId}`);

  zabeleziUManifest({ id: bankEmailId, naslov, vreme: new Date().toISOString() });
}

main().catch((greska) => {
  console.error(greska);
  process.exitCode = 1;
});
