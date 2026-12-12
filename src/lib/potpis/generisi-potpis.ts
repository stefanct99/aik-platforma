// Mejlovi banke, Korak 8d ("Dodaj potpis" -> "Ukucaj ime", Mb17/PhMb17) - server generiše PNG od imena i
// izabranog stila preko @napi-rs/canvas (isti alat kao render-obrasca.ts/popuni-obrazac.ts, OVDE nezavisna
// upotreba - registruje SVOJE fontove, ne dira NotoSans iz src/lib/obrasci/fonts/). Providna pozadina,
// tamnoplava tinta #1F2A6B (zadatak), isečen na ivice teksta preko TextMetrics.actualBoundingBox* (tačnije
// i jeftinije od skeniranja piksela - @napi-rs/canvas ga podržava, videti izveštaj).
import path from "node:path";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { FONT_FAJL_PO_STILU, NAZIV_FONTA_PO_STILU, type StilPotpisa } from "./stilovi";

export const TINTA_POTPISA = "#1F2A6B";

const PUTANJA_FONTOVA = path.join(process.cwd(), "src", "lib", "potpis", "fonts");

// Veličina fonta pri generisanju (dovoljno visoka rezolucija da potpis ostane oštar posle utiskivanja u
// obrazac) - validacija/normalizacija posle (validacija-png.ts) ionako ograničava najdužu stranicu na
// 600px, ovo je samo polazna rezolucija pre tog koraka.
const VELICINA_FONTA_PX = 160;
const MARGINA_RAZMERA = 0.14;

let fontoviRegistrovani = false;
function osigurajFontoveRegistrovane(): void {
  if (fontoviRegistrovani) return;
  for (const stil of Object.keys(FONT_FAJL_PO_STILU) as StilPotpisa[]) {
    GlobalFonts.registerFromPath(path.join(PUTANJA_FONTOVA, FONT_FAJL_PO_STILU[stil]), NAZIV_FONTA_PO_STILU[stil]);
  }
  fontoviRegistrovani = true;
}

// Ime i prezime za potpis - prazno (posle trim-a) je greška provereno u actions.ts/potpis-db.ts, ovde se
// ne proverava ponovo (čista funkcija: isti ulaz, isti izlaz, bez pristupa bazi/sesiji).
export function generisiPotpisOdImena(ime: string, stil: StilPotpisa): Buffer {
  osigurajFontoveRegistrovane();
  const font = `${VELICINA_FONTA_PX}px "${NAZIV_FONTA_PO_STILU[stil]}"`;

  const merna = createCanvas(10, 10).getContext("2d");
  merna.font = font;
  const metrika = merna.measureText(ime);

  const margina = Math.round(VELICINA_FONTA_PX * MARGINA_RAZMERA);
  const sirinaTeksta = Math.ceil(metrika.actualBoundingBoxLeft + metrika.actualBoundingBoxRight);
  const visinaTeksta = Math.ceil(metrika.actualBoundingBoxAscent + metrika.actualBoundingBoxDescent);

  const canvas = createCanvas(sirinaTeksta + margina * 2, visinaTeksta + margina * 2);
  const ctx = canvas.getContext("2d");
  // Providna pozadina (isti princip kao napraviProbnuSlikuPotpisa u scripts/popuni-obrazac.ts) - NAMERNO
  // bez fillRect.
  ctx.font = font;
  ctx.fillStyle = TINTA_POTPISA;
  ctx.fillText(ime, margina + metrika.actualBoundingBoxLeft, margina + metrika.actualBoundingBoxAscent);

  return canvas.toBuffer("image/png");
}
