// Korak "Mejlovi banke 8c popravka" - renderovanje PDF stranice u sliku (pdfjs-dist + @napi-rs/canvas, ISTI
// alat kao dosadašnji CLI pregled - pdfjs-dist već deklariše @napi-rs/canvas kao opcionu zavisnost za Node
// render, pdftoppm nije dostupan na ovoj mašini). Upotrebe:
//  1) obične (bez oznaka) slike - ljudski pregled (CLI skripta) i "vizuelna provera posle popune" (AI poziv).
//  2) slike sa NUMERISANIM OKVIRIMA oko SVAKE tekstualne stavke I SVAKE detektovane ćelije tabele - šalju se
//     AI-ju za ravne obrasce (bez AcroForm polja) da bi AI mogao da odgovori "stavka N, odnos" ili "ćelija N"
//     umesto sirovih koordinata (zadatak tačka 2). Okvir/broj stavke se crta isključivo na osnovu POLOŽAJA
//     stavke iz plana - radi i kad je sam tekst stavke nečitljiv za program (kodiran font).
//  3) detekcija ćelija tabele (popravka 2, tačka 1) - RASTERSKI pristup: renderuj stranicu pri većoj
//     rezoluciji, nađi duge horizontalne/vertikalne tamne linije (sa tolerancijom na antialiasing-prekide),
//     spoji bliske u jedinstvene linije, pa za svaki par susednih h/v linija proveri da li SVE ČETIRI ivice
//     implicirane ćelije stvarno imaju mastilo (ink) duž cele dužine - time se izbegavaju "fantomske" ćelije
//     od linija koje pripadaju NEPOVEZANIM okvirima na strani (npr. "Broj kreditne prijave" okvir i glavna
//     tabela). Izabran rasterski (ne pdfjs operator-lista) pristup jer mora da radi i kad su linije
//     nacrtane kao slika, ne samo kao vektorski potezi - probano na oba Priliv_* obrasca (dinarsko
//     obaveštenje), potvrđeno da radi na oba.
import { createCanvas, type SKRSContext2D } from "@napi-rs/canvas";
import type { PlanObrasca, PravougaonikPlana, StranicaPlana, TekstStavkaPlana } from "./plan-obrasca";
import type { MapaObrasca } from "./mapa-obrasca";

export type RenderovanaStranica = { stranica: number; png: Buffer; sirinaPiksela: number; visinaPiksela: number };

const PODRAZUMEVANA_SKALA = 1.5;

export type CelijaTabele = PravougaonikPlana & { stranica: number };

async function otvoriDokument(bajtovi: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjs.getDocument({ data: new Uint8Array(bajtovi) });
}

// pdfjs-dist (ova verzija) nema convertToViewportRectangle - samo convertToViewportPoint za POJEDINAČNE
// tačke. Dve ugaone tačke pravougaonika su dovoljne (viewport transformacija je afina).
function pravougaonikUViewport(
  viewport: { convertToViewportPoint(x: number, y: number): number[] },
  x: number,
  y: number,
  x2: number,
  y2: number,
): [number, number, number, number] {
  const [vx1, vy1] = viewport.convertToViewportPoint(x, y);
  const [vx2, vy2] = viewport.convertToViewportPoint(x2, y2);
  return [vx1, vy1, vx2, vy2];
}

export async function renderujStranicu(
  bajtovi: Buffer,
  brojStranice: number,
  skala = PODRAZUMEVANA_SKALA,
): Promise<RenderovanaStranica> {
  const zadatak = await otvoriDokument(bajtovi);
  try {
    const dokument = await zadatak.promise;
    const strana = await dokument.getPage(brojStranice + 1);
    const viewport = strana.getViewport({ scale: skala });
    const canvas = createCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext("2d");
    await strana.render({ canvas: null, canvasContext: ctx as never, viewport }).promise;
    return { stranica: brojStranice, png: canvas.toBuffer("image/png"), sirinaPiksela: viewport.width, visinaPiksela: viewport.height };
  } finally {
    await zadatak.destroy();
  }
}

// Numerisani okviri (zadatak tačka 2) - GLOBALNI redni broj (1-based) kroz CEO plan.tekstualneStavke niz,
// da brojevi ostanu jedinstveni i kad obrazac ima više stranica. AI dobija ISTI broj u odgovoru
// ("stavka": <broj>), kod ga koristi kao (broj - 1) indeks nazad u plan.tekstualneStavke. Ćelije tabele
// (popravka 2, tačka 2) dobijaju SVOJ, odvojen niz brojeva ("C<broj>", PLAVO) - AI ih koristi kao
// (broj - 1) indeks nazad u "celije" nizu (isti redosled - vrh-dole, levo-desno).
export async function renderujSaNumerisanimOkvirima(
  bajtovi: Buffer,
  plan: PlanObrasca,
  celije: CelijaTabele[] = [],
  skala = PODRAZUMEVANA_SKALA,
): Promise<RenderovanaStranica[]> {
  const zadatak = await otvoriDokument(bajtovi);
  try {
    const dokument = await zadatak.promise;
    const rezultat: RenderovanaStranica[] = [];

    for (let i = 0; i < dokument.numPages; i++) {
      const strana = await dokument.getPage(i + 1);
      const viewport = strana.getViewport({ scale: skala });
      const canvas = createCanvas(viewport.width, viewport.height);
      const ctx = canvas.getContext("2d");
      await strana.render({ canvas: null, canvasContext: ctx as never, viewport }).promise;

      nacrtajOkvire(ctx as unknown as SKRSContext2D, plan, i, viewport);
      nacrtajOkvireCelija(ctx as unknown as SKRSContext2D, celije, i, viewport);

      rezultat.push({ stranica: i, png: canvas.toBuffer("image/png"), sirinaPiksela: viewport.width, visinaPiksela: viewport.height });
    }
    return rezultat;
  } finally {
    await zadatak.destroy();
  }
}

function nacrtajOkvire(
  ctx: SKRSContext2D,
  plan: PlanObrasca,
  brojStranice: number,
  viewport: { convertToViewportPoint(x: number, y: number): number[] },
): void {
  ctx.lineWidth = 1.5;
  ctx.font = "bold 11px sans-serif";
  for (let indeks = 0; indeks < plan.tekstualneStavke.length; indeks++) {
    const s = plan.tekstualneStavke[indeks];
    if (s.stranica !== brojStranice) continue;

    const [vx1, vy1, vx2, vy2] = pravougaonikUViewport(viewport, s.x, s.y, s.x + s.sirina, s.y + s.visina);
    const rx = Math.min(vx1, vx2);
    const ry = Math.min(vy1, vy2);
    const rw = Math.max(Math.abs(vx2 - vx1), 2);
    const rh = Math.max(Math.abs(vy2 - vy1), 2);

    ctx.strokeStyle = "#e3342f";
    ctx.strokeRect(rx, ry, rw, rh);

    const oznaka = String(indeks + 1);
    const sirinaOznake = Math.max(ctx.measureText(oznaka).width + 4, 14);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(rx, Math.max(ry - 13, 0), sirinaOznake, 13);
    ctx.fillStyle = "#e3342f";
    ctx.fillText(oznaka, rx + 2, Math.max(ry - 2, 10));
  }
}

// Okviri ćelija tabele - PLAVO (druga boja od crvenih okvira stavki), oznaka u DONJEM-desnom uglu ćelije
// (natpisi obično sede u gornjem delu ćelije, ovako se oznake ređe preklapaju).
function nacrtajOkvireCelija(
  ctx: SKRSContext2D,
  celije: CelijaTabele[],
  brojStranice: number,
  viewport: { convertToViewportPoint(x: number, y: number): number[] },
): void {
  ctx.lineWidth = 1.5;
  ctx.font = "bold 11px sans-serif";
  for (let indeks = 0; indeks < celije.length; indeks++) {
    const c = celije[indeks];
    if (c.stranica !== brojStranice) continue;

    const [vx1, vy1, vx2, vy2] = pravougaonikUViewport(viewport, c.x, c.y, c.x + c.sirina, c.y + c.visina);
    const rx = Math.min(vx1, vx2);
    const ry = Math.min(vy1, vy2);
    const rw = Math.max(Math.abs(vx2 - vx1), 2);
    const rh = Math.max(Math.abs(vy2 - vy1), 2);

    ctx.strokeStyle = "#1d4ed8";
    ctx.strokeRect(rx, ry, rw, rh);

    const oznaka = `C${indeks + 1}`;
    const sirinaOznake = Math.max(ctx.measureText(oznaka).width + 4, 20);
    const lx = Math.max(rx + rw - sirinaOznake, rx);
    const ly = Math.max(ry + rh - 13, ry);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(lx, ly, sirinaOznake, 13);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillText(oznaka, lx + 2, ly + 11);
  }
}

