// Korak "Mejlovi banke 8c" (+ popravka) - CLI skripta: ceo lanac (plan -> AI mapa sa PRAVIM AI -> popuna sa
// LAŽNIM test podacima) nad jednim obrascem. Koristi se za ručnu proveru na pravim (praznim) Erste obrascima.
//
//   npm run obrasci:popuni -- <obrazac.pdf> --vrsta=<obavestenje_devizno|obavestenje_dinarsko|zahtev_prodaja_deviza> [--potpis] [--bez-maske]
//
// Izlaz: test-mejlovi/izlaz/<ime>-popunjen.pdf (van gita) + PNG pregled u screenshots/korak-mejlovi-8c/ (van
// gita, renderovano preko render-obrasca.ts - pdfjs-dist + @napi-rs/canvas). Pregled ima PODRAZUMEVANO
// prekriveno zaglavlje (popravka tačka 4 - obrasci često sadrže STVARNE lične podatke kao statičan tekst
// stranice, ne samo u popunjenim poljima) - --bez-maske je SAMO za ručnu lokalnu proveru, NIKAD podrazumevano.
import fs from "node:fs/promises";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { izvuciPlanObrasca } from "../src/lib/obrasci/plan-obrasca";
import { jeZadataVrstaObrasca, mapirajObrazac, ZADATE_VRSTE_OBRASCA, type VrstaObrasca } from "../src/lib/obrasci/mapa-obrasca";
import { JsonSkladisteMapaObrasca } from "../src/lib/obrasci/skladiste-mapa-json";
import { popuniObrazac, type PodaciZaPopunu } from "../src/lib/obrasci/popuni-obrazac";
import { formatirajDatumZaObrazac, formatirajIznosZaObrazac } from "../src/lib/obrasci/format-vrednosti";
import { maskirajZaglavlje, renderujStranicu } from "../src/lib/obrasci/render-obrasca";

const PUTANJA_IZLAZA = path.join(process.cwd(), "test-mejlovi", "izlaz");
const PUTANJA_SNIMAKA = path.join(process.cwd(), "screenshots", "korak-mejlovi-8c");
// Popravka 7, tačka 3 - SAMO za ovu razvojnu skriptu (NE za biblioteku): kad vizuelna provera posle popune
// odbije izlaz, ipak se pravi maskiran PNG pregled (radi lakšeg razvoja/dijagnostike), ali u OVOM posebnom
// podfolderu i sa ODBIJENO- prefiksom - da se taj pregled nikad ne pomeša sa izlazom spremnim za slanje.
const PUTANJA_SNIMAKA_ODBIJENO = path.join(process.cwd(), "screenshots", "korak-mejlovi-8c-potpis", "odbijeno");

// Jedna probna (NE prava) slika potpisa - obična crtana linija/tekst preko @napi-rs/canvas, isti alat kao
// za PNG pregled ispod. Pravi potpis se radi u Koraku 8d.
function napraviProbnuSlikuPotpisa(): Buffer {
  const canvas = createCanvas(200, 80);
  const ctx = canvas.getContext("2d");
  // Providna pozadina (popravka 5, tačka 3) - NAMERNO bez fillRect: @napi-rs/canvas kreira providan canvas
  // po podrazumevanju, a potpis sada ume da sleti PREKO natpisa sidra (videti izracunajKandidataPrekoNatpisa),
  // pa tekst ispod mora da ostane čitljiv.
  ctx.strokeStyle = "#1a3fa0";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, 60);
  ctx.bezierCurveTo(50, 10, 90, 70, 130, 30);
  ctx.bezierCurveTo(150, 10, 170, 50, 190, 20);
  ctx.stroke();
  return canvas.toBuffer("image/png");
}

// Test podaci (zadatak tačka 4) - SVI izmišljeni, očigledno lažni (nikad prava firma/račun/telefon).
function testPodaci(vrsta: VrstaObrasca): PodaciZaPopunu {
  const iznos = formatirajIznosZaObrazac(vrsta, 1919.97);
  return {
    naziv: "TEST PREDUZETNIK PR",
    telefon: "011/000-0000",
    maticni_broj: "00000000",
    iznos,
    neto_iznos: iznos,
    valuta: "EUR",
    devizni_racun: "908-0000000000000-00",
    tekuci_racun: "908-0000000000000-01",
    partija_knjizenja: "160-0000000000000-02",
    datum_zahteva: formatirajDatumZaObrazac(new Date()),
    sifra_osnova: "302",
    broj_fakture: "99/26-12",
    godina_fakture: "2026",
  };
}

