// Korak "Mejlovi banke 8c popravka" - testovi za render-obrasca.ts: maska zaglavlja (tačka 4 - LJUDSKI
// pregledi NIKAD ne smeju podrazumevano da prikažu stvarne lične podatke iz zaglavlja), numerisani okviri
// (tačka 2) i detekcija ćelija tabele (popravka 2, tačka 1). Sintetički PDF-ovi sa OBOJENIM pravougaonicima
// ili CRTANIM LINIJAMA (ne pravim podacima) da bi se ponašanje moglo proveriti po PIKSELIMA/GEOMETRIJI, bez
// ikakvih ličnih vrednosti.
import { describe, expect, it } from "vitest";
import { PDFDocument, rgb } from "pdf-lib";
import { createCanvas, Image } from "@napi-rs/canvas";
import { izvuciPlanObrasca } from "./plan-obrasca";
import {
  detektujCelijeTabele,
  izracunajSlobodanProstorPoRasteru,
  maskirajZaglavlje,
  renderujSaNumerisanimOkvirima,
  renderujStranicu,
} from "./render-obrasca";
import type { MapaObrasca } from "./mapa-obrasca";

// Gusta tabela sa 7 kolona x 2 reda (zaglavlje + 1 prazan red), nacrtana ISKLJUČIVO linijama (page.drawLine)
// - BEZ teksta u zaglavljima (ekvivalent "nečitljivom ili kao slika" zaglavlju - zadatak tačka 4 popravke 2)
// da bi se potvrdilo da detekcija ćelija zavisi ISKLJUČIVO od geometrije linija, nikad od sadržaja teksta.
async function gustaTabelaPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([620, 400]);
  const xLinije = [20, 100, 180, 260, 340, 420, 500, 580];
  const yLinije = [260, 280, 300];
  for (const y of yLinije) {
    page.drawLine({ start: { x: xLinije[0], y }, end: { x: xLinije[xLinije.length - 1], y }, thickness: 1.5, color: rgb(0, 0, 0) });
  }
  for (const x of xLinije) {
    page.drawLine({ start: { x, y: yLinije[0] }, end: { x, y: yLinije[yLinije.length - 1] }, thickness: 1.5, color: rgb(0, 0, 0) });
  }
  return Buffer.from(await doc.save());
}