// --- Detekcija ćelija tabele (popravka 2, tačka 1) -------------------------------------------------------
const SKALA_DETEKCIJE_CELIJA = 3;
const PRAG_INK = 15; // "belina" (odstupanje od #fff) > PRAG_INK znači piksel nije skoro-bela pozadina
const GAP_TOLERANCIJA = 10; // piksela - koliko uzastopnih ne-ink piksela se toleriše unutar JEDNOG potega
const MIN_DUZINA_H_RAZMERA = 0.4; // horizontalna linija mora pokrivati bar ovaj udeo širine slike
const TOLERANCIJA_GRUPISANJA = 5; // piksela - bliske kandidat-linije se spajaju u jednu
const PRAG_POKRIVENOSTI_IVICE = 0.7; // udeo ink piksela duž ivice implicirane ćelije da bi se ćelija prihvatila
const MIN_SIRINA_CELIJE = 10; // PDF tačke - odbacuje sitne geometrijske artefakte (npr. oznaka/pečat podela)
const MIN_VISINA_CELIJE = 10;

function belinaPiksela(data: Uint8ClampedArray, idx: number): number {
  return Math.max(255 - data[idx], 255 - data[idx + 1], 255 - data[idx + 2]);
}

// Najduži horizontalni potez "ink" piksela u redu y (sa tolerancijom na antialiasing-prekide) - koristi se
// SAMO za globalnu h-linija detekciju (vidi komentar uz detektujCelijeTabele za zašto su v-linije lokalne
// po redu, ne globalne).
function najduziHorizontalniRun(data: Uint8ClampedArray, sirina: number, y: number, prag: number): number {
  let najduzi = 0;
  let trenutni = 0;
  let gap = 0;
  for (let x = 0; x < sirina; x++) {
    const idx = (y * sirina + x) * 4;
    if (belinaPiksela(data, idx) > prag) {
      trenutni += gap + 1;
      gap = 0;
    } else {
      gap++;
      if (gap > GAP_TOLERANCIJA) {
        najduzi = Math.max(najduzi, trenutni);
        trenutni = 0;
        gap = 0;
      }
    }
  }
  return Math.max(najduzi, trenutni);
}

function udeoInkaNaSegmentu(
  data: Uint8ClampedArray,
  sirina: number,
  osa: "h" | "v",
  fiksnaKoord: number,
  pocetak: number,
  kraj: number,
  prag: number,
): number {
  // fiksnaKoord dolazi iz grupisiPozicije (prosek grupe piksela) i MOŽE biti neceo broj (npr. 299.5) - mora
  // se zaokružiti PRE ulaska u indeksnu aritmetiku, inače (fiksnaKoord * sirina) "pomera" ceo red/kolonu za
  // deo piksela i čitanje "curi" u susedni red (otkriveno empirijski: sintetička gusta tabela je davala 0.26
  // pokrivenosti ivice za tačnu, potpuno nacrtanu liniju - uzrok je bio baš ovo nerazokruženo fiksnaKoord).
  const fiksna = Math.round(fiksnaKoord);
  const duzina = Math.max(kraj - pocetak, 1);
  let ink = 0;
  for (let t = Math.round(pocetak); t < Math.round(kraj); t++) {
    const idx = osa === "h" ? (fiksna * sirina + t) * 4 : (t * sirina + fiksna) * 4;
    if (belinaPiksela(data, idx) > prag) ink++;
  }
  return ink / duzina;
}

function grupisiPozicije(pozicije: number[], tolerancija: number): number[] {
  const sortirano = [...pozicije].sort((a, b) => a - b);
  const grupe: number[][] = [];
  for (const p of sortirano) {
    const poslednjaGrupa = grupe[grupe.length - 1];
    if (poslednjaGrupa && p - poslednjaGrupa[poslednjaGrupa.length - 1] <= tolerancija) poslednjaGrupa.push(p);
    else grupe.push([p]);
  }
  return grupe.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
}

// Detektuje ćelije tabele na SVIM stranicama - rasterski pristup (vidi komentar na vrhu fajla). Vraća
// ćelije u PDF prostoru (isti konvenciju kao PravougaonikPlana), u redosledu čitanja (vrh-dole, levo-desno)
// - taj redosled koristi i AI (broj ćelije = 1-based indeks u ovom nizu) i kod (razresiCilj u
// mapa-obrasca.ts). Čisto geometrijski - ne zavisi od čitljivosti teksta (zaglavlja mogu biti nečitljiva ili
// slika).
export async function detektujCelijeTabele(
  bajtovi: Buffer,
  stranice: StranicaPlana[],
  skala = SKALA_DETEKCIJE_CELIJA,
): Promise<CelijaTabele[]> {
  const zadatak = await otvoriDokument(bajtovi);
  try {
    const dokument = await zadatak.promise;
    const celije: CelijaTabele[] = [];

    for (let i = 0; i < Math.min(dokument.numPages, stranice.length); i++) {
      const strana = await dokument.getPage(i + 1);
      const viewport = strana.getViewport({ scale: skala });
      const sirina = Math.ceil(viewport.width);
      const visina = Math.ceil(viewport.height);
      const canvas = createCanvas(sirina, visina);
      const ctx = canvas.getContext("2d");
      await strana.render({ canvas: null, canvasContext: ctx as never, viewport }).promise;
      const data = ctx.getImageData(0, 0, sirina, visina).data;

      const hKandidati: number[] = [];
      for (let y = 0; y < visina; y++) {
        if (najduziHorizontalniRun(data, sirina, y, PRAG_INK) >= sirina * MIN_DUZINA_H_RAZMERA) hKandidati.push(y);
      }
      const hLinije = grupisiPozicije(hKandidati, TOLERANCIJA_GRUPISANJA);

      for (let r = 0; r < hLinije.length - 1; r++) {
        const yGore = hLinije[r];
        const yDole = hLinije[r + 1];
        if (yDole - yGore < 4) continue;

        // v-linije se traže LOKALNO za OVAJ red (ne globalno kroz celu stranicu) - globalna v-detekcija
        // meša kolone iz NEPOVEZANIH delova strane (probano na oba Priliv_* obrasca: globalni pristup je
        // davao 0 ćelija jer su kandidati bili lokalni za SVAKI red posebno, pa se retko poklapali sa
        // susednim redom pri proveri svih 4 ivica). Zahtev: ink mora pokrivati bar PRAG_POKRIVENOSTI_IVICE
        // CELE visine OVOG reda (ne bilo gde na strani).
        const vKandidatiReda: number[] = [];
        for (let x = 0; x < sirina; x++) {
          if (udeoInkaNaSegmentu(data, sirina, "v", x, yGore, yDole, PRAG_INK) >= PRAG_POKRIVENOSTI_IVICE) vKandidatiReda.push(x);
        }
        const vLinijeReda = grupisiPozicije(vKandidatiReda, TOLERANCIJA_GRUPISANJA);
        if (vLinijeReda.length < 2) continue;

        for (let k = 0; k < vLinijeReda.length - 1; k++) {
          const xLevo = vLinijeReda[k];
          const xDesno = vLinijeReda[k + 1];
          if (xDesno - xLevo < 4) continue;

          const gornjaIvica = udeoInkaNaSegmentu(data, sirina, "h", yGore, xLevo, xDesno, PRAG_INK);
          const donjaIvica = udeoInkaNaSegmentu(data, sirina, "h", yDole, xLevo, xDesno, PRAG_INK);
          if (gornjaIvica < PRAG_POKRIVENOSTI_IVICE || donjaIvica < PRAG_POKRIVENOSTI_IVICE) continue;

          // canvas (piksel, y nadole) -> PDF (tačke, y nagore) preko inverzne viewport transformacije -
          // dve ugaone tačke su dovoljne (afina transformacija).
          const [px1, py1] = viewport.convertToPdfPoint(xLevo, yDole);
          const [px2, py2] = viewport.convertToPdfPoint(xDesno, yGore);
          const sirinaPdf = Math.abs(px2 - px1);
          const visinaPdf = Math.abs(py2 - py1);
          // Odbaci sitne artefakte (npr. tanka podela unutar oznake/pečata) koji su geometrijski "ćelije"
          // ali su suviše male da bi u njih bilo šta upisano - MIN_SIRINA_CELIJE/MIN_VISINA_CELIJE.
          if (sirinaPdf < MIN_SIRINA_CELIJE || visinaPdf < MIN_VISINA_CELIJE) continue;
          celije.push({
            stranica: i,
            x: Math.min(px1, px2),
            y: Math.min(py1, py2),
            sirina: sirinaPdf,
            visina: visinaPdf,
          });
        }
      }
    }
    return celije;
  } finally {
    await zadatak.destroy();
  }
}