async function main() {
  const argumenti = process.argv.slice(2);
  const putanjaObrasca = argumenti.find((a) => !a.startsWith("--"));
  const zeliPotpis = argumenti.includes("--potpis");
  const bezMaske = argumenti.includes("--bez-maske");
  const vrstaArg = argumenti.find((a) => a.startsWith("--vrsta="))?.slice("--vrsta=".length);

  if (!putanjaObrasca || !vrstaArg || !jeZadataVrstaObrasca(vrstaArg)) {
    console.error(
      `Upotreba: npm run obrasci:popuni -- <obrazac.pdf> --vrsta=<${ZADATE_VRSTE_OBRASCA.join("|")}> [--potpis] [--bez-maske]`,
    );
    process.exitCode = 1;
    return;
  }
  const ocekivanaVrsta = vrstaArg;

  const bajtovi = await fs.readFile(putanjaObrasca);
  const ime = path.basename(putanjaObrasca, path.extname(putanjaObrasca));

  console.log(`Obrazac: ${putanjaObrasca}`);
  console.log(`Zadata vrsta: ${ocekivanaVrsta}`);
  console.log("Izvlačim plan obrasca...");
  const plan = await izvuciPlanObrasca(bajtovi);
  console.log(`  stranica: ${plan.stranice.length}, polja: ${plan.polja.length}, ima polja: ${plan.imaPolja}`);

  console.log("Mapiram obrazac (pravi AI poziv)...");
  const skladiste = new JsonSkladisteMapaObrasca();
  const rezultatMape = await mapirajObrazac(bajtovi, plan, ocekivanaVrsta, { skladiste, ociKonSlikaPotpisa: zeliPotpis });

  console.log(`  otisak: ${(rezultatMape.otisak ?? "").slice(0, 8)}`);
  if (!rezultatMape.ok) {
    console.log(`  STATUS: treba_pomoc - ${rezultatMape.razlog}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  vrsta (zadata): ${rezultatMape.mapa.vrsta} | AI savet: ${rezultatMape.mapa.vrstaPredlogAi} (iz keša: ${rezultatMape.izCeKa})`);
  for (const [uloga, stavka] of Object.entries(rezultatMape.mapa.uloge)) {
    const cilj = stavka.cilj ? `${stavka.cilj.tip}${stavka.cilj.tip === "polje" ? ` "${stavka.cilj.ime}"` : ` (str.${stavka.cilj.stranica})`}` : "null";
    console.log(`    ${uloga}: ${cilj}, pouzdanost=${stavka.pouzdanost.toFixed(2)}`);
  }

  const podaci = testPodaci(rezultatMape.mapa.vrsta);
  if (zeliPotpis) podaci.potpisPng = napraviProbnuSlikuPotpisa();

  console.log("Popunjavam obrazac...");
  const { izlaz, provera } = await popuniObrazac(bajtovi, plan, rezultatMape.mapa, podaci);
  console.log(`  provera: ok=${provera.ok}, status=${provera.status}`);
  if (provera.vizuelnaProvera) {
    if (provera.vizuelnaProvera.ok) {
      console.log(`  vizuelna provera: pokrenuta, ${provera.vizuelnaProvera.stavke.filter((s) => s.naMestu).length}/${provera.vizuelnaProvera.stavke.length} na mestu`);
    } else {
      console.log(`  vizuelna provera: nije uspela - ${provera.vizuelnaProvera.razlog}`);
    }
  } else {
    console.log("  vizuelna provera: nije pokrenuta (nije bila potrebna)");
  }
  for (const napomena of provera.napomene) {
    console.log(`    ${napomena.ozbiljno ? "[OZBILJNO]" : "[napomena]"} ${napomena.poruka}`);
  }

  if (!provera.ok) {
    // Popravka 7, tačka 2/3: odluku o prolazu donosi vizuelna provera - kad padne, izlaz se NE nudi (ni PDF
    // ni "pravi" pregled). Pravi se SAMO maskiran PNG pregled u posebnom razvojnom folderu, jasno obeležen.
    await fs.mkdir(PUTANJA_SNIMAKA_ODBIJENO, { recursive: true });
    const putanjaOdbijenog = path.join(PUTANJA_SNIMAKA_ODBIJENO, `ODBIJENO-${ime}.png`);
    const { png } = await renderujStranicu(izlaz, 0);
    const konacanPng = bezMaske ? png : await maskirajZaglavlje(png, plan, 0, rezultatMape.mapa, undefined, izlaz);
    await fs.writeFile(putanjaOdbijenog, konacanPng);
    console.log(`ODBIJENO - vizuelna provera posle popune nije prošla. Izlaz NIJE za slanje.`);
    console.log(`Pregled ODBIJENOG izlaza (SAMO za razvoj, NIKAD ne slati): ${putanjaOdbijenog}`);
    process.exitCode = 1;
    return;
  }

  await fs.mkdir(PUTANJA_IZLAZA, { recursive: true });
  const putanjaIzlaza = path.join(PUTANJA_IZLAZA, `${ime}-popunjen.pdf`);
  await fs.writeFile(putanjaIzlaza, izlaz);
  console.log(`Izlaz: ${putanjaIzlaza}`);

  await fs.mkdir(PUTANJA_SNIMAKA, { recursive: true });
  const putanjaSnimka = path.join(PUTANJA_SNIMAKA, `${ime}.png`);
  const { png } = await renderujStranicu(izlaz, 0);
  const konacanPng = bezMaske ? png : await maskirajZaglavlje(png, plan, 0, rezultatMape.mapa, undefined, izlaz);
  await fs.writeFile(putanjaSnimka, konacanPng);
  console.log(`Pregled: ${putanjaSnimka}${bezMaske ? " (BEZ maske - samo za lokalnu proveru)" : " (zaglavlje maskirano)"}`);
}

main().catch((greska) => {
  console.error("GREŠKA:", greska);
  process.exitCode = 1;
});