async function ucitajPiksel(png: Buffer, x: number, y: number): Promise<Uint8ClampedArray> {
  const slika = new Image();
  slika.src = png;
  const canvas = createCanvas(slika.width, slika.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(slika, 0, 0);
  return ctx.getImageData(x, y, 1, 1).data;
}

describe("maskirajZaglavlje", () => {
  it("prekriva SVE iznad natpisa 'Oznaka valute...' belom bojom, ostavlja ostatak netaknut", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 300]);
    // "Zaglavlje" (gde bi u pravom obrascu bili lični podaci) - crven pravougaonik pri vrhu strane.
    page.drawRectangle({ x: 0, y: 250, width: 200, height: 50, color: rgb(1, 0, 0) });
    page.drawText("Oznaka valute i iznos priliva", { x: 10, y: 200, size: 10 });
    // "Telo" obrasca (ispod natpisa) - plavi pravougaonik, NE sme biti maskiran.
    page.drawRectangle({ x: 0, y: 50, width: 200, height: 50, color: rgb(0, 0, 1) });
    const bajtovi = Buffer.from(await doc.save());

    const plan = await izvuciPlanObrasca(bajtovi);
    const { png } = await renderujStranicu(bajtovi, 0);
    const maskirano = await maskirajZaglavlje(png, plan, 0, null, undefined, bajtovi);

    // Tačka koja je PRE maskiranja bila crvena (u zaglavlju) - sada mora biti bela.
    const gore = await ucitajPiksel(maskirano, 10, 5);
    expect(Array.from(gore.slice(0, 3))).toEqual([255, 255, 255]);

    // Tačka u plavom pravougaoniku (ispod natpisa) - NETAKNUTA, plava komponenta i dalje dominira.
    const dole = await ucitajPiksel(maskirano, 10, 340);
    expect(dole[2]).toBeGreaterThan(dole[0]);
  });

  it("bez natpisa 'Oznaka valute' - maskira gornjih 25% visine stranice", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 400]);
    page.drawRectangle({ x: 0, y: 350, width: 200, height: 50, color: rgb(1, 0, 0) });
    page.drawText("Neki sasvim drugi natpis", { x: 10, y: 300, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const plan = await izvuciPlanObrasca(bajtovi);
    const { png } = await renderujStranicu(bajtovi, 0);
    const maskirano = await maskirajZaglavlje(png, plan, 0, null);

    const gore = await ucitajPiksel(maskirano, 5, 5);
    expect(Array.from(gore.slice(0, 3))).toEqual([255, 255, 255]);
  });

  it("popravka: sadržaj IZMEĐU natpisa 'Oznaka valute' i mapiranog polja (npr. nalogodavac/SWIFT detalji) se TAKOĐE maskira, ne samo ono iznad natpisa", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 450]);
    // Zaglavlje (iznad natpisa) - crveno.
    page.drawRectangle({ x: 0, y: 400, width: 200, height: 50, color: rgb(1, 0, 0) });
    page.drawText("Oznaka valute i iznos priliva", { x: 10, y: 350, size: 10 });
    // "Nalogodavac / SWIFT detalji" zona - ISPOD natpisa, ali IZNAD mapiranog polja - zeleno. Stari (pre
    // popravke) kriterijum bi ovo ostavio vidljivim jer je ispod "Oznaka valute" - to je bio propust.
    page.drawRectangle({ x: 0, y: 250, width: 200, height: 50, color: rgb(0, 1, 0) });
    const form = doc.getForm();
    const polje = form.createTextField("TestPolje");
    polje.addToPage(page, { x: 10, y: 150, width: 100, height: 20 });
    // "Telo" obrasca ispod mapiranog polja - plavo, mora ostati vidljivo.
    page.drawRectangle({ x: 0, y: 50, width: 200, height: 50, color: rgb(0, 0, 1) });
    const bajtovi = Buffer.from(await doc.save());

    const plan = await izvuciPlanObrasca(bajtovi);
    const { png } = await renderujStranicu(bajtovi, 0);
    const mapa: MapaObrasca = {
      vrsta: "zahtev_prodaja_deviza",
      vrstaPredlogAi: "zahtev_prodaja_deviza",
      uloge: { sifra_osnova: { cilj: { tip: "polje", ime: "TestPolje" }, pouzdanost: 0.9, obrazlozenje: "test" } },
    };
    const maskirano = await maskirajZaglavlje(png, plan, 0, mapa, undefined, bajtovi);

    const zaglavlje = await ucitajPiksel(maskirano, 10, 10);
    expect(Array.from(zaglavlje.slice(0, 3))).toEqual([255, 255, 255]);

    // Ranije bi ovo "procurelo" (ostalo zeleno) - sada mora biti maskirano, jer je iznad mapiranog polja.
    const izmedju = await ucitajPiksel(maskirano, 10, 260);
    expect(Array.from(izmedju.slice(0, 3))).toEqual([255, 255, 255]);

    // Telo ispod mapiranog polja - NETAKNUTO, plava komponenta i dalje dominira.
    const telo = await ucitajPiksel(maskirano, 10, 560);
    expect(telo[2]).toBeGreaterThan(telo[0]);
  });

  it("popravka: mapirani POTPIS pri dnu strane ne sme da povuče granicu nadole i prekrije tabelu/telo", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 450]);
    page.drawRectangle({ x: 0, y: 400, width: 200, height: 50, color: rgb(1, 0, 0) }); // zaglavlje
    const form = doc.getForm();
    const poljeOsnova = form.createTextField("Osnova");
    poljeOsnova.addToPage(page, { x: 10, y: 300, width: 100, height: 20 }); // prvi red tabele - blizu vrha
    // "Telo"/tabela ispod prvog mapiranog polja, a IZNAD potpisa - zeleno, mora ostati vidljivo.
    page.drawRectangle({ x: 0, y: 150, width: 200, height: 50, color: rgb(0, 1, 0) });
    const poljePotpis = form.createTextField("Potpis");
    poljePotpis.addToPage(page, { x: 10, y: 10, width: 100, height: 20 }); // potpis sasvim pri dnu
    const bajtovi = Buffer.from(await doc.save());

    const plan = await izvuciPlanObrasca(bajtovi);
    const { png } = await renderujStranicu(bajtovi, 0);
    const mapa: MapaObrasca = {
      vrsta: "zahtev_prodaja_deviza",
      vrstaPredlogAi: "zahtev_prodaja_deviza",
      uloge: {
        sifra_osnova: { cilj: { tip: "polje", ime: "Osnova" }, pouzdanost: 0.9, obrazlozenje: "test" },
        potpis: { cilj: { tip: "polje", ime: "Potpis" }, pouzdanost: 0.9, obrazlozenje: "test" },
      },
    };
    const maskirano = await maskirajZaglavlje(png, plan, 0, mapa, undefined, bajtovi);

    const zaglavlje = await ucitajPiksel(maskirano, 10, 10);
    expect(Array.from(zaglavlje.slice(0, 3))).toEqual([255, 255, 255]);

    // Tabela/telo IZMEĐU prvog polja i potpisa - mora ostati vidljivo (zeleno), granica NIJE povučena do dna.
    const telo = await ucitajPiksel(maskirano, 10, 400);
    expect(telo[1]).toBeGreaterThan(telo[0]);
    expect(telo[1]).toBeGreaterThan(telo[2]);
  });
});