// --- Slobodan prostor po rasteru (popravka 3, tačka 2) ---------------------------------------------------
// Zamenjuje stari pristup koji je koristio SUSEDNE tekstualne stavke iz plana kao granicu slobodnog
// prostora (greška: "ne staje ni na min. fontu" - nesrodna stavka koja samo GEOMETRIJSKI upada u istu
// liniju/kolonu bi lažno smanjila dostupan prostor). Ovde se umesto toga SKENIRA stvarni render stranice:
// kreni od ivice natpisa (uz mali razmak), širi u datom pravcu (desno ili naniže) dok se ne naiđe na prvo
// mastilo (ili ivicu strane) - to je PRAVI slobodan prostor, nezavisno od toga da li ga ograničava tekst,
// linija tabele ili bilo šta drugo nacrtano na strani.
const SKALA_SLOBODNOG_PROSTORA = 3;
const RAZMAK_SLOBODNOG_PROSTORA = 3; // PDF tačke - mali razmak od natpisa/do mastila (isto kao stari RAZMAK_ODNOSA)
const MIN_SIRINA_SLOBODNOG_PROSTORA = 20;
const MIN_VISINA_SLOBODNOG_PROSTORA = 8;
const PRAG_INK_SLOBODNOG_PROSTORA = 15;
const PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA = 0.15; // udeo ink piksela u skeniranoj koloni/redu da se smatra "mastilom"

// Vraća rezultat skeniranja slobodnog prostora, ili null ako je manji od minimuma (pozivalac: treba_pomoc).
export async function izracunajSlobodanProstorPoRasteru(
  bajtovi: Buffer,
  stranice: StranicaPlana[],
  natpis: PravougaonikPlana & { stranica: number },
  odnos: "desno_od" | "ispod",
  skala = SKALA_SLOBODNOG_PROSTORA,
): Promise<(PravougaonikPlana & { stranica: number }) | null> {
  const dimenzijeStrane = stranice[natpis.stranica];
  if (!dimenzijeStrane) return null;

  const zadatak = await otvoriDokument(bajtovi);
  try {
    const dokument = await zadatak.promise;
    if (natpis.stranica >= dokument.numPages) return null;
    const strana = await dokument.getPage(natpis.stranica + 1);
    const viewport = strana.getViewport({ scale: skala });
    const sirina = Math.ceil(viewport.width);
    const visina = Math.ceil(viewport.height);
    const canvas = createCanvas(sirina, visina);
    const ctx = canvas.getContext("2d");
    await strana.render({ canvas: null, canvasContext: ctx as never, viewport }).promise;
    const data = ctx.getImageData(0, 0, sirina, visina).data;

    // Natpis (PDF prostor) -> piksel prostor (dve ugaone tačke, afina transformacija).
    const [pxA, pyA] = viewport.convertToViewportPoint(natpis.x, natpis.y);
    const [pxB, pyB] = viewport.convertToViewportPoint(natpis.x + natpis.sirina, natpis.y + natpis.visina);
    const natpisXMin = Math.min(pxA, pxB);
    const natpisXMax = Math.max(pxA, pxB);
    const natpisYMin = Math.min(pyA, pyB);
    const natpisYMax = Math.max(pyA, pyB);
    const razmakPiksela = RAZMAK_SLOBODNOG_PROSTORA * skala;

    if (odnos === "desno_od") {
      const yGore = Math.round(natpisYMin);
      const yDole = Math.round(natpisYMax);
      let granicaX = sirina;
      for (let x = Math.round(natpisXMax + razmakPiksela); x < sirina; x++) {
        if (udeoInkaNaSegmentu(data, sirina, "v", x, yGore, yDole, PRAG_INK_SLOBODNOG_PROSTORA) >= PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA) {
          granicaX = x;
          break;
        }
      }
      const xOd = Math.round(natpisXMax + razmakPiksela);
      const xDo = Math.max(Math.round(granicaX - razmakPiksela), xOd);
      // Natpisova VISINA je često samo visina njegovog teksta (jedan red), a stvarno prazno polje desno od
      // njega može biti VIŠE od toga (npr. ceo red u tabeli) - zato se, kao i za "ispod", i OVDE (popravka 3,
      // tačka 2: "isto naniže") širi i UPRAVNO na pravac pretrage (gore i dole od natpisa), u pronađenom
      // x-opsegu, dok se ne naiđe na mastilo - da se ne izmisli premali pravougaonik na osnovu same visine
      // natpisa.
      let yGoreSiri = yGore;
      while (
        yGoreSiri > 0 &&
        udeoInkaNaSegmentu(data, sirina, "h", yGoreSiri - 1, xOd, xDo, PRAG_INK_SLOBODNOG_PROSTORA) < PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA
      ) {
        yGoreSiri--;
      }
      let yDoleSiri = yDole;
      while (
        yDoleSiri < visina - 1 &&
        udeoInkaNaSegmentu(data, sirina, "h", yDoleSiri + 1, xOd, xDo, PRAG_INK_SLOBODNOG_PROSTORA) < PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA
      ) {
        yDoleSiri++;
      }
      const [px1, py1] = viewport.convertToPdfPoint(xOd, yGoreSiri);
      const [px2, py2] = viewport.convertToPdfPoint(xDo, yDoleSiri);
      const sirinaPdf = Math.abs(px2 - px1);
      const visinaPdf = Math.max(Math.abs(py2 - py1), natpis.visina);
      if (sirinaPdf < MIN_SIRINA_SLOBODNOG_PROSTORA) return null;
      return {
        stranica: natpis.stranica,
        x: Math.min(px1, px2),
        y: Math.min(py1, py2),
        sirina: sirinaPdf,
        visina: Math.max(visinaPdf, MIN_VISINA_SLOBODNOG_PROSTORA),
      };
    }

    // "ispod": natpis.y je PDF-y DNA natpisa; "ispod" znači manji PDF-y = VEĆI piksel-y (y raste nadole u
    // pikselima, nadole na strani u PDF tačkama se smanjuje) - skeniramo pikselske redove OD dna natpisa
    // PA NANIŽE (veći piksel-y) dok ne naiđemo na mastilo ili dno slike.
    const xLevo = Math.round(natpisXMin);
    const xDesno = Math.round(natpisXMax);
    let granicaY = visina;
    for (let y = Math.round(natpisYMax + razmakPiksela); y < visina; y++) {
      if (udeoInkaNaSegmentu(data, sirina, "h", y, xLevo, xDesno, PRAG_INK_SLOBODNOG_PROSTORA) >= PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA) {
        granicaY = y;
        break;
      }
    }
    const yOd = Math.round(natpisYMax + razmakPiksela);
    const yDo = Math.max(Math.round(granicaY - razmakPiksela), yOd);
    // Isto tako, širi se i ULEVO/UDESNO u pronađenom y-opsegu (natpisova širina je često samo širina njegovog
    // teksta, a prazno polje ispod može biti ŠIRE od toga).
    let xLevoSiri = xLevo;
    while (
      xLevoSiri > 0 &&
      udeoInkaNaSegmentu(data, sirina, "v", xLevoSiri - 1, yOd, yDo, PRAG_INK_SLOBODNOG_PROSTORA) < PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA
    ) {
      xLevoSiri--;
    }
    let xDesnoSiri = xDesno;
    while (
      xDesnoSiri < sirina - 1 &&
      udeoInkaNaSegmentu(data, sirina, "v", xDesnoSiri + 1, yOd, yDo, PRAG_INK_SLOBODNOG_PROSTORA) < PRAG_POKRIVENOSTI_SLOBODNOG_PROSTORA
    ) {
      xDesnoSiri++;
    }
    const [px1, py1] = viewport.convertToPdfPoint(xLevoSiri, yOd);
    const [px2, py2] = viewport.convertToPdfPoint(xDesnoSiri, yDo);
    const sirinaPdf = Math.max(Math.abs(px2 - px1), natpis.sirina);
    const visinaPdf = Math.abs(py2 - py1);
    if (visinaPdf < MIN_VISINA_SLOBODNOG_PROSTORA) return null;
    return {
      stranica: natpis.stranica,
      x: Math.min(px1, px2),
      y: Math.min(py1, py2),
      sirina: Math.max(sirinaPdf, MIN_SIRINA_SLOBODNOG_PROSTORA),
      visina: visinaPdf,
    };
  } finally {
    await zadatak.destroy();
  }
}

