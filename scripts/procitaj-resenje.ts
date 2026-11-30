// Ručna provera AI čitanja rešenja (Korak 10e-2) - poziva ISTI kod kao aplikacija
// (src/lib/resenje-citanje.ts) nad fajlom sa tvog računa i ispisuje rezultat u Terminal.
// Pošto fajl sadrži lične podatke (PIB, iznosi...), ova skripta NIŠTA ne čuva u bazu ni na disk -
// ne pravi TaxDocumentUpload red, ne poziva storage sloj, ne upisuje log sa sadržajem.
//
// Upotreba: npm run procitaj-resenje -- /putanja/do/resenje.pdf
import { readFileSync } from "node:fs";
import { ekstenzijaZaTip, mimeTipZa, prepoznajTipFajla } from "../src/lib/file-type";
import { procitajResenje } from "../src/lib/resenje-citanje";

async function main() {
  const putanja = process.argv[2];
  if (!putanja) {
    console.error("Upotreba: npm run procitaj-resenje -- /putanja/do/resenje.pdf");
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
  console.log(`Prepoznat tip (iz sadržaja): ${ekstenzijaZaTip(prepoznat.tip)} (${mimeTipZa(prepoznat.tip)})`);

  const rezultat = await procitajResenje(bajtovi, mimeTipZa(prepoznat.tip));
  if (!rezultat.ok) {
    console.error(`Čitanje nije uspelo: ${rezultat.razlog}`);
    process.exitCode = 1;
    return;
  }

  console.log("Pročitano:");
  console.log(`  Vrsta dokumenta: ${rezultat.rezultat.vrstaDokumenta}`);
  console.log(`  Godina: ${rezultat.rezultat.godina ?? "(nije pročitano)"}`);
  console.log(`  PIB: ${rezultat.rezultat.pib ?? "(nije pročitano)"}`);
  for (const [vrsta, stavka] of Object.entries(rezultat.rezultat.stavke)) {
    console.log(`  ${vrsta}:`);
    console.log(
      `    mesečni iznos (para): ${stavka.mesecniIznosPara ?? "(nije pročitano)"}`,
    );
    console.log(`    račun primaoca: ${stavka.racunPrimaoca ?? "(nije pročitano)"}`);
    console.log(`    poziv na broj: ${stavka.pozivNaBroj ?? "(nije pročitano)"}`);
    console.log(`    treba ručna provera: ${stavka.trebaRucnuProveru ? "da" : "ne"}`);
  }
}

main().catch((greska) => {
  console.error(greska);
  process.exitCode = 1;
});