describe("renderujSaNumerisanimOkvirima", () => {
  it("vraća po jednu sliku za svaku stranicu obrasca", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]).drawText("Natpis", { x: 10, y: 100 });
    const bajtovi = Buffer.from(await doc.save());
    const plan = await izvuciPlanObrasca(bajtovi);

    const stranice = await renderujSaNumerisanimOkvirima(bajtovi, plan);
    expect(stranice).toHaveLength(1);
    expect(stranice[0].stranica).toBe(0);
    expect(stranice[0].png.length).toBeGreaterThan(0);
  });

  it("uključuje i numerisane okvire ĆELIJA (plavo, 'C<broj>') kad se proslede", async () => {
    const bajtovi = await gustaTabelaPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const celije = await detektujCelijeTabele(bajtovi, plan.stranice);
    expect(celije.length).toBeGreaterThan(0);

    const stranice = await renderujSaNumerisanimOkvirima(bajtovi, plan, celije);
    expect(stranice).toHaveLength(1);
    expect(stranice[0].png.length).toBeGreaterThan(0);
  });
});

describe("detektujCelijeTabele (popravka 2, tačka 1)", () => {
  it("gusta tabela (7 kolona x 2 reda, zaglavlje BEZ teksta) - pronalazi tačno 14 ćelija, u redosledu čitanja", async () => {
    const bajtovi = await gustaTabelaPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const celije = await detektujCelijeTabele(bajtovi, plan.stranice);

    expect(celije).toHaveLength(14);
    expect(celije.every((c) => c.stranica === 0)).toBe(true);

    // Redosled čitanja: prvih 7 (zaglavlje) idu levo->desno rastućim x, pa isto za sledećih 7 (podaci).
    const zaglavlje = celije.slice(0, 7);
    const podaci = celije.slice(7, 14);
    for (let i = 1; i < zaglavlje.length; i++) expect(zaglavlje[i].x).toBeGreaterThan(zaglavlje[i - 1].x);
    for (let i = 1; i < podaci.length; i++) expect(podaci[i].x).toBeGreaterThan(podaci[i - 1].x);
    // Zaglavlje je IZNAD podataka (veći PDF y - y raste nagore).
    expect(zaglavlje[0].y).toBeGreaterThan(podaci[0].y);

    // Širine ćelija odgovaraju koloni širine 80pt (sa linijom debljine ~1.5pt oduzetom sa obe strane).
    for (const c of [...zaglavlje, ...podaci]) {
      expect(c.sirina).toBeGreaterThan(70);
      expect(c.sirina).toBeLessThanOrEqual(80.5);
      expect(c.visina).toBeGreaterThan(14);
      expect(c.visina).toBeLessThanOrEqual(20.5);
    }
  });

  it("obrazac BEZ nacrtanih linija - 0 ćelija, ne greška", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]).drawText("Samo tekst, nema tabele", { x: 10, y: 100 });
    const bajtovi = Buffer.from(await doc.save());
    const plan = await izvuciPlanObrasca(bajtovi);

    const celije = await detektujCelijeTabele(bajtovi, plan.stranice);
    expect(celije).toEqual([]);
  });
});