// --- Kandidati za potpis (popravka 4) --------------------------------------------------------------------
// Mesto za potpis se NE pogađa jednim pravcem/odnosom (kao ostale uloge) - umesto toga se izračuna NEKOLIKO
// kandidat-pravougaonika oko sidra (natpis "Korisnik priliva" i sl.) i DRUGI AI poziv (mapa-obrasca.ts) bira
// koji od njih stvarno stoji na liniji/prostoru za potpis, bez preklapanja teksta. Linija (ako postoji) se
// traži RASTERSKI, istim principom kao za ćelije tabele (najduziHorizontalniRun) - može biti ispod ILI
// iznad natpisa.
export type KandidatPotpisa = PravougaonikPlana & { stranica: number };

// Razlog odbijanja kandidata (popravka 6, tačka 3) - JEDNA reč, bez teksta sa stranice.
export type RazlogOdbijanjaKandidata = "preklapanje" | "premali" | "van_strane" | "predaleko";
export type OdbijenKandidatPotpisa = {
  naziv: "preko_natpisa" | "iznad_linije" | "iznad_natpisa" | "ispod_natpisa" | "levo" | "desno";
  razlog: RazlogOdbijanjaKandidata;
  // SAMO za razlog "preklapanje" - koordinate/veličina mastila koje je blokiralo, u PDF tačkama (NIKAD tekst).
  pravougaonikMastila?: PravougaonikPlana;
  // SAMO za "preko_natpisa" kad je razlog "premali" - stvarno izmeren slobodan pojas iznad bloka, u pt
  // (POSLE oduzimanja RAZMAK_OD_TUDJEG_MASTILA_POTPISA - popravka 8, tačka 1).
  izmerenaVisina?: number;
  // SAMO za "preko_natpisa" kad je razlog "premali" - isti pojas PRE oduzimanja razmaka (popravka 8).
  izmerenaVisinaPreRazmaka?: number;
};
export type RezultatKandidataPotpisa = { kandidati: KandidatPotpisa[]; odbaceni: OdbijenKandidatPotpisa[] };

const MIN_SIRINA_KANDIDATA_POTPISA = 120;
const MIN_VISINA_KANDIDATA_POTPISA = 36;
// Gornje granice (popravka 4, verifikacija na pravim obrascima) - bez njih perpendikularno širenje (vidi
// sireIznad/sireIspod/sireHorizontalno) može "premostiti" dva NESRODNA natpisa koja deo prazan razmak u JEDAN
// ogroman/izmešten kandidat - probano na Priliv_* obrascima: kandidat "levo od natpisa" se vertikalno
// (perpendikularno) razvukao DALEKO od natpisove sopstvene visine (9pt) do čak 70pt, zahvatajući susedno
// polje "Mesto i datum" umesto da ostane uz red u kom je sam natpis. GLAVNI pravac (ka/od sidra) može biti
// širi (ima smisla da kandidat ide dublje u slobodan prostor), ali PERPENDIKULARNI pravac mora ostati uzak -
// samo malo preko minimuma - da kandidat ne "pobegne" iz reda/kolone natpisa.
// Spušteno sa 220 na 130 (popravka 5, verifikacija na pravim obrascima) - i uz MAX_PERPENDIKULARNO granice
// kandidat "levo"/"desno" je i dalje mogao da se oseti "daleko" od sidra (dodirivao ga je jednom ivicom, ali
// mu je druga ivica bila 220pt dalje, u tuđoj teritoriji) - zadatak traži da kandidat ostane UZ sidro/liniju,
// ne samo da ga dodiruje. 130 je tek malo iznad MIN_SIRINA_KANDIDATA_POTPISA (120), dovoljno da kandidat
// "stane" a ne da se razvuče.
const MAX_GLAVNI_KANDIDATA_POTPISA = 130; // duž pravca pružanja (npr. koliko levo/desno, ili iznad/ispod)
const MAX_PERPENDIKULARNO_SIRINA_POTPISA = 160; // za iznad/ispod: koliko sme da se razvuče u širinu
const MAX_PERPENDIKULARNO_VISINA_POTPISA = 48; // za levo/desno: koliko sme da se razvuče u visinu
const RAZMAK_KANDIDATA_POTPISA = 3; // PDF tačke
const PRAG_INK_KANDIDATA_POTPISA = 15;
const PRAG_POKRIVENOSTI_KANDIDATA_POTPISA = 0.15;
const MIN_DUZINA_LINIJE_POTPISA = 0.12; // udeo širine strane - linija za potpis je obično kraća od linija tabele
const OPSEG_TRAZENJA_LINIJE_POTPISA = 60; // PDF tačke - koliko se traži iznad/ispod natpisa
// Pojas IZNAD natpisa je uzak na dinarskim obrascima bez prave linije za potpis (popravka 5) - 36pt često ne
// stane, pa je minimum SAMO za taj jedan pravac spušten na 24pt (slika potpisa se srazmerno smanjuje - videti
// izracunajPravougaonikZaSliku, koji već ograničava visinu na min(48, visina pravougaonika)).
const MIN_VISINA_IZNAD_NATPISA_POTPISA = 24;
// Kandidat "preko natpisa" (popravka 5/6, tačka 1-2) - širina ostaje FIKSNA (centrirana na sidro, do
// SIRINA_KANDIDATA_PREKO_NATPISA), ali VISINA se više ne računa od fiksnog razmaka - meri se rasterski od
// vrha BLOKA natpisa do prvog tuđeg mastila iznad (popravka 6), ograničena na [MIN,MAX]_VISINA_PREKO_NATPISA.
const SIRINA_KANDIDATA_PREKO_NATPISA = 150; // PDF tačke
const MIN_VISINA_PREKO_NATPISA = 20;
const MAX_VISINA_PREKO_NATPISA = 48;
// Sidro za potpis se proširuje na CEO BLOK natpisa (popravka 6, tačka 1) - sama stavka plus stavke direktno
// uz nju: vertikalni razmak do MAX_RAZMAK_BLOKA_NATPISA i horizontalno preklapanje ILI centriranost na istu
// osu (tolerancija MAX_CENTAR_TOLERANCIJA_BLOKA_NATPISA). Npr. "Korisnik priliva" + sitniji red "(Pečat i
// potpis u skladu sa KDP)" ispod njega - oba su sidro, oba mastila su "sopstvena" za preklapanje.
const MAX_RAZMAK_BLOKA_NATPISA = 14; // PDF tačke
const MAX_CENTAR_TOLERANCIJA_BLOKA_NATPISA = 20; // PDF tačke
// Razmak od tuđeg mastila (popravka 8, tačka 1) - potpis NIKAD ne sme da dodiruje tekst iznad: granica
// kandidata prema prvom tuđem mastilu se povlači ovoliko unazad (ka sidru), ne samo da ga "tik dodirne".
// Važi za "preko natpisa" (direktno u merenju visine) i za "iznad natpisa"/"iznad linije" (sireIznad).
const RAZMAK_OD_TUDJEG_MASTILA_POTPISA = 4; // PDF tačke

