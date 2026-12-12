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
  izracunajKandidateZaPotpis,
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

describe("izracunajKandidateZaPotpis (popravka 4, tačka 1)", () => {
  const STRANICE = [{ sirina: 500, visina: 400 }];

  it("(a) linija ISPOD natpisa - nalazi kandidat 'iznad linije', bez mastila, bar 120x36", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([500, 400]);
    page.drawText("Korisnik priliva", { x: 50, y: 200, size: 10 });
    page.drawLine({ start: { x: 50, y: 150 }, end: { x: 250, y: 150 }, thickness: 1 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 50, y: 198, sirina: 120, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, STRANICE, natpis);
    expect(kandidati.length).toBeGreaterThan(0);
    for (const k of kandidati) {
      expect(k.sirina).toBeGreaterThanOrEqual(120);
      expect(k.visina).toBeGreaterThanOrEqual(36);
    }
    // Kandidat "iznad linije" - visina mu seže do blizu y=150 (linija), nalazi se IZNAD linije.
    const uzLiniju = kandidati.find((k) => k.y >= 150 && k.y < 200);
    expect(uzLiniju).toBeDefined();
  });

  it("(b) linija IZNAD natpisa - i dalje nalazi kandidate, uključujući prostor iznad same linije", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([500, 400]);
    page.drawLine({ start: { x: 50, y: 250 }, end: { x: 250, y: 250 }, thickness: 1 });
    page.drawText("Korisnik priliva", { x: 50, y: 200, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 50, y: 198, sirina: 120, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, STRANICE, natpis);
    expect(kandidati.length).toBeGreaterThan(0);
    // Kandidat "iznad linije" (linija je na y=250, iznad natpisa) - treba da bude IZNAD y=250.
    const uzLiniju = kandidati.find((k) => k.y >= 250);
    expect(uzLiniju).toBeDefined();
  });

  it("(c) NEMA linije, samo natpis - nalazi više kandidata (iznad/ispod/levo/desno), sve bez mastila", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([500, 400]);
    page.drawText("Korisnik priliva", { x: 200, y: 200, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 200, y: 198, sirina: 100, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, STRANICE, natpis);
    expect(kandidati.length).toBeGreaterThanOrEqual(3);
    for (const k of kandidati) {
      expect(k.sirina).toBeGreaterThanOrEqual(120);
      expect(k.visina).toBeGreaterThanOrEqual(36);
      expect(k.x).toBeGreaterThanOrEqual(0);
      expect(k.x + k.sirina).toBeLessThanOrEqual(500);
    }
  });

  it("ne premošćuje dva NESRODNA natpisa u istom redu preko velikog praznog razmaka (verifikacija na pravim obrascima: kandidat je zahvatio 'Mesto i datum' i 'Korisnik priliva' kao JEDAN ogroman pravougaonik, >=220pt širine mora biti odbačeno/ograničeno)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 400]);
    page.drawText("Mesto i datum:", { x: 20, y: 50, size: 10 });
    page.drawText("Korisnik priliva", { x: 400, y: 50, size: 10 }); // isti red, daleko desno - veliki prazan razmak između
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 400, y: 48, sirina: 90, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 600, visina: 400 }], natpis);
    for (const k of kandidati) {
      expect(k.sirina).toBeLessThanOrEqual(220);
      // Ne sme da zahvati "Mesto i datum" (x oko 20) - mora ostati blizu sidra (x=400).
      expect(k.x).toBeGreaterThan(150);
    }
  });

  it("odbacuje pravac koji je blokiran tekstom ODMAH pored (ne staje na min. 120x36)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([500, 400]);
    page.drawText("Korisnik priliva", { x: 20, y: 200, size: 10 });
    page.drawText("Odmah desno od natpisa", { x: 85, y: 200, size: 10 }); // blokira "desno" (< 120pt slobodno)
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 198, sirina: 60, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, STRANICE, natpis);
    // "desno" bi počinjao odmah uz natpis (x blizu 83) - taj pravac ne treba da postoji u rezultatu.
    const blokiranDesno = kandidati.find((k) => k.x >= 81 && k.x <= 90);
    expect(blokiranDesno).toBeUndefined();
    // Drugi pravci (iznad/ispod/levo) i dalje treba da postoje.
    expect(kandidati.length).toBeGreaterThan(0);
  });

  it("nema slobodnog prostora ni u jednom pravcu (natpis tesno okružen mastilom) - vraća PRAZAN niz (treba_pomoc kod pozivaoca)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    // Natpis tesno uokviren linijama/tekstom sa sve 4 strane, bez dovoljno prostora (< 120x36) ni u jednom
    // pravcu.
    page.drawText("Korisnik priliva", { x: 100, y: 95, size: 10 });
    page.drawLine({ start: { x: 0, y: 115 }, end: { x: 300, y: 115 }, thickness: 1 }); // iznad, blizu
    page.drawLine({ start: { x: 0, y: 85 }, end: { x: 300, y: 85 }, thickness: 1 }); // ispod, blizu
    page.drawText("X", { x: 5, y: 95, size: 10 }); // levo, blizu
    page.drawText("Y", { x: 230, y: 95, size: 10 }); // desno, blizu
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 100, y: 93, sirina: 60, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 300, visina: 200 }], natpis);
    expect(kandidati).toEqual([]);
  });

  it("dinarski raspored bez linije (popravka 5) - natpis pri dnu, uzak pojas iznad njega, drugi tekst dalje iznad - nalazi kandidat 'preko natpisa' i ne zahvata drugi tekst", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Drugi tekst obrasca (zaglavlje tabele)", { x: 20, y: 100, size: 10 }); // dalje iznad
    page.drawText("Korisnik priliva", { x: 20, y: 20, size: 10 }); // natpis sidra, pri dnu
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 18, sirina: 100, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 400, visina: 300 }], natpis);
    expect(kandidati.length).toBeGreaterThan(0);
    // "Preko natpisa" kandidat postoji - DONJA ivica je BAŠ na vrhu natpisa (popravka 6, tačka 2), gornja
    // ivica je izmerena visina pojasa iznad (ograničena na [20,48]pt).
    const prekoNatpisa = kandidati.find((k) => k.y <= natpis.y + natpis.visina + 2 && k.y + k.visina > natpis.y + natpis.visina);
    expect(prekoNatpisa).toBeDefined();
    // Nijedan kandidat ne zahvata "Drugi tekst obrasca" (na y oko 100-112).
    for (const k of kandidati) {
      expect(k.y).toBeLessThan(98);
    }
  });

  it("dinarski raspored bez linije (popravka 5/8) - pojas iznad natpisa uzak (manje od starih 36pt, ali >=24pt POSLE 4pt razmaka od tuđeg mastila) - kandidat 'iznad natpisa' i dalje postoji", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    // Natpis vrh na y~62 (y=50,visina~12); drugi tekst na y=96 -> sirov pojas ~34pt, POSLE 4pt razmaka
    // (popravka 8) ~30pt - i dalje manje od 36, više od 24.
    page.drawText("Drugi tekst obrasca", { x: 20, y: 96, size: 10 });
    page.drawText("Korisnik priliva", { x: 20, y: 50, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 48, sirina: 100, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 400, visina: 300 }], natpis);
    // Kandidat "iznad natpisa" - visina je IZMEĐU 24 i 36 (ne bi postojao sa starim minimumom od 36).
    const iznadNatpisa = kandidati.find((k) => k.y > natpis.y + natpis.visina && k.visina < 36 && k.visina >= 24);
    expect(iznadNatpisa).toBeDefined();
    if (iznadNatpisa) {
      // Razmak od tuđeg mastila (popravka 8) - gornja ivica kandidata NE dodiruje "Drugi tekst obrasca"
      // (čija donja ivica je na y=96) - mora ostati bar ~4pt ispod (dozvoljena mala tolerancija rasterizacije).
      expect(iznadNatpisa.y + iznadNatpisa.visina).toBeLessThanOrEqual(94);
    }
  });

  it("dvoredni blok natpisa (popravka 6, tačka 1-2) - drugi red bloka NIJE tuđe mastilo, visina 'preko natpisa' = izmeren uzak pojas IZNAD CELOG bloka (ne od same stavke)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    // Glavni natpis "Korisnik priliva" (sidro) - stavka čiji je raw cilj tip "stavka_odnos".
    page.drawText("Korisnik priliva", { x: 20, y: 20, size: 10 });
    // Sitniji drugi red bloka, SAMO 6pt iznad glavnog reda (<14pt) - mora se tretirati kao DEO sidra.
    page.drawText("(Pecat i potpis u skladu sa KDP)", { x: 20, y: 38, size: 8 });
    // Tuđi tekst dalje iznad, 30pt iznad VRHA BLOKA (ne vrha same glavne stavke).
    page.drawText("Drugi tekst obrasca", { x: 20, y: 77, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 18, sirina: 100, visina: 12 };
    const drugiRedBloka = { stranica: 0, tekst: "(Pecat i potpis u skladu sa KDP)", x: 20, y: 36, sirina: 140, visina: 9 };
    const { kandidati, odbaceni } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 400, visina: 300 }], natpis, [drugiRedBloka]);

    // Blok (natpis + drugi red) ide od y=18 do vrha drugog reda (36+9=45) - "preko natpisa" mora meriti pojas
    // OD TE TAČKE (45), ne od vrha same glavne stavke (18+12=30). Da nije ispravno spojeno u blok, scan bi
    // krenuo od y=30 i odmah (na ~6pt) naišao na drugi red bloka, izmerio bi ~6pt i odbacio kao "premali" -
    // umesto toga treba da nađe pravi, širi pojas (~30pt do "Drugi tekst obrasca" na y=77) i kandidat PROLAZI.
    const prekoNatpisa = odbaceni.find((o) => o.naziv === "preko_natpisa");
    expect(prekoNatpisa).toBeUndefined(); // ne treba da bude odbačen (ni "premali" ni "preklapanje")

    const kandidatPrekoNatpisa = kandidati.find((k) => Math.abs(k.y - 45) < 3);
    expect(kandidatPrekoNatpisa).toBeDefined();
    if (kandidatPrekoNatpisa) {
      // Visina = izmeren pojas (~30pt, vrh bloka=45 do tuđeg mastila na y=77), ne fiksnih 40pt.
      expect(kandidatPrekoNatpisa.visina).toBeGreaterThanOrEqual(20);
      expect(kandidatPrekoNatpisa.visina).toBeLessThanOrEqual(35);
    }
  });

  it("dvoredni blok natpisa (popravka 6, tačka 2) - pojas iznad CELOG bloka uži od 20pt odbacuje kandidata 'preko natpisa' sa razlogom i izmerenom visinom", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Korisnik priliva", { x: 20, y: 20, size: 10 });
    page.drawText("(Pecat i potpis u skladu sa KDP)", { x: 20, y: 38, size: 8 });
    // Tuđi tekst SAMO 12pt iznad vrha bloka (45) - uži od MIN_VISINA_PREKO_NATPISA=20.
    page.drawText("Drugi tekst obrasca", { x: 20, y: 57, size: 10 });
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 18, sirina: 100, visina: 12 };
    const drugiRedBloka = { stranica: 0, tekst: "(Pecat i potpis u skladu sa KDP)", x: 20, y: 36, sirina: 140, visina: 9 };
    const { odbaceni } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 400, visina: 300 }], natpis, [drugiRedBloka]);

    const prekoNatpisa = odbaceni.find((o) => o.naziv === "preko_natpisa");
    expect(prekoNatpisa).toBeDefined();
    expect(prekoNatpisa?.razlog).toBe("premali");
    expect(prekoNatpisa?.izmerenaVisina).toBeLessThan(20);
    expect(prekoNatpisa?.izmerenaVisina).toBeGreaterThan(5);
  });

  it("preko natpisa (popravka 8, tačka 1) - sirov pojas 22pt (>=20, prolazio bi PRE popravke) ALI posle 4pt razmaka od tuđeg mastila ispod 20pt - kandidat se odbacuje, izveštava se visina PRE i POSLE razmaka", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Korisnik priliva", { x: 20, y: 20, size: 10 }); // natpis, vrh bloka na y=32
    page.drawText("Drugi tekst obrasca", { x: 20, y: 54, size: 10 }); // sirov pojas = 54-32 = 22pt
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 20, sirina: 100, visina: 12 };
    const { odbaceni } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 400, visina: 300 }], natpis);

    const prekoNatpisa = odbaceni.find((o) => o.naziv === "preko_natpisa");
    expect(prekoNatpisa).toBeDefined();
    expect(prekoNatpisa?.razlog).toBe("premali");
    // Pre razmaka (~22pt) bi prošao stari prag od 20pt - posle oduzimanja 4pt (popravka 8) pada ispod njega.
    expect(prekoNatpisa?.izmerenaVisinaPreRazmaka).toBeGreaterThanOrEqual(20);
    expect(prekoNatpisa?.izmerenaVisina).toBeLessThan(20);
    expect((prekoNatpisa?.izmerenaVisinaPreRazmaka ?? 0) - (prekoNatpisa?.izmerenaVisina ?? 0)).toBeCloseTo(4, 0);
  });

  it("preko natpisa (popravka 8, tačka 1) - kandidat koji prolazi NIKAD ne dodiruje tuđe mastilo iznad (ostaje bar ~4pt razmaka), i dalje poravnat uz dno (natpis)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawText("Korisnik priliva", { x: 20, y: 20, size: 10 }); // natpis, vrh bloka na y=32
    page.drawText("Drugi tekst obrasca", { x: 20, y: 62, size: 10 }); // sirov pojas = 62-32 = 30pt
    const bajtovi = Buffer.from(await doc.save());

    const natpis = { stranica: 0, x: 20, y: 20, sirina: 100, visina: 12 };
    const { kandidati } = await izracunajKandidateZaPotpis(bajtovi, [{ sirina: 400, visina: 300 }], natpis);

    const prekoNatpisa = kandidati.find((k) => Math.abs(k.y - (natpis.y + natpis.visina)) < 3);
    expect(prekoNatpisa).toBeDefined();
    if (prekoNatpisa) {
      // Donja ivica ostaje UZ natpis (nepromenjeno) - "sleće uz natpis".
      expect(prekoNatpisa.y).toBeCloseTo(natpis.y + natpis.visina, 0);
      // Visina = sirov pojas (30) MINUS razmak (4) = ~26pt (dozvoljena mala tolerancija rasterizacije).
      expect(prekoNatpisa.visina).toBeGreaterThanOrEqual(22);
      expect(prekoNatpisa.visina).toBeLessThanOrEqual(28);
      // Gornja ivica kandidata ostaje bar ~3pt ispod tuđeg teksta (y=62) - ne dodiruje ga.
      expect(prekoNatpisa.y + prekoNatpisa.visina).toBeLessThanOrEqual(59);
    }
  });
});
