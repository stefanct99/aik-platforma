// Korak "Mejlovi banke 8h" - testovi za popuni-za-bankemail.ts (orkestracija: pravi podaci BankEmail-a/
// firme -> plan/mapa/popuna). Sintetički PDF-ovi za devizno/dinarsko obaveštenje (FAKE_MAPA_OBRASCA=1,
// nikad stvaran sadržaj); Zahtev se testira nad STVARNO ISPORUČENIM šablonom (sabloni/zahtev-prenos-novi.pdf,
// već dokazano bez ličnih podataka) preko SEMENOVANE mape u aik_test (scripts/seed-obrasci.ts) - integracioni
// test (aik_test), isti princip kao ostali *-db.test.ts fajlovi u projektu.
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument, PDFDict, PDFName } from "pdf-lib";
import { prisma } from "../prisma";
import { izvuciPlanObrasca, izracunajOtisakObrasca } from "./plan-obrasca";
import { popuniPraviZahtev, popuniPravoObavestenje } from "./popuni-za-bankemail";

// 1x1 crn piksel PNG (javno poznata najmanja moguća PNG slika, isti fiksturni oblik kao popuni-obrazac.test.ts)
// - SAMO za test, nije prava slika potpisa.
const PROBNA_SLIKA_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

// Korak 8h ISPRAVKE (zadatak tačka 1): broj ugrađenih slika (XObject) na stranici - dokazuje da je
// upisiPotpis (popuni-obrazac.ts) stvarno nacrtao sliku potpisa u izlazni PDF, ne samo da poziv nije pukao.
function brojUgradjenihSlikaNaStranici(doc: PDFDocument, indexStranice: number): number {
  const stranica = doc.getPages()[indexStranice];
  const xobjects = stranica.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  return xobjects?.keys().length ?? 0;
}

beforeEach(() => {
  process.env.FAKE_MAPA_OBRASCA = "1";
  process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "OK";
});
afterEach(() => {
  delete process.env.FAKE_MAPA_OBRASCA;
  delete process.env.FAKE_VIZUELNA_PROVERA_POPUNE;
});

const otisciZaCiscenje: string[] = [];
afterAll(async () => {
  if (otisciZaCiscenje.length > 0) {
    await prisma.formTemplate.deleteMany({ where: { fingerprint: { in: otisciZaCiscenje } } });
  }
});

async function zapamtiOtisakZaCiscenje(bajtovi: Buffer) {
  otisciZaCiscenje.push(izracunajOtisakObrasca(await izvuciPlanObrasca(bajtovi)));
}

async function sintetickiDeviznoObavestenje(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 300]);
  page.drawText("Test popuna devizno obavestenje", { x: 10, y: 280, size: 10 });
  const form = doc.getForm();
  form.createTextField("polje_sifra").addToPage(page, { x: 10, y: 240, width: 60, height: 20, borderWidth: 0 });
  form.createTextField("polje_broj_fakture").addToPage(page, { x: 80, y: 240, width: 80, height: 20, borderWidth: 0 });
  form.createTextField("polje_godina").addToPage(page, { x: 170, y: 240, width: 60, height: 20, borderWidth: 0 });
  form.createTextField("polje_neto").addToPage(page, { x: 240, y: 240, width: 100, height: 20, borderWidth: 0 });
  [
    "OBRASCI_TEST_ULOGA:sifra_osnova:POLJE:polje_sifra:0.9",
    "OBRASCI_TEST_ULOGA:broj_fakture:POLJE:polje_broj_fakture:0.9",
    "OBRASCI_TEST_ULOGA:godina_fakture:POLJE:polje_godina:0.9",
    "OBRASCI_TEST_ULOGA:neto_iznos:POLJE:polje_neto:0.9",
    // Korak 8h ISPRAVKE (zadatak tačka 1): mesto za potpis, van svih drugih ciljnih pravougaonika/markera.
    "OBRASCI_TEST_ULOGA:potpis:TACKA:0:10:10:150:50:0.9",
  ].forEach((marker, i) => page.drawText(marker, { x: 10, y: 200 - i * 15, size: 6 }));
  return Buffer.from(await doc.save());
}

async function sintetickoDinarskoObavestenje(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 300]);
  page.drawText("Test popuna dinarsko obavestenje", { x: 10, y: 280, size: 10 });
  [
    "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:230:40:15:0.9",
    "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:60:230:40:15:0.9",
    "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:110:230:40:15:0.9",
    "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:160:230:60:15:0.9",
    "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:10:200:150:15:0.9",
    // Korak 8h ISPRAVKE (zadatak tačka 1): mesto za potpis, van svih drugih ciljnih pravougaonika/markera.
    "OBRASCI_TEST_ULOGA:potpis:TACKA:0:300:230:150:50:0.9",
  ].forEach((marker, i) => page.drawText(marker, { x: 10, y: 150 - i * 15, size: 6 }));
  return Buffer.from(await doc.save());
}