// Ograničava opseg [od,do] na najviše "max" dužine, čuvajući ivicu BLIŽU "blizuVrednosti" (sidro/linija) na
// mestu, pomerajući samo DALJU ivicu.
function ograniciOpsegUzSidro(od: number, do_: number, max: number, blizuVrednosti: number): [number, number] {
  if (do_ - od <= max) return [od, do_];
  if (Math.abs(od - blizuVrednosti) <= Math.abs(do_ - blizuVrednosti)) {
    return [od, od + max];
  }
  return [do_ - max, do_];
}

// Proširuje natpis na ceo "blok" (popravka 6, tačka 1) - natpis sam plus SVAKA stavka na istoj strani koja
// je direktno uz njega: vertikalni razmak <= MAX_RAZMAK_BLOKA_NATPISA I (horizontalno se preklapaju ILI su
// centrirane na istu osu). Rezultat je unija svih takvih pravougaonika (jedan prolaz - "direktno uz nju", ne
// tranzitivno dalje).
function nadjiBlokNatpisa(natpis: PravougaonikPlana & { stranica: number }, ostaleStavke: TekstStavkaPlana[]): PravougaonikPlana {
  let xMin = natpis.x;
  let xMax = natpis.x + natpis.sirina;
  let yMin = natpis.y;
  let yMax = natpis.y + natpis.visina;
  const centarXNatpisa = (xMin + xMax) / 2;
  for (const s of ostaleStavke) {
    if (s.stranica !== natpis.stranica) continue;
    if (Math.abs(s.x - natpis.x) < 0.01 && Math.abs(s.y - natpis.y) < 0.01 && Math.abs(s.sirina - natpis.sirina) < 0.01 && Math.abs(s.visina - natpis.visina) < 0.01) {
      continue; // sam natpis
    }
    const sXMin = s.x;
    const sXMax = s.x + s.sirina;
    const sYMin = s.y;
    const sYMax = s.y + s.visina;
    const preklapajuSeX = sXMin < xMax && sXMax > xMin;
    const centriranoNaIstojOsi = Math.abs((sXMin + sXMax) / 2 - centarXNatpisa) < MAX_CENTAR_TOLERANCIJA_BLOKA_NATPISA;
    if (!preklapajuSeX && !centriranoNaIstojOsi) continue;
    const razmak = sYMin > yMax ? sYMin - yMax : sYMax < yMin ? yMin - sYMax : 0;
    if (razmak > MAX_RAZMAK_BLOKA_NATPISA) continue;
    xMin = Math.min(xMin, sXMin);
    xMax = Math.max(xMax, sXMax);
    yMin = Math.min(yMin, sYMin);
    yMax = Math.max(yMax, sYMax);
  }
  return { x: xMin, y: yMin, sirina: xMax - xMin, visina: yMax - yMin };
}

// Najduži horizontalni "ink" potez u redu y, SA granicama (ne samo dužinom) - za liniju za potpis treba
// znati i GDE počinje/završava se (da se kandidat ne razvuče preko cele širine strane).
function najduziHorizontalniRunSaGranicama(data: Uint8ClampedArray, sirina: number, y: number, prag: number): [number, number] {
  let najduziOd = 0;
  let najduziDo = 0;
  let trenutniOd = 0;
  let trenutniDuzina = 0;
  let gap = 0;
  for (let x = 0; x < sirina; x++) {
    const idx = (y * sirina + x) * 4;
    if (belinaPiksela(data, idx) > prag) {
      if (trenutniDuzina === 0) trenutniOd = x;
      trenutniDuzina += gap + 1;
      gap = 0;
    } else {
      gap++;
      if (gap > GAP_TOLERANCIJA) {
        if (trenutniDuzina > najduziDo - najduziOd) {
          najduziOd = trenutniOd;
          najduziDo = trenutniOd + trenutniDuzina;
        }
        trenutniDuzina = 0;
        gap = 0;
      }
    }
  }
  if (trenutniDuzina > najduziDo - najduziOd) {
    najduziOd = trenutniOd;
    najduziDo = trenutniOd + trenutniDuzina;
  }
  return [najduziOd, najduziDo];
}

// Traži najbližu horizontalnu liniju natpisu (iznad ILI ispod) - vraća piksel-y linije i njen x-opseg, ili
// null ako nema nijedne u traženom opsegu. Linije koje SEKU sam natpis (npr. podvučen tekst) se preskaču.
function pronadjiLinijuZaPotpis(
  data: Uint8ClampedArray,
  sirina: number,
  visina: number,
  nYMin: number,
  nYMax: number,
  skala: number,
): { y: number; xOd: number; xDo: number } | null {
  const opseg = OPSEG_TRAZENJA_LINIJE_POTPISA * skala;
  const odY = Math.max(0, Math.round(nYMin - opseg));
  const doY = Math.min(visina - 1, Math.round(nYMax + opseg));
  const sredina = (nYMin + nYMax) / 2;
  let najbolje: { y: number; xOd: number; xDo: number } | null = null;
  let najmanjaDistanca = Infinity;
  for (let y = odY; y <= doY; y++) {
    if (y >= nYMin - 2 && y <= nYMax + 2) continue; // unutar samog natpisa - preskoči
    if (najduziHorizontalniRun(data, sirina, y, PRAG_INK_KANDIDATA_POTPISA) < sirina * MIN_DUZINA_LINIJE_POTPISA) continue;
    const distanca = Math.abs(y - sredina);
    if (distanca < najmanjaDistanca) {
      najmanjaDistanca = distanca;
      const [xOd, xDo] = najduziHorizontalniRunSaGranicama(data, sirina, y, PRAG_INK_KANDIDATA_POTPISA);
      najbolje = { y, xOd, xDo };
    }
  }
  return najbolje;
}

