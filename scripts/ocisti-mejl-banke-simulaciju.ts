// npm run mejl-banke:ocisti - briše SAMO redove koje je scripts/simuliraj-mejl-banke.ts napravio. Redovi
// simulatora se pouzdano prepoznaju preko lokalnog manifesta test-mejlovi/.simulacije.json (id svakog
// BankEmail reda koji je simulator stvorio, upisan ODMAH posle uspešnog slanja) - NE preko nagađanja po
// sadržaju (subject/sender), da se nikad ne bi dirnuli stvarni podaci. Isti obrazac kao svuda u ovoj
// sesiji za čišćenje probnih redova: prikaži redove, traži potvrdu, obriši TAČAN prikazan broj, staj ako
// se razlikuje (ponovna provera neposredno pre brisanja).
//
// Upotreba: npm run mejl-banke:ocisti
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { proveriLokalnoOkruzenje } from "./simuliraj-mejl-banke-logika";

const MANIFEST_PUTANJA = path.resolve(process.cwd(), "test-mejlovi", ".simulacije.json");

type ManifestStavka = { id: string; naslov: string; vreme: string };

async function main() {
  const provera = proveriLokalnoOkruzenje({ nodeEnv: process.env.NODE_ENV, databaseUrl: process.env.DATABASE_URL });
  if (!provera.ok) {
    console.error(`Odbijeno: ${provera.razlog}`);
    process.exitCode = 1;
    return;
  }

  if (!existsSync(MANIFEST_PUTANJA)) {
    console.log("Nema zabeleženih simulacija za brisanje (test-mejlovi/.simulacije.json ne postoji).");
    return;
  }

  let manifest: ManifestStavka[];
  try {
    manifest = JSON.parse(readFileSync(MANIFEST_PUTANJA, "utf-8"));
  } catch {
    console.error("test-mejlovi/.simulacije.json nije ispravan JSON - ništa nije obrisano.");
    process.exitCode = 1;
    return;
  }

  if (manifest.length === 0) {
    console.log("Manifest je prazan - nema šta da se obriše.");
    return;
  }

  const { prisma } = await import("../src/lib/prisma");
  const ids = manifest.map((s) => s.id);
  const redovi = await prisma.bankEmail.findMany({
    where: { id: { in: ids } },
    select: { id: true, subject: true, kind: true, status: true },
  });

  console.log(`Redovi zabeleženi u manifestu (${manifest.length}):`);
  for (const stavka of manifest) {
    const red = redovi.find((r) => r.id === stavka.id);
    console.log(
      red
        ? `  - ${red.id}  [${red.kind}/${red.status}]  "${red.subject}"  (${stavka.vreme})`
        : `  - ${stavka.id}  (NE POSTOJI VIŠE U BAZI - preskačem)  (${stavka.vreme})`,
    );
  }
  console.log(`\nU bazi je pronađeno ${redovi.length} od ${manifest.length} zabeleženih redova.`);

  if (redovi.length === 0) {
    console.log("Ništa za brisanje - čistim manifest.");
    writeFileSync(MANIFEST_PUTANJA, JSON.stringify([], null, 2));
    await prisma.$disconnect();
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const odgovor = await rl.question(`Obrisati tačno ovih ${redovi.length} redova? (da/ne): `);
  rl.close();
  if (odgovor.trim().toLowerCase() !== "da") {
    console.log("Prekinuto - ništa nije obrisano.");
    await prisma.$disconnect();
    return;
  }

  // Ponovna provera NEPOSREDNO pre brisanja - sprečava brisanje ako se broj redova promenio između
  // prikaza i potvrde (zadatak: "briše tačan prikazan broj i staje ako se razlikuje").
  const svezoNadjeni = await prisma.bankEmail.findMany({ where: { id: { in: ids } }, select: { id: true } });
  if (svezoNadjeni.length !== redovi.length) {
    console.error(
      `Broj redova se promenio između prikaza (${redovi.length}) i brisanja (${svezoNadjeni.length}) - STAJEM, ništa nije obrisano. Pokreni ponovo.`,
    );
    process.exitCode = 1;
    await prisma.$disconnect();
    return;
  }

  const rezultat = await prisma.bankEmail.deleteMany({ where: { id: { in: ids } } });
  console.log(`Obrisano redova: ${rezultat.count}`);
  await prisma.$disconnect();

  writeFileSync(MANIFEST_PUTANJA, JSON.stringify([], null, 2));
  console.log("Manifest očišćen.");
}

main().catch((greska) => {
  console.error(greska);
  process.exitCode = 1;
});