describe("popuniPravoObavestenje (devizno, AcroForm)", () => {
  it("popunjava obavezna polja i vraća ok:true", async () => {
    const bajtovi = await sintetickiDeviznoObavestenje();
    await zapamtiOtisakZaCiscenje(bajtovi);

    const rezultat = await popuniPravoObavestenje({
      bajtovi,
      jeDinarski: false,
      sifraOsnova: "302",
      brojFakture: "25/26-11",
      godinaFakture: "2026",
      netoIznosPara: 191_997,
      partijaKnjizenja: null,
      potpisPng: null,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const popunjen = await PDFDocument.load(rezultat.pdf);
    // Forma je spljoštena posle popune (popuni-obrazac.ts, plan.imaPolja) - vrednosti se čitaju iz teksta
    // stranice preko izvuciPlanObrasca, isti princip kao izvrsiProveruPoslePopune.
    const planPosle = await izvuciPlanObrasca(rezultat.pdf);
    const tekst = planPosle.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekst).toContain("302");
    expect(tekst).toContain("25/26-11");
    expect(tekst).toContain("2026");
    expect(tekst).toContain("1919,97");
    expect(popunjen.getForm().getFields()).toHaveLength(0);
  });

  it("nedostaje broj fakture (bez povezane fakture) - polje ostaje PRAZNO, ne 'Nije uneto'", async () => {
    const bajtovi = await sintetickiDeviznoObavestenje();
    await zapamtiOtisakZaCiscenje(bajtovi);

    const rezultat = await popuniPravoObavestenje({
      bajtovi,
      jeDinarski: false,
      sifraOsnova: "302",
      brojFakture: null,
      godinaFakture: null,
      netoIznosPara: 100_000,
      partijaKnjizenja: null,
      potpisPng: null,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const planPosle = await izvuciPlanObrasca(rezultat.pdf);
    const tekst = planPosle.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekst).not.toContain("Nije uneto");
  });

  // Korak 8h ISPRAVKE (zadatak tačka 1): kad potpis firme postoji, mora stvarno da se nacrta u popunjeni PDF.
  it("kad potpis firme postoji, slika potpisa je ugrađena u popunjeni PDF", async () => {
    const bajtovi = await sintetickiDeviznoObavestenje();
    await zapamtiOtisakZaCiscenje(bajtovi);

    const rezultat = await popuniPravoObavestenje({
      bajtovi,
      jeDinarski: false,
      sifraOsnova: "302",
      brojFakture: "25/26-11",
      godinaFakture: "2026",
      netoIznosPara: 191_997,
      partijaKnjizenja: null,
      potpisPng: PROBNA_SLIKA_PNG,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const popunjen = await PDFDocument.load(rezultat.pdf);
    expect(brojUgradjenihSlikaNaStranici(popunjen, 0)).toBeGreaterThan(0);
  });
});

describe("popuniPravoObavestenje (dinarsko, ravan PDF)", () => {
  it("popunjava obaveznu partiju knjiženja i vraća ok:true", async () => {
    const bajtovi = await sintetickoDinarskoObavestenje();
    await zapamtiOtisakZaCiscenje(bajtovi);

    const rezultat = await popuniPravoObavestenje({
      bajtovi,
      jeDinarski: true,
      sifraOsnova: "302",
      brojFakture: "9/26-12",
      godinaFakture: "2026",
      netoIznosPara: 27_113_678,
      partijaKnjizenja: "160-0000000000000-02",
      potpisPng: null,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const planPosle = await izvuciPlanObrasca(rezultat.pdf);
    const tekst = planPosle.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekst).toContain("160-0000000000000-02");
    expect(tekst).toContain("271,136.78 RSD");
  });

  // Korak 8h ISPRAVKE (zadatak tačka 1): kad potpis firme postoji, mora stvarno da se nacrta u popunjeni PDF
  // (ravan obrazac, isto kao devizno iznad).
  it("kad potpis firme postoji, slika potpisa je ugrađena u popunjeni PDF", async () => {
    const bajtovi = await sintetickoDinarskoObavestenje();
    await zapamtiOtisakZaCiscenje(bajtovi);

    const rezultat = await popuniPravoObavestenje({
      bajtovi,
      jeDinarski: true,
      sifraOsnova: "302",
      brojFakture: "9/26-12",
      godinaFakture: "2026",
      netoIznosPara: 27_113_678,
      partijaKnjizenja: "160-0000000000000-02",
      potpisPng: PROBNA_SLIKA_PNG,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const popunjen = await PDFDocument.load(rezultat.pdf);
    expect(brojUgradjenihSlikaNaStranici(popunjen, 0)).toBeGreaterThan(0);
  });
});

describe("popuniPraviZahtev (nad stvarno isporučenim šablonom, sabloni/zahtev-prenos-novi.pdf)", () => {
  it("popunjava obavezne uloge preko seed mape (aik_test) i vraća ok:true", async () => {
    const rezultat = await popuniPraviZahtev({
      naziv: "Test Preduzece DOO",
      telefon: "011/000-0000",
      maticniBroj: "00000000",
      iznosPara: 191_997,
      valuta: "EUR",
      deviznRacun: "RS35000000000000000000",
      tekuciRacun: "160-0000000000000-02",
      datum: new Date("2026-12-15"),
      potpisPng: null,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const planPosle = await izvuciPlanObrasca(rezultat.pdf);
    const tekst = planPosle.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekst).toContain("Test Preduzece DOO");
    expect(tekst).toContain("1919.97");
    expect(tekst).toContain("15.12.2026.");
  });

  // Korak 8h ISPRAVKE (zadatak tačka 1): seed mapa (scripts/seed-obrasci.ts, FIELD "001") već sadrži ulogu
  // potpis za ovaj šablon - kad potpis firme postoji, mora stvarno da se nacrta u popunjeni PDF.
  it("kad potpis firme postoji, slika potpisa je ugrađena u popunjeni PDF", async () => {
    const rezultat = await popuniPraviZahtev({
      naziv: "Test Preduzece DOO",
      telefon: "011/000-0000",
      maticniBroj: "00000000",
      iznosPara: 191_997,
      valuta: "EUR",
      deviznRacun: "RS35000000000000000000",
      tekuciRacun: "160-0000000000000-02",
      datum: new Date("2026-12-15"),
      potpisPng: PROBNA_SLIKA_PNG,
    });

    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const popunjen = await PDFDocument.load(rezultat.pdf);
    expect(brojUgradjenihSlikaNaStranici(popunjen, 0)).toBeGreaterThan(0);
  });
});