describe("izracunajSlobodanProstorPoRasteru (popravka 3, tačka 2)", () => {
  const STRANICE = [{ sirina: 400, visina: 300 }];

  it("desno_od - tekst DALEKO desno - staje (veliki slobodan prostor)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Label:", { x: 20, y: 200, size: 12 });
    page.drawText("Drugi natpis daleko", { x: 300, y: 200, size: 12 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 198, sirina: 40, visina: 14 };
    const rez = await izracunajSlobodanProstorPoRasteru(bajtovi, STRANICE, natpis, "desno_od");
    expect(rez).not.toBeNull();
    if (!rez) return;
    expect(rez.stranica).toBe(0);
    expect(rez.x).toBeGreaterThan(natpis.x + natpis.sirina);
    expect(rez.sirina).toBeGreaterThan(100); // daleko - velik prazan prostor
  });

  it("desno_od - tekst ODMAH desno - ne staje (vraća null, NE izmišlja premali prostor)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Label:", { x: 20, y: 200, size: 12 });
    page.drawText("Odmah pored", { x: 65, y: 200, size: 12 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 198, sirina: 40, visina: 14 };
    const rez = await izracunajSlobodanProstorPoRasteru(bajtovi, STRANICE, natpis, "desno_od");
    expect(rez).toBeNull();
  });

  it("ispod - tekst DALEKO ispod - staje", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Label:", { x: 20, y: 200, size: 12 });
    page.drawText("Natpis daleko ispod", { x: 20, y: 50, size: 12 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 198, sirina: 40, visina: 14 };
    const rez = await izracunajSlobodanProstorPoRasteru(bajtovi, STRANICE, natpis, "ispod");
    expect(rez).not.toBeNull();
    if (!rez) return;
    expect(rez.visina).toBeGreaterThan(80); // daleko - velika slobodna visina
  });

  it("ispod - tekst ODMAH ispod - ne staje (vraća null)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Label:", { x: 20, y: 200, size: 12 });
    page.drawText("Odmah ispod", { x: 20, y: 185, size: 12 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 198, sirina: 40, visina: 14 };
    const rez = await izracunajSlobodanProstorPoRasteru(bajtovi, STRANICE, natpis, "ispod");
    expect(rez).toBeNull();
  });

  it("ŠIROKO prazno polje ispod stavke-tabele (scenario 'neto_iznos' vs kolona 'bruto') - raster nalazi PRAVI slobodan prostor, ne ograničen tabelom", async () => {
    // Simulira stvarni raspored: stavka-tabela (sa kolonom "bruto") je IZNAD, natpis "Neto iznos..." je
    // ISPOD tabele sa širokim praznim poljem desno od njega (popravka 3, tačka 1/2) - raster treba da nađe
    // ŠIROK prostor desno od natpisa, ne ograničen onim što je iznad (tabela nije u istom y-opsegu).
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    // "Tabela" sa kolonom bruto - linije + natpis, IZNAD (veći y) natpisa "Neto iznos".
    page.drawLine({ start: { x: 20, y: 280 }, end: { x: 380, y: 280 }, thickness: 1 });
    page.drawLine({ start: { x: 20, y: 250 }, end: { x: 380, y: 250 }, thickness: 1 });
    page.drawText("Iznos bruto potrazivanja", { x: 200, y: 265, size: 8 });
    // Natpis "Neto iznos" ISPOD tabele, sa širokim praznim poljem desno.
    page.drawText("Neto iznos u valuti naplate:", { x: 20, y: 200, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 198, sirina: 140, visina: 12 };
    const rez = await izracunajSlobodanProstorPoRasteru(bajtovi, STRANICE, natpis, "desno_od");
    expect(rez).not.toBeNull();
    if (!rez) return;
    expect(rez.sirina).toBeGreaterThan(100); // nije ograničeno uskom kolonom tabele iznad
  });
});
