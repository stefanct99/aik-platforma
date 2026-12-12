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
import type { PlanObrasca, PravougaonikPlana, StranicaPlana } from "./plan-obrasca";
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
