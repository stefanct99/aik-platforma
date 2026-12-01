// Ručno testiranje prijemne tačke za mejl sa rešenjem (Korak 10e-9) - servis koji stvarno prima mejlove
// još ne postoji, ova skripta ga simulira: čita fajl sa diska, pravi ISTI JSON oblik koji taj servis
// kasnije šalje (src/app/api/prijem-mejla/route.ts) i šalje ga pravom razvojnom serveru (aik_dev, port
// 3000 - NIKAD aik_test, zato nema proveriDaJeTestBaza kao scripts/e2e-db.ts). Tajna se čita iz env-a i
// NIKAD se ne ispisuje (zadatak tačka 7).
//
// Upotreba: npx tsx --env-file=.env.local scripts/simuliraj-mejl.ts <putanja-do-pdf-a> [--from adresa] [--to adresa] [--firma "<deo imena firme>"]
import { readFileSync } from "node:fs";
import path from "node:path";
import { mimeTipZa, prepoznajTipFajla } from "../src/lib/file-type";
import { composeInboundAddress } from "../src/lib/inbound-mail";

function procitajFlag(ime: string): string | undefined {
  const indeks = process.argv.indexOf(ime);
  if (indeks === -1) return undefined;
  return process.argv[indeks + 1];
}

async function main() {
  const putanja = process.argv[2];
  if (!putanja || putanja.startsWith("--")) {
    console.error(
      'Upotreba: npx tsx --env-file=.env.local scripts/simuliraj-mejl.ts <putanja-do-pdf-a> [--from adresa] [--to adresa] [--firma "<deo imena firme>"]',
    );
    process.exitCode = 1;
    return;
  }

  const tajna = process.env.INBOUND_MAIL_SECRET;
  if (!tajna) {
    console.error("INBOUND_MAIL_SECRET nije podešen u .env.local.");
    process.exitCode = 1;
    return;
  }

  const bajtovi = readFileSync(putanja);
  const prepoznat = prepoznajTipFajla(bajtovi);
  if (!prepoznat.ok) {
    console.error(prepoznat.razlog);
    process.exitCode = 1;
    return;
  }

  let to = procitajFlag("--to");
  let from = procitajFlag("--from");
  const firmaDeoImena = procitajFlag("--firma");

  if (firmaDeoImena || !to || !from) {
    // aik_dev (DATABASE_URL iz .env.local, NE DATABASE_URL_TEST).
    const { prisma } = await import("../src/lib/prisma");

    let biznis;
    if (firmaDeoImena) {
      // --firma "<deo imena>" - bira TAČNO JEDNU firmu čije ime sadrži taj tekst (bez razlike velikih/
      // malih slova). Nijedna ili više njih: ispiše SAMO imena pronađenih firmi (bez mejlova) i stane,
      // ne šalje ništa.
      const pronadjene = await prisma.business.findMany({
        where: { name: { contains: firmaDeoImena, mode: "insensitive" } },
        include: { owner: true },
      });
      if (pronadjene.length !== 1) {
        if (pronadjene.length === 0) {
          console.error(`Nijedna firma ne sadrži "${firmaDeoImena}" u imenu.`);
        } else {
          console.error(`Više firmi sadrži "${firmaDeoImena}" u imenu, budi precizniji:`);
          for (const f of pronadjene) console.error(`  - ${f.name}`);
        }
        process.exitCode = 1;
        await prisma.$disconnect();
        return;
      }
      biznis = pronadjene[0];
    } else {
      // Bez --firma: prvi korisnik sa firmom, isto kao da je Stefan jedini probni nalog na svom
      // računaru (zadatak tačka 7).
      biznis = await prisma.business.findFirst({ include: { owner: true } });
      if (!biznis) {
        console.error("Nema nijedne firme u aik_dev - napravi probni nalog (onboarding) pre ovoga.");
        process.exitCode = 1;
        await prisma.$disconnect();
        return;
      }
    }

    console.log(`Izabrana firma: ${biznis.name}`);
    to ??= composeInboundAddress(biznis.inboundSlug, biznis.inboundCode);
    from ??= biznis.owner.email;
    await prisma.$disconnect();
  }

  const telo = {
    to,
    from,
    subject: "Simulacija prijema (scripts/simuliraj-mejl.ts)",
    attachments: [
      {
        fileName: path.basename(putanja),
        mimeType: mimeTipZa(prepoznat.tip),
        contentBase64: bajtovi.toString("base64"),
      },
    ],
  };

  console.log(`Šaljem na http://localhost:3000/api/prijem-mejla (to=${to}, from=${from})...`);
  const odgovor = await fetch("http://localhost:3000/api/prijem-mejla", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-inbound-secret": tajna },
    body: JSON.stringify(telo),
  });

  const telo2 = await odgovor.text();
  console.log(`Status: ${odgovor.status}`);
  console.log(telo2);
}

main().catch((greska) => {
  console.error(greska);
  process.exitCode = 1;
});