// Maksimalno širi pravougaonik IZNAD piksel-reda "odIvice" (manji piksel-y), u x-opsegu [xOd,xDo], dok ne
// naiđe na mastilo ili ivicu slike - pa širi i LEVO/DESNO u pronađenom y-opsegu (isti princip kao
// izracunajSlobodanProstorPoRasteru). "razmakOdMastila" (popravka 8, tačka 1, piksel-prostor) povlači gornju
// ivicu unazad (ka sidru) OD mastila koje je zaustavilo rast - kandidat NIKAD ne dodiruje tuđi tekst iznad.
function sireIznad(
  data: Uint8ClampedArray,
  sirina: number,
  odIvice: number,
  xOd: number,
  xDo: number,
  razmak: number,
  razmakOdMastila = 0,
): { xOd: number; xDo: number; yGore: number; yDole: number } {
  let yGore = Math.round(odIvice - razmak);
  while (
    yGore > 0 &&
    udeoInkaNaSegmentu(data, sirina, "h", yGore - 1, xOd, xDo, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    yGore--;
  }
  const yDole = Math.round(odIvice - razmak);
  let xLevoSiri = xOd;
  while (
    xLevoSiri > 0 &&
    udeoInkaNaSegmentu(data, sirina, "v", xLevoSiri - 1, yGore, yDole, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    xLevoSiri--;
  }
  let xDesnoSiri = xDo;
  while (
    xDesnoSiri < sirina - 1 &&
    udeoInkaNaSegmentu(data, sirina, "v", xDesnoSiri + 1, yGore, yDole, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    xDesnoSiri++;
  }
  const yGoreSaRazmakom = Math.min(yGore + razmakOdMastila, yDole);
  return { xOd: xLevoSiri, xDo: xDesnoSiri, yGore: yGoreSaRazmakom, yDole };
}

// Isto kao sireIznad, samo ISPOD piksel-reda "odIvice" (veći piksel-y).
function sireIspod(
  data: Uint8ClampedArray,
  sirina: number,
  visina: number,
  odIvice: number,
  xOd: number,
  xDo: number,
  razmak: number,
): { xOd: number; xDo: number; yGore: number; yDole: number } {
  const yGore = Math.round(odIvice + razmak);
  let yDole = Math.round(odIvice + razmak);
  while (
    yDole < visina - 1 &&
    udeoInkaNaSegmentu(data, sirina, "h", yDole + 1, xOd, xDo, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    yDole++;
  }
  let xLevoSiri = xOd;
  while (
    xLevoSiri > 0 &&
    udeoInkaNaSegmentu(data, sirina, "v", xLevoSiri - 1, yGore, yDole, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    xLevoSiri--;
  }
  let xDesnoSiri = xDo;
  while (
    xDesnoSiri < sirina - 1 &&
    udeoInkaNaSegmentu(data, sirina, "v", xDesnoSiri + 1, yGore, yDole, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    xDesnoSiri++;
  }
  return { xOd, xDo, yGore, yDole };
}

// Isto kao sireIznad/sireIspod, ali LEVO/DESNO od piksel-kolone "odIvice", širi se u y-opsegu [yOd,yDo] pa
// perpendikularno GORE/DOLE.
function sireHorizontalno(
  data: Uint8ClampedArray,
  sirina: number,
  visina: number,
  pravac: "levo" | "desno",
  odIvice: number,
  yOd: number,
  yDo: number,
  razmak: number,
): { xLevo: number; xDesno: number; yOd: number; yDo: number } {
  let xLevo: number, xDesno: number;
  if (pravac === "levo") {
    xDesno = Math.round(odIvice - razmak);
    xLevo = xDesno;
    while (
      xLevo > 0 &&
      udeoInkaNaSegmentu(data, sirina, "v", xLevo - 1, yOd, yDo, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
    ) {
      xLevo--;
    }
  } else {
    xLevo = Math.round(odIvice + razmak);
    xDesno = xLevo;
    while (
      xDesno < sirina - 1 &&
      udeoInkaNaSegmentu(data, sirina, "v", xDesno + 1, yOd, yDo, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
    ) {
      xDesno++;
    }
  }
  let yGoreSiri = yOd;
  while (
    yGoreSiri > 0 &&
    udeoInkaNaSegmentu(data, sirina, "h", yGoreSiri - 1, xLevo, xDesno, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    yGoreSiri--;
  }
  let yDoleSiri = yDo;
  while (
    yDoleSiri < visina - 1 &&
    udeoInkaNaSegmentu(data, sirina, "h", yDoleSiri + 1, xLevo, xDesno, PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    yDoleSiri++;
  }
  return { xLevo, xDesno, yOd: yGoreSiri, yDo: yDoleSiri };
}

type RezultatKandidataPrekoNatpisa =
  | { ok: true; xOd: number; xDo: number; yGore: number; yDole: number }
  | {
      ok: false;
      razlog: RazlogOdbijanjaKandidata;
      izmerenaVisinaPt?: number;
      izmerenaVisinaPrePt?: number;
      mastiloPiksel?: { x: number; y: number; sirina: number; visina: number };
    };

// Kandidat "preko natpisa" (popravka 5/6, tačka 1-2) - centriran horizontalno na BLOK natpisa (sidro),
// širina FIKSNA do SIRINA_KANDIDATA_PREKO_NATPISA. VISINA se meri rasterski: razmak od vrha bloka (nYMin) do
// prvog tuđeg mastila iznad, ograničen na [MIN_VISINA_PREKO_NATPISA, MAX_VISINA_PREKO_NATPISA]pt - uži pojas
// od minimuma odbacuje kandidata (razlog "premali", sa izmerenom visinom). Sme da preklapa SAMO sopstveno
// mastilo BLOKA (piksel-prostor [nXMin,nXMax]x[nYMin,nYMax], ±1px tolerancija na antialiasing) - svaki piksel
// mastila VAN bloka u širem (150pt) opsegu odbacuje kandidata (razlog "preklapanje", sa pravougaonikom
// mastila koje je blokiralo).
function izracunajKandidataPrekoNatpisa(
  data: Uint8ClampedArray,
  sirina: number,
  nXMin: number,
  nXMax: number,
  nYMin: number,
  nYMax: number,
  skala: number,
): RezultatKandidataPrekoNatpisa {
  // 1) Izmeri slobodan pojas IZNAD vrha bloka, u sopstvenom x-opsegu bloka (uži, pouzdaniji signal za samu
  // VISINU - širi opseg se provera posle, za preklapanje).
  let yGoreMereno = Math.round(nYMin);
  while (
    yGoreMereno > 0 &&
    udeoInkaNaSegmentu(data, sirina, "h", yGoreMereno - 1, Math.round(nXMin), Math.round(nXMax), PRAG_INK_KANDIDATA_POTPISA) < PRAG_POKRIVENOSTI_KANDIDATA_POTPISA
  ) {
    yGoreMereno--;
  }
  const izmerenaVisinaPikselaPre = Math.round(nYMin) - yGoreMereno;
  const izmerenaVisinaPtPre = izmerenaVisinaPikselaPre / skala;
  // Razmak od tuđeg mastila (popravka 8, tačka 1) - OD izmerenog pojasa se oduzima fiksna granica pre
  // provere minimuma, da potpis nikad ne dodiruje mastilo koje je zaustavilo rast.
  const izmerenaVisinaPtPosle = izmerenaVisinaPtPre - RAZMAK_OD_TUDJEG_MASTILA_POTPISA;
  if (izmerenaVisinaPtPosle < MIN_VISINA_PREKO_NATPISA) {
    return {
      ok: false,
      razlog: "premali",
      izmerenaVisinaPt: Math.round(izmerenaVisinaPtPosle * 10) / 10,
      izmerenaVisinaPrePt: Math.round(izmerenaVisinaPtPre * 10) / 10,
    };
  }

  const visinaPiksela = Math.min(izmerenaVisinaPtPosle * skala, MAX_VISINA_PREKO_NATPISA * skala);
  const yDole = Math.round(nYMin);
  const yGore = Math.round(yDole - visinaPiksela);

  const sirinaCilja = SIRINA_KANDIDATA_PREKO_NATPISA * skala;
  const centarX = (nXMin + nXMax) / 2;
  const xOd = Math.max(0, Math.round(centarX - sirinaCilja / 2));
  const xDo = Math.min(sirina - 1, Math.round(centarX + sirinaCilja / 2));
  if (xDo <= xOd) return { ok: false, razlog: "van_strane" };

  // 2) Provera preklapanja CELOG (šireg) cilja - ignoriše mastilo SAMOG bloka, bilo šta drugo odbacuje. Red
  // po red, pokrivenost mastilom (ISTI princip kao udeoInkaNaSegmentu/sireIznad) - ne pojedinačni piksel, da
  // pojedinačan antialiasing-piksel na ivici tuđeg teksta (npr. gornja ivica slova, van bloka) ne izazove
  // lažno odbijanje kandidata koji je raster-merenje visine (korak 1, ista logika pokrivenosti) već prihvatilo.
  for (let y = yGore; y <= yDole; y++) {
    const unutarBlokaY = y >= nYMin - 1 && y <= nYMax + 1;
    if (unutarBlokaY) continue; // sopstveno mastilo bloka - ignoriši celi red
    if (udeoInkaNaSegmentu(data, sirina, "h", y, xOd, xDo, PRAG_INK_KANDIDATA_POTPISA) >= PRAG_POKRIVENOSTI_KANDIDATA_POTPISA) {
      const [runOd, runDo] = najduziHorizontalniRunSaGranicama(data, sirina, y, PRAG_INK_KANDIDATA_POTPISA);
      const mastiloOd = Math.max(runOd, xOd);
      const mastiloDo = Math.min(runDo, xDo);
      return {
        ok: false,
        razlog: "preklapanje",
        mastiloPiksel: { x: mastiloOd, y, sirina: Math.max(mastiloDo - mastiloOd, 1), visina: 1 },
      };
    }
  }
  return { ok: true, xOd, xDo, yGore, yDole };
}

// Izračunava 3-6 kandidat-pravougaonika slobodnog prostora oko BLOKA natpisa za potpis (zadatak tačka 1,
// popravka 4/5/6): preko bloka, neposredno iznad najbliže linije (ako postoji), iznad bloka, ispod bloka,
// levo i desno od njega. Redosled povratnog niza je PREFERENCIJA (popravka 6, tačka 4): "preko natpisa" pa
// "iznad linije" pa "iznad natpisa" pa ostali - stabilan je (isti svaki put za isti obrazac) da numerisanje
// na slici za AI bude predvidljivo i da prvi kandidat u nizu bude najpoželjniji. "odbaceni" nosi dijagnostiku
// (popravka 6, tačka 3) za SVAKI pravac koji nije prošao - jednorečni razlog, bez teksta sa stranice.
export async function izracunajKandidateZaPotpis(
  bajtovi: Buffer,
  stranice: StranicaPlana[],
  natpis: PravougaonikPlana & { stranica: number },
  ostaleStavke: TekstStavkaPlana[] = [],
  skala = SKALA_SLOBODNOG_PROSTORA,
): Promise<RezultatKandidataPotpisa> {
  const dimenzijeStrane = stranice[natpis.stranica];
  if (!dimenzijeStrane) return { kandidati: [], odbaceni: [] };

  const blok = nadjiBlokNatpisa(natpis, ostaleStavke);

  const zadatak = await otvoriDokument(bajtovi);
  try {
    const dokument = await zadatak.promise;
    if (natpis.stranica >= dokument.numPages) return { kandidati: [], odbaceni: [] };
    const strana = await dokument.getPage(natpis.stranica + 1);
    const viewport = strana.getViewport({ scale: skala });
    const sirina = Math.ceil(viewport.width);
    const visina = Math.ceil(viewport.height);
    const canvas = createCanvas(sirina, visina);
    const ctx = canvas.getContext("2d");
    await strana.render({ canvas: null, canvasContext: ctx as never, viewport }).promise;
    const data = ctx.getImageData(0, 0, sirina, visina).data;

    // Sidro je CEO BLOK (popravka 6, tačka 1), ne samo originalna stavka.
    const [pxA, pyA] = viewport.convertToViewportPoint(blok.x, blok.y);
    const [pxB, pyB] = viewport.convertToViewportPoint(blok.x + blok.sirina, blok.y + blok.visina);
    const nXMin = Math.min(pxA, pxB);
    const nXMax = Math.max(pxA, pxB);
    const nYMin = Math.min(pyA, pyB);
    const nYMax = Math.max(pyA, pyB);
    const razmak = RAZMAK_KANDIDATA_POTPISA * skala;

    type Sirov = {
      naziv: OdbijenKandidatPotpisa["naziv"];
      xOd: number;
      xDo: number;
      yGore: number;
      yDole: number;
      sidroX: number;
      sidroY: number;
      maxX: number;
      maxY: number;
      minVisina?: number;
      // Da li je polazna ivica (pre rasta) već na/blizu ivice slike - koristi se za razlog "van_strane".
      naIviciSlike?: boolean;
    };
    const sirovi: Sirov[] = [];
    const odbaceni: OdbijenKandidatPotpisa[] = [];

    const maxGlavni = MAX_GLAVNI_KANDIDATA_POTPISA * skala;
    const maxPerpSirina = MAX_PERPENDIKULARNO_SIRINA_POTPISA * skala;
    const maxPerpVisina = MAX_PERPENDIKULARNO_VISINA_POTPISA * skala;

    // Pretvara piksel-pravougaonik u PDF tačke, za dijagnostiku ("pravougaonikMastila" mora biti u pt).
    const pikseliUPdf = (p: { x: number; y: number; sirina: number; visina: number }): PravougaonikPlana => {
      const [x1, y1] = viewport.convertToPdfPoint(p.x, p.y);
      const [x2, y2] = viewport.convertToPdfPoint(p.x + p.sirina, p.y + p.visina);
      return { x: Math.min(x1, x2), y: Math.min(y1, y2), sirina: Math.abs(x2 - x1), visina: Math.abs(y2 - y1) };
    };

    // 1) "preko natpisa" - preferencija #1 (popravka 6, tačka 4). Dinamička visina (tačka 2); dijagnostika
    // direktno iz rezultata (tačka 3), ne iz generičke petlje ispod.
    const prekoNatpisa = izracunajKandidataPrekoNatpisa(data, sirina, nXMin, nXMax, nYMin, nYMax, skala);
    if (prekoNatpisa.ok) {
      sirovi.push({
        naziv: "preko_natpisa",
        xOd: prekoNatpisa.xOd,
        xDo: prekoNatpisa.xDo,
        yGore: prekoNatpisa.yGore,
        yDole: prekoNatpisa.yDole,
        sidroX: (nXMin + nXMax) / 2,
        sidroY: nYMin,
        maxX: prekoNatpisa.xDo - prekoNatpisa.xOd + 1,
        maxY: prekoNatpisa.yDole - prekoNatpisa.yGore + 1,
        // Sopstveni minimum (popravka 6, tačka 2) - NE podrazumevani MIN_VISINA_KANDIDATA_POTPISA (36).
        minVisina: MIN_VISINA_PREKO_NATPISA,
      });
    } else if (prekoNatpisa.razlog === "preklapanje" && prekoNatpisa.mastiloPiksel) {
      odbaceni.push({ naziv: "preko_natpisa", razlog: "preklapanje", pravougaonikMastila: pikseliUPdf(prekoNatpisa.mastiloPiksel) });
    } else {
      odbaceni.push({
        naziv: "preko_natpisa",
        razlog: prekoNatpisa.razlog,
        izmerenaVisina: prekoNatpisa.izmerenaVisinaPt,
        izmerenaVisinaPreRazmaka: prekoNatpisa.izmerenaVisinaPrePt,
      });
    }

    const razmakOdMastila = RAZMAK_OD_TUDJEG_MASTILA_POTPISA * skala;

    // 2) "iznad linije" - preferencija #2.
    const linija = pronadjiLinijuZaPotpis(data, sirina, visina, nYMin, nYMax, skala);
    if (linija) {
      // "Iznad najbliže linije" - bez obzira da li je linija iznad ili ispod bloka, kandidat je prostor
      // NEPOSREDNO IZNAD te linije (tu se potpisuje), u njenom sopstvenom x-opsegu.
      sirovi.push({
        naziv: "iznad_linije",
        ...sireIznad(data, sirina, linija.y, linija.xOd, linija.xDo, razmak, razmakOdMastila),
        sidroX: (linija.xOd + linija.xDo) / 2,
        sidroY: linija.y,
        maxX: maxPerpSirina,
        maxY: maxGlavni,
      });
    }

    // 3) "iznad natpisa" (bloka) - preferencija #3.
    sirovi.push({
      naziv: "iznad_natpisa",
      ...sireIznad(data, sirina, nYMin, Math.round(nXMin), Math.round(nXMax), razmak, razmakOdMastila),
      sidroX: (nXMin + nXMax) / 2,
      sidroY: nYMin,
      maxX: maxPerpSirina,
      maxY: maxGlavni,
      // Pojas iznad natpisa je uzak na dinarskim obrascima bez linije za potpis (popravka 5) - minimum
      // SAMO za ovaj pravac spušten sa 36 na 24pt.
      minVisina: MIN_VISINA_IZNAD_NATPISA_POTPISA,
      naIviciSlike: nYMin <= razmak + 1,
    });
    // 4) ostali pravci.
    sirovi.push({
      naziv: "ispod_natpisa",
      ...sireIspod(data, sirina, visina, nYMax, Math.round(nXMin), Math.round(nXMax), razmak),
      sidroX: (nXMin + nXMax) / 2,
      sidroY: nYMax,
      maxX: maxPerpSirina,
      maxY: maxGlavni,
      naIviciSlike: nYMax >= visina - razmak - 1,
    });
    {
      const { xLevo, xDesno, yOd, yDo } = sireHorizontalno(data, sirina, visina, "levo", nXMin, Math.round(nYMin), Math.round(nYMax), razmak);
      sirovi.push({
        naziv: "levo",
        xOd: xLevo,
        xDo: xDesno,
        yGore: yOd,
        yDole: yDo,
        sidroX: nXMin,
        sidroY: (nYMin + nYMax) / 2,
        maxX: maxGlavni,
        maxY: maxPerpVisina,
        naIviciSlike: nXMin <= razmak + 1,
      });
    }
    {
      const { xLevo, xDesno, yOd, yDo } = sireHorizontalno(data, sirina, visina, "desno", nXMax, Math.round(nYMin), Math.round(nYMax), razmak);
      sirovi.push({
        naziv: "desno",
        xOd: xLevo,
        xDo: xDesno,
        yGore: yOd,
        yDole: yDo,
        sidroX: nXMax,
        sidroY: (nYMin + nYMax) / 2,
        maxX: maxGlavni,
        maxY: maxPerpVisina,
        naIviciSlike: nXMax >= sirina - razmak - 1,
      });
    }

    const kandidati: KandidatPotpisa[] = [];
    for (const sirov of sirovi) {
      const [xOd, xDo] = ograniciOpsegUzSidro(sirov.xOd, sirov.xDo, sirov.maxX, sirov.sidroX);
      const [yGore, yDole] = ograniciOpsegUzSidro(sirov.yGore, sirov.yDole, sirov.maxY, sirov.sidroY);
      const s = { xOd, xDo, yGore, yDole };
      if (s.xDo <= s.xOd || s.yDole <= s.yGore) {
        odbaceni.push({ naziv: sirov.naziv, razlog: sirov.naIviciSlike ? "van_strane" : "premali" });
        continue;
      }
      const [px1, py1] = viewport.convertToPdfPoint(s.xOd, s.yGore);
      const [px2, py2] = viewport.convertToPdfPoint(s.xDo, s.yDole);
      const sirinaPdf = Math.abs(px2 - px1);
      const visinaPdf = Math.abs(py2 - py1);
      if (sirinaPdf < MIN_SIRINA_KANDIDATA_POTPISA || visinaPdf < (sirov.minVisina ?? MIN_VISINA_KANDIDATA_POTPISA)) {
        odbaceni.push({ naziv: sirov.naziv, razlog: sirov.naIviciSlike ? "van_strane" : "premali" });
        continue;
      }
      const kandidat: KandidatPotpisa = {
        stranica: natpis.stranica,
        x: Math.min(px1, px2),
        y: Math.min(py1, py2),
        sirina: sirinaPdf,
        visina: visinaPdf,
      };
      // Odbaci duplikate (dva pravca mogu dati praktično isti pravougaonik, npr. "iznad linije" i "iznad
      // natpisa" kad je linija odmah uz natpis).
      const jeDuplikat = kandidati.some(
        (k) => Math.abs(k.x - kandidat.x) < 2 && Math.abs(k.y - kandidat.y) < 2 && Math.abs(k.sirina - kandidat.sirina) < 2 && Math.abs(k.visina - kandidat.visina) < 2,
      );
      if (!jeDuplikat) kandidati.push(kandidat);
    }
    return { kandidati: kandidati.slice(0, 6), odbaceni };
  } finally {
    await zadatak.destroy();
  }
}

// Numerisani (zeleni, "S<broj>") okviri SAMO oko kandidata za potpis - poseban, fokusiran drugi AI poziv
// (mapa-obrasca.ts) koji bira gde potpis treba da sleti, odvojen od glavnog mapiranja uloga.
export async function renderujKandidatePotpisa(
  bajtovi: Buffer,
  kandidati: KandidatPotpisa[],
  skala = PODRAZUMEVANA_SKALA,
): Promise<RenderovanaStranica[]> {
  const zadatak = await otvoriDokument(bajtovi);
  try {
    const dokument = await zadatak.promise;
    const rezultat: RenderovanaStranica[] = [];
    const strane = [...new Set(kandidati.map((k) => k.stranica))].sort((a, b) => a - b);

    for (const brojStranice of strane) {
      const strana = await dokument.getPage(brojStranice + 1);
      const viewport = strana.getViewport({ scale: skala });
      const canvas = createCanvas(viewport.width, viewport.height);
      const ctx = canvas.getContext("2d");
      await strana.render({ canvas: null, canvasContext: ctx as never, viewport }).promise;

      ctx.lineWidth = 1.5;
      ctx.font = "bold 11px sans-serif";
      for (let indeks = 0; indeks < kandidati.length; indeks++) {
        const k = kandidati[indeks];
        if (k.stranica !== brojStranice) continue;
        const [vx1, vy1, vx2, vy2] = pravougaonikUViewport(viewport, k.x, k.y, k.x + k.sirina, k.y + k.visina);
        const rx = Math.min(vx1, vx2);
        const ry = Math.min(vy1, vy2);
        const rw = Math.max(Math.abs(vx2 - vx1), 2);
        const rh = Math.max(Math.abs(vy2 - vy1), 2);

        ctx.strokeStyle = "#15803d";
        ctx.strokeRect(rx, ry, rw, rh);

        const oznaka = `S${indeks + 1}`;
        const sirinaOznake = Math.max(ctx.measureText(oznaka).width + 4, 20);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(rx, Math.max(ry - 13, 0), sirinaOznake, 13);
        ctx.fillStyle = "#15803d";
        ctx.fillText(oznaka, rx + 2, Math.max(ry - 2, 10));
      }

      rezultat.push({ stranica: brojStranice, png: canvas.toBuffer("image/png"), sirinaPiksela: viewport.width, visinaPiksela: viewport.height });
    }
    return rezultat;
  } finally {
    await zadatak.destroy();
  }
}

// Maskiranje zaglavlja za LJUDSKI pregled (zadatak tačka 4, popravka) - beo pravougaonik preko svega IZNAD
// granice. Granica je vrh NAJVIŠEG (najmanji canvas-y) mapiranog cilja (polje ili tačka) iz "mapa" - sve
// iznad njega je štampano obaveštenje sa PRAVIM podacima transakcije (nalogodavac, SWIFT detalji, REF...),
// ne prostor za popunu; sve OSTALO (tabela, polja dalje niz stranicu, potpis pri dnu) ostaje vidljivo. Ovo je
// generički signal - radi za bilo koju vrstu/raspored obrasca jer se oslanja na STVARNO mapirane ciljeve, ne
// na tekst konkretnog natpisa. Namerno MIN (ne max) preko svih mapiranih ciljeva: potpis je tipično pri dnu
// strane i ne sme da povuče granicu nadole i prekrije i samu tabelu za popunu.
// Ako nema upotrebljivog mapiranog cilja na ovoj strani - fallback je vrh prve stavke čiji tekst počinje sa
// "Oznaka valute" (pomoćni/istorijski signal), a ako ni toga nema - gornjih 25% visine.
// NIKAD se ne primenjuje na sliku koja ide AI-ju (ta mora da vidi pravi sadržaj).
export async function maskirajZaglavlje(
  png: Buffer,
  plan: PlanObrasca,
  brojStranice: number,
  mapa: MapaObrasca | null,
  skala = PODRAZUMEVANA_SKALA,
  bajtoviPdf?: Buffer,
): Promise<Buffer> {
  const { Image } = await import("@napi-rs/canvas");
  const slika = new Image();
  slika.src = png;
  const canvas = createCanvas(slika.width, slika.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(slika, 0, 0);

  let granicaPiksela = Math.round(slika.height * 0.25);

  if (bajtoviPdf) {
    const zadatak = await otvoriDokument(bajtoviPdf);
    try {
      const dokument = await zadatak.promise;
      const strana = await dokument.getPage(brojStranice + 1);
      const viewport = strana.getViewport({ scale: skala });
      const kandidatiMapiranihCiljeva: number[] = [];

      if (mapa) {
        for (const stavka of Object.values(mapa.uloge)) {
          const cilj = stavka?.cilj;
          if (!cilj) continue;
          const rect =
            cilj.tip === "polje"
              ? (() => {
                  const polje = plan.polja.find((p) => p.ime === cilj.ime);
                  return polje ? { stranica: polje.stranica, ...polje.pravougaonik } : null;
                })()
              : cilj;
          if (!rect || rect.stranica !== brojStranice) continue;
          const [, vy1, , vy2] = pravougaonikUViewport(viewport, rect.x, rect.y, rect.x + rect.sirina, rect.y + rect.visina);
          kandidatiMapiranihCiljeva.push(Math.min(vy1, vy2));
        }
      }

      if (kandidatiMapiranihCiljeva.length > 0) {
        granicaPiksela = Math.max(Math.min(...kandidatiMapiranihCiljeva) - 2, 0);
      } else {
        const stavkaOznakeValute = plan.tekstualneStavke
          .filter((s) => s.stranica === brojStranice && /^\s*oznaka valute/i.test(s.tekst))
          .sort((a, b) => b.y - a.y)[0];
        if (stavkaOznakeValute) {
          const [, vy1, , vy2] = pravougaonikUViewport(
            viewport,
            stavkaOznakeValute.x,
            stavkaOznakeValute.y,
            stavkaOznakeValute.x + stavkaOznakeValute.sirina,
            stavkaOznakeValute.y + stavkaOznakeValute.visina,
          );
          granicaPiksela = Math.max(Math.min(vy1, vy2) - 2, 0);
        }
      }
    } finally {
      await zadatak.destroy();
    }
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, slika.width, granicaPiksela);
  return canvas.toBuffer("image/png");
}
