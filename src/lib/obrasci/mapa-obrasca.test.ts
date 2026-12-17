// Korak "Mejlovi banke 8c" (+ popravka) - testovi za mapa-obrasca.ts. FAKE_MAPA_OBRASCA markeri (bez
// mreže/troška) za većinu scenarija; keš testovi NAMERNO ne postavljaju FAKE marker niti mock Anthropic
// SDK-a - cache HIT mora da vrati rezultat BEZ pokušaja mrežnog poziva (ako keš ne bi presekao put ka AI
// pozivu, test bi visio/pukao na pravom mrežnom pozivu bez API ključa, umesto da odmah vrati keširanu
// vrednost). Popravka: VRSTU sada zadaje pozivalac (treći argument mapirajObrazac), AI-jev savet je
// savetodavan (vrstaPredlogAi) i nikad ne blokira.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument, rgb } from "pdf-lib";
import { izvuciPlanObrasca, izracunajOtisakObrasca } from "./plan-obrasca";
import { mapirajObrazac, type MapaObrasca, type SkladisteMapaObrasca } from "./mapa-obrasca";

async function sintetickiPdf(markeri: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  let y = 270;
  for (const marker of markeri) {
    page.drawText(marker, { x: 10, y, size: 6 });
    y -= 10;
  }
  return Buffer.from(await doc.save());
}

// Isto kao sintetickiPdf, ali SA nacrtanom tabelom (7 kolona x 2 reda, linije, bez teksta u zaglavlju - vidi
// render-obrasca.test.ts) da bi se mogao testirati FAKE marker oblik "CELIJA:<broj>" (popravka 2, tačka 2) -
// markeri idu ISPOD tabele (y < 260) da ne bi upadali u nju.
async function sintetickiPdfSaTabelom(markeri: string[]): Promise<Buffer> {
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
  let y = 230;
  for (const marker of markeri) {
    page.drawText(marker, { x: 10, y, size: 6 });
    y -= 10;
  }
  return Buffer.from(await doc.save());
}

function praznoSkladiste(): SkladisteMapaObrasca & { memorija: Map<string, MapaObrasca> } {
  const memorija = new Map<string, MapaObrasca>();
  return {
    memorija,
    async ucitaj(otisak) {
      return memorija.get(otisak) ?? null;
    },
    async sacuvaj(otisak, mapa) {
      memorija.set(otisak, mapa);
    },
  };
}

beforeEach(() => {
  delete process.env.FAKE_MAPA_OBRASCA;
  delete process.env.FAKE_IZBOR_POTPISA;
});
afterEach(() => {
  delete process.env.FAKE_MAPA_OBRASCA;
  delete process.env.FAKE_IZBOR_POTPISA;
});

describe("mapirajObrazac - FAKE_MAPA_OBRASCA", () => {
  it("bez markera - AI savet vrste je 'nepoznat' (savetodavno), rezultat je treba_pomoc zbog NEDOSTAJUĆIH obaveznih uloga, NE zbog vrste", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf(["Neki nebitan tekst."]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.razlog).toMatch(/naziv/);
  });

  it("marker OBRASCI_TEST_GRESKA_SERVISA - simulira pad AI poziva", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf(["OBRASCI_TEST_GRESKA_SERVISA"]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.razlog).toMatch(/greška servisa/);
  });

  it("marker OBRASCI_TEST_NEVALJAN_ODGOVOR - simulira neispravan izlaz modela", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf(["OBRASCI_TEST_NEVALJAN_ODGOVOR"]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(false);
  });

  it("zahtev_prodaja_deviza sa SVIM obaveznim ulogama visoke pouzdanosti - ok:true, cilj je 'polje' ili 'tacka'", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:TACKA:0:100:200:150:20:0.85",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.mapa.vrsta).toBe("zahtev_prodaja_deviza");
    expect(rezultat.mapa.vrstaPredlogAi).toBe("zahtev_prodaja_deviza");
    expect(rezultat.mapa.uloge.naziv?.cilj).toEqual({ tip: "polje", ime: "Naziv" });
    expect(rezultat.mapa.uloge.datum_zahteva?.cilj).toEqual({ tip: "tacka", stranica: 0, x: 100, y: 200, sirina: 150, visina: 20 });
    expect(rezultat.izCeKa).toBe(false);
  });

  it("AI SAVET vrste se razlikuje od ZADATE vrste - mapa.vrsta ostaje ZADATA, ne blokira", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:obavestenje_devizno", // AI "misli" da je devizno
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    // Aplikacija zna (iz konteksta) da je ovo u stvari zahtev - zadaje tu vrstu eksplicitno.
    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.mapa.vrsta).toBe("zahtev_prodaja_deviza");
    expect(rezultat.mapa.vrstaPredlogAi).toBe("obavestenje_devizno");
  });

  it("obavestenje_dinarsko - partija_knjizenja je OBAVEZNA (za razliku od devizno gde je opciona)", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const markeriBezPartije = [
      "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
      "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:20:200:60:12:0.9",
      "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:20:180:60:12:0.9",
      "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:20:160:60:12:0.9",
      "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:20:140:60:12:0.9",
    ];

    const bajtoviBezPartije = await sintetickiPdf(markeriBezPartije);
    const planBezPartije = await izvuciPlanObrasca(bajtoviBezPartije);
    const bezPartije = await mapirajObrazac(bajtoviBezPartije, planBezPartije, "obavestenje_dinarsko", {});
    expect(bezPartije.ok).toBe(false);
    if (!bezPartije.ok) expect(bezPartije.razlog).toContain("partija_knjizenja");

    // Isti obrazac kao DEVIZNO (ista obavezna lista BEZ partija_knjizenja) - prolazi i bez nje.
    const kaoDevizno = await mapirajObrazac(bajtoviBezPartije, planBezPartije, "obavestenje_devizno", {});
    expect(kaoDevizno.ok).toBe(true);

    const bajtoviSaPartijom = await sintetickiPdf([
      ...markeriBezPartije,
      "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:20:120:60:12:0.9",
    ]);
    const planSaPartijom = await izvuciPlanObrasca(bajtoviSaPartijom);
    const saPartijom = await mapirajObrazac(bajtoviSaPartijom, planSaPartijom, "obavestenje_dinarsko", {});
    expect(saPartijom.ok).toBe(true);
  });

  it("nedostaje obavezna uloga (iznos) - treba_pomoc, razlog navodi ulogu", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.razlog).toContain("iznos");
  });

  it("pouzdanost ispod praga (0.3) se tretira kao 'nema cilja' - treba_pomoc (obrazac SA poljima - popravka 3 tačka 3: prag i dalje blokira)", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    // Popravka 3, tačka 3: prag pouzdanosti i dalje blokira SAMO za obrasce SA poljima (plan.imaPolja=true)
    // - zato ovaj test, za razliku od ostalih u ovom fajlu, mora imati PRAVA AcroForm polja, ne samo marker
    // tekst, da bi zaista testirao taj put.
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    let y = 270;
    for (const marker of [
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.3",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]) {
      page.drawText(marker, { x: 10, y, size: 6 });
      y -= 10;
    }
    const form = doc.getForm();
    for (const ime of ["Naziv", "MaticniBroj", "Iznos", "Valuta", "DevizniRacun", "TekuciRacun", "DatumZahteva"]) {
      form.createTextField(ime).addToPage(page, { x: 10, y, width: 100, height: 10 });
      y -= 12;
    }
    const bajtovi = Buffer.from(await doc.save());
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(true);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.razlog).toContain("iznos");
  });

  it("potpis obavezan SAMO kad je ociKonSlikaPotpisa=true", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const bezPotpisa = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", { ociKonSlikaPotpisa: false });
    expect(bezPotpisa.ok).toBe(true);

    const saPotpisomTrazen = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", { ociKonSlikaPotpisa: true });
    expect(saPotpisomTrazen.ok).toBe(false);
    if (!saPotpisomTrazen.ok) expect(saPotpisomTrazen.razlog).toContain("potpis");
  });

  it("uloga koju obrazac nema ostaje izostavljena (cilj null), ne izmišlja se", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", {});
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.mapa.uloge.sifra_osnova).toBeUndefined();
    expect(rezultat.mapa.uloge.partija_knjizenja).toBeUndefined();
  });

  it("ODNOS marker (ravan obrazac) - cilj se razrešava u 'tacka' na osnovu POLOŽAJA referentne stavke", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    // Stavka 1 (indeks 0 u planu) je prvi marker-red; "desno_od" nje treba da da slobodan prostor do ivice
    // strane (nema sledeće stavke na toj liniji).
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
      "OBRASCI_TEST_ULOGA:sifra_osnova:ODNOS:1:desno_od:0.8",
      "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:20:180:60:12:0.9",
      "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:20:160:60:12:0.9",
      "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:20:140:60:12:0.9",
      "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:20:120:60:12:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", {});
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const cilj = rezultat.mapa.uloge.sifra_osnova?.cilj;
    expect(cilj?.tip).toBe("tacka");
    if (cilj?.tip === "tacka") {
      expect(cilj.stranica).toBe(0);
      expect(cilj.x).toBeGreaterThan(0);
      expect(cilj.sirina).toBeGreaterThan(0);
    }
  });

  it("CELIJA marker (ravan obrazac sa tabelom) - cilj se razrešava u 'tacka' na osnovu DETEKTOVANE ćelije, NIKAD u red zaglavlja ili susednu kolonu", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    // Tabela ima 7 kolona x 2 reda (zaglavlje bez teksta + 1 prazan red) - ćelije 1-7 su zaglavlje
    // (levo->desno), 8-14 su podaci (levo->desno) - vidi detektujCelijeTabele test u render-obrasca.test.ts
    // za potvrdu ovog redosleda. "sifra_osnova" treba da ide u ćeliju 8 (podaci, kolona 1) - PRVU praznu
    // ćeliju ispod zaglavlja iste kolone.
    const bajtovi = await sintetickiPdfSaTabelom([
      "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
      "OBRASCI_TEST_ULOGA:sifra_osnova:CELIJA:8:0.85",
      "OBRASCI_TEST_ULOGA:broj_fakture:CELIJA:9:0.85",
      "OBRASCI_TEST_ULOGA:godina_fakture:CELIJA:10:0.85",
      "OBRASCI_TEST_ULOGA:neto_iznos:CELIJA:12:0.85",
      "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:20:200:60:12:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(false);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", {});
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    const cilj = rezultat.mapa.uloge.sifra_osnova?.cilj;
    expect(cilj?.tip).toBe("tacka");
    if (cilj?.tip !== "tacka") return;
    expect(cilj.stranica).toBe(0);
    // Mora biti ISPOD zaglavlja (y manji - PDF y raste nagore), nikad U zaglavlju (y>=280) ili iznad.
    expect(cilj.y).toBeLessThan(280);
    expect(cilj.y).toBeGreaterThanOrEqual(260);
    // Mora biti u PRVOJ koloni (x u [20,100] opsegu, sa tolerancijom na piksel/linija zaokruživanje), nikad
    // u susednoj koloni.
    expect(cilj.x).toBeGreaterThanOrEqual(19);
    expect(cilj.x + cilj.sirina).toBeLessThanOrEqual(101);
  });

  it("CELIJA marker sa brojem VAN opsega detektovanih ćelija - cilj se razrešava u null (bez pada/izuzetka), status treba_pomoc jer je uloga obavezna", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdfSaTabelom([
      "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
      "OBRASCI_TEST_ULOGA:sifra_osnova:CELIJA:999:0.85",
      "OBRASCI_TEST_ULOGA:broj_fakture:CELIJA:9:0.85",
      "OBRASCI_TEST_ULOGA:godina_fakture:CELIJA:10:0.85",
      "OBRASCI_TEST_ULOGA:neto_iznos:CELIJA:12:0.85",
      "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:20:200:60:12:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);

    // Ne baca izuzetak - "celije[998]" je samo undefined, razresiCilj to tretira kao null, a null za
    // OBAVEZNU ulogu znači treba_pomoc (nikad tiho pogađanje/pisanje u pogrešnu ćeliju).
    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", {});
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.status).toBe("treba_pomoc");
    expect(rezultat.razlog).toContain("sifra_osnova");
  });

  it("ravan obrazac, pouzdanost ISPOD praga za 'potpis' (obavezno) - mapirajObrazac I DALJE ok:true (popravka 3, tačka 3: odluku o prolazu za ravne obrasce donosi vizuelna provera POSLE popune, ne samoprijavljena pouzdanost)", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
      "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:20:200:60:12:0.9",
      "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:20:180:60:12:0.9",
      "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:20:160:60:12:0.9",
      "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:20:140:60:12:0.9",
      "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:20:120:60:12:0.9",
      "OBRASCI_TEST_ULOGA:potpis:TACKA:0:20:20:60:40:0.3",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(false);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", { ociKonSlikaPotpisa: true });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.mapa.uloge.potpis?.pouzdanost).toBe(0.3); // pouzdanost ostaje vidljiva u izveštaju
    expect(rezultat.mapa.uloge.potpis?.cilj).not.toBeNull();
  });
});

// Sintetički PDF SA natpisom za potpis u SLOBODNOM delu stranice (popravka 4) - prvih N markera je tesno
// pakovano (položaj im nije važan, TACKA markeri daju koordinate direktno), natpis "Korisnik priliva" se
// crta ODVOJENO u prostranom delu strane da bi kandidati za potpis imali stvarnog smisla (iznad/ispod/desno
// slobodni, levo blizu ivice strane - namerno odbačen).
async function sintetickiPdfZaPotpis(markeriKompaktni: string[], natpis: { tekst: string; x: number; y: number; size?: number }): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 400]);
  let y = 390;
  for (const marker of markeriKompaktni) {
    page.drawText(marker, { x: 10, y, size: 6 });
    y -= 10;
  }
  page.drawText(natpis.tekst, { x: natpis.x, y: natpis.y, size: natpis.size ?? 10 });
  return Buffer.from(await doc.save());
}

describe("mapirajObrazac - potpis preko kandidata (popravka 4)", () => {
  it("ODNOS marker za potpis - kandidati se generišu, FAKE_IZBOR_POTPISA bira konkretan kandidat, cilj postaje 'tacka' na njegovom mestu", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    process.env.FAKE_IZBOR_POTPISA = "1"; // bira PRVI generisani kandidat ("preko natpisa" - popravka 5, pošto nema linije)
    const bajtovi = await sintetickiPdfZaPotpis(
      [
        "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
        "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:300:350:60:12:0.9",
        "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:300:330:60:12:0.9",
        "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:300:310:60:12:0.9",
        "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:300:290:60:12:0.9",
        "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:300:270:60:12:0.9",
        "OBRASCI_TEST_ULOGA:potpis:ODNOS:8:desno_od:0.8", // stavka 8 = "Korisnik priliva" ispod
      ],
      { tekst: "Korisnik priliva", x: 20, y: 150 },
    );
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(false);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", { ociKonSlikaPotpisa: true });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const cilj = rezultat.mapa.uloge.potpis?.cilj;
    expect(cilj?.tip).toBe("tacka");
    if (cilj?.tip !== "tacka") return;
    expect(cilj.stranica).toBe(0);
    expect(cilj.sirina).toBeGreaterThanOrEqual(120);
    expect(cilj.visina).toBeGreaterThanOrEqual(36);
    // Izabran kandidat je "preko natpisa" (S1 u ovom rasporedu, popravka 5 - dodat PRE "iznad natpisa") -
    // leži UZ/PREKO natpisa (natpis ima y oko 150), ne daleko od njega.
    expect(cilj.y).toBeGreaterThanOrEqual(145);
    expect(cilj.y).toBeLessThanOrEqual(215);
  });

  it("ODNOS marker za potpis, FAKE_IZBOR_POTPISA=NIJEDAN (popravka 7) - AI savetodavan odgovor 'nijedan' NE prekida mapiranje, bira se kandidat[0] po preferenciji", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    process.env.FAKE_IZBOR_POTPISA = "NIJEDAN";
    const bajtovi = await sintetickiPdfZaPotpis(
      [
        "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
        "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:300:350:60:12:0.9",
        "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:300:330:60:12:0.9",
        "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:300:310:60:12:0.9",
        "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:300:290:60:12:0.9",
        "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:300:270:60:12:0.9",
        "OBRASCI_TEST_ULOGA:potpis:ODNOS:8:desno_od:0.8",
      ],
      { tekst: "Korisnik priliva", x: 20, y: 150 },
    );
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", { ociKonSlikaPotpisa: true });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const cilj = rezultat.mapa.uloge.potpis?.cilj;
    expect(cilj?.tip).toBe("tacka");
    if (cilj?.tip !== "tacka") return;
    // Isti kandidat[0] kao u testu iznad (FAKE_IZBOR_POTPISA="1") - AI "nijedan" ne menja odluku.
    expect(cilj.y).toBeGreaterThanOrEqual(145);
    expect(cilj.y).toBeLessThanOrEqual(215);
  });

  it("ODNOS marker za potpis, FAKE_IZBOR_POTPISA bira DRUGI kandidat (popravka 7) - savetodavan predlog NE menja odluku, i dalje kandidat[0]", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    process.env.FAKE_IZBOR_POTPISA = "2"; // AI predlaže DRUGI generisani kandidat (po preferenciji) - ignoriše se
    const bajtovi = await sintetickiPdfZaPotpis(
      [
        "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
        "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:300:350:60:12:0.9",
        "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:300:330:60:12:0.9",
        "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:300:310:60:12:0.9",
        "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:300:290:60:12:0.9",
        "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:300:270:60:12:0.9",
        "OBRASCI_TEST_ULOGA:potpis:ODNOS:8:desno_od:0.8",
      ],
      { tekst: "Korisnik priliva", x: 20, y: 150 },
    );
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", { ociKonSlikaPotpisa: true });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    const cilj = rezultat.mapa.uloge.potpis?.cilj;
    expect(cilj?.tip).toBe("tacka");
    if (cilj?.tip !== "tacka") return;
    // Isti kandidat[0] kao u gornjim testovima, NE kandidat[1] koji je AI "predložio".
    expect(cilj.y).toBeGreaterThanOrEqual(145);
    expect(cilj.y).toBeLessThanOrEqual(215);
  });

  it("ODNOS marker za potpis, natpis TESNO okružen (nema kandidata ni u jednom pravcu) - cilj null, treba_pomoc", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    let y = 190;
    for (const marker of [
      "OBRASCI_TEST_VRSTA:obavestenje_dinarsko",
      "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:200:150:60:12:0.9",
      "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:200:130:60:12:0.9",
      "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:200:110:60:12:0.9",
      "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:200:90:60:12:0.9",
      "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:200:70:60:12:0.9",
      "OBRASCI_TEST_ULOGA:potpis:ODNOS:8:desno_od:0.8",
    ]) {
      page.drawText(marker, { x: 5, y, size: 6 });
      y -= 9;
    }
    // Natpis tesno okružen linijama/tekstom sa sve 4 strane (< 120x36 slobodnog prostora u svakom pravcu).
    page.drawText("Korisnik priliva", { x: 100, y: 95, size: 10 });
    page.drawLine({ start: { x: 0, y: 115 }, end: { x: 300, y: 115 }, thickness: 1 });
    page.drawLine({ start: { x: 0, y: 85 }, end: { x: 300, y: 85 }, thickness: 1 });
    page.drawText("X", { x: 5, y: 95, size: 10 });
    page.drawText("Y", { x: 230, y: 95, size: 10 });
    const bajtovi = Buffer.from(await doc.save());
    const plan = await izvuciPlanObrasca(bajtovi);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_dinarsko", { ociKonSlikaPotpisa: true });
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.status).toBe("treba_pomoc");
    expect(rezultat.razlog).toContain("potpis");
  });
});

describe("mapirajObrazac - skladište (keš po otisku)", () => {
  it("cache HIT vraća keširanu mapu BEZ poziva AI (bez FAKE markera, bez mock SDK-a - ne sme da pokuša mrežni poziv)", async () => {
    const bajtovi = await sintetickiPdf(["Prazan obrazac bez ijednog markera."]);
    const plan = await izvuciPlanObrasca(bajtovi);
    const otisak = izracunajOtisakObrasca(plan);

    // Mora zadovoljiti proveru obaveznih uloga za "obavestenje_devizno" (inače bi se, posle neuspešne
    // provere keša, prešlo na svež poziv - a ovaj test NAMERNO ne mock-uje SDK niti postavlja FAKE marker).
    // vrsta U KEŠU mora da se poklopi sa ZADATOM vrstom (druga provera pre upotrebe keša).
    const seedMapa: MapaObrasca = {
      vrsta: "obavestenje_devizno",
      vrstaPredlogAi: "obavestenje_devizno",
      uloge: {
        sifra_osnova: { cilj: { tip: "polje", ime: "Sifra" }, pouzdanost: 1, obrazlozenje: "test seed" },
        broj_fakture: { cilj: { tip: "polje", ime: "Faktura" }, pouzdanost: 1, obrazlozenje: "test seed" },
        godina_fakture: { cilj: { tip: "polje", ime: "Godina" }, pouzdanost: 1, obrazlozenje: "test seed" },
        neto_iznos: { cilj: { tip: "polje", ime: "NetoIznos" }, pouzdanost: 1, obrazlozenje: "test seed" },
      },
    };
    const skladiste = praznoSkladiste();
    skladiste.memorija.set(otisak, seedMapa);

    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_devizno", { skladiste });
    expect(rezultat).toMatchObject({ ok: true, mapa: seedMapa, izCeKa: true });
  });

  it("keš za DRUGU zadatu vrstu se ignoriše - ide se na svež (FAKE) poziv", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);
    const otisak = izracunajOtisakObrasca(plan);

    const seedZaDrugacijuVrstu: MapaObrasca = {
      vrsta: "obavestenje_devizno",
      vrstaPredlogAi: "obavestenje_devizno",
      uloge: { sifra_osnova: { cilj: { tip: "polje", ime: "Sifra" }, pouzdanost: 1, obrazlozenje: "seed" } },
    };
    const skladiste = praznoSkladiste();
    skladiste.memorija.set(otisak, seedZaDrugacijuVrstu);

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", { skladiste });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.izCeKa).toBe(false);
    expect(rezultat.mapa.vrsta).toBe("zahtev_prodaja_deviza");
  });

  it("uspešno FAKE mapiranje sa skladištem - rezultat se ČUVA pod otiskom", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);
    const otisak = izracunajOtisakObrasca(plan);
    const skladiste = praznoSkladiste();

    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", { skladiste });
    expect(rezultat.ok).toBe(true);
    expect(skladiste.memorija.get(otisak)).toBeTruthy();
    const izKesa = await skladiste.ucitaj(otisak);
    expect(izKesa?.vrsta).toBe("zahtev_prodaja_deviza");
  });

  it("keširana mapa koja ne zadovoljava traženu opciju (potpis) se NE vraća - ide se na svež (FAKE) poziv", async () => {
    const bajtovi = await sintetickiPdf([
      "OBRASCI_TEST_VRSTA:zahtev_prodaja_deviza",
      "OBRASCI_TEST_ULOGA:naziv:POLJE:Naziv:0.95",
      "OBRASCI_TEST_ULOGA:maticni_broj:POLJE:MaticniBroj:0.9",
      "OBRASCI_TEST_ULOGA:iznos:POLJE:Iznos:0.9",
      "OBRASCI_TEST_ULOGA:valuta:POLJE:Valuta:0.9",
      "OBRASCI_TEST_ULOGA:devizni_racun:POLJE:DevizniRacun:0.9",
      "OBRASCI_TEST_ULOGA:tekuci_racun:POLJE:TekuciRacun:0.9",
      "OBRASCI_TEST_ULOGA:datum_zahteva:POLJE:DatumZahteva:0.9",
      "OBRASCI_TEST_ULOGA:potpis:POLJE:Potpis:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);
    const otisak = izracunajOtisakObrasca(plan);

    const seedBezPotpisa: MapaObrasca = {
      vrsta: "zahtev_prodaja_deviza",
      vrstaPredlogAi: "zahtev_prodaja_deviza",
      uloge: {
        naziv: { cilj: { tip: "polje", ime: "Naziv" }, pouzdanost: 1, obrazlozenje: "seed" },
        maticni_broj: { cilj: { tip: "polje", ime: "MaticniBroj" }, pouzdanost: 1, obrazlozenje: "seed" },
        iznos: { cilj: { tip: "polje", ime: "Iznos" }, pouzdanost: 1, obrazlozenje: "seed" },
        valuta: { cilj: { tip: "polje", ime: "Valuta" }, pouzdanost: 1, obrazlozenje: "seed" },
        devizni_racun: { cilj: { tip: "polje", ime: "DevizniRacun" }, pouzdanost: 1, obrazlozenje: "seed" },
        tekuci_racun: { cilj: { tip: "polje", ime: "TekuciRacun" }, pouzdanost: 1, obrazlozenje: "seed" },
        datum_zahteva: { cilj: { tip: "polje", ime: "DatumZahteva" }, pouzdanost: 1, obrazlozenje: "seed" },
      },
    };
    const skladiste = praznoSkladiste();
    skladiste.memorija.set(otisak, seedBezPotpisa);

    process.env.FAKE_MAPA_OBRASCA = "1";
    const rezultat = await mapirajObrazac(bajtovi, plan, "zahtev_prodaja_deviza", { skladiste, ociKonSlikaPotpisa: true });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    // Sveži (FAKE) poziv je pronašao potpis (markeri u PDF-u ga sadrže) - keširana mapa (bez potpisa) nije
    // naivno vraćena.
    expect(rezultat.mapa.uloge.potpis?.cilj).toEqual({ tip: "polje", ime: "Potpis" });
  });
});

// Korak 8h (poslednje pre pregleda, tačka 1): degenerisan plan (bez AcroForm polja i bez ijednog natpisa
// koji preživi izgledaPromenljivaVrednost) mora UVEK biti "treba_pomoc" - nikad keš pogodak, nikad keš
// upis, čak i kad je zadata vrsta ista i AI (FAKE) bi inače "uspeo".
describe("mapirajObrazac - degenerisan otisak (poslednje pre pregleda, tačka 1)", () => {
  it("dva različita nepoznata priloga sa degenerisanim otiskom se NE poklapaju i ništa se ne upisuje u skladište", async () => {
    // Markeri su namerno SVI mešavina slova i cifara (isti oblik kao u bagu iz izveštaja) - nijedan natpis
    // ne preživi filter, bez AcroForm polja -> degenerisan plan. Dva RAZLIČITA priloga (različiti markeri)
    // i dalje dele IDENTIČAN "sirov" otisak - to je tačno opasnost koju ova popravka mora da zaustavi.
    const bajtoviA = await sintetickiPdf(["OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:50:60:15:0.9"]);
    const bajtoviB = await sintetickiPdf(["OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:10:140:120:15:0.9"]);
    const planA = await izvuciPlanObrasca(bajtoviA);
    const planB = await izvuciPlanObrasca(bajtoviB);

    expect(izracunajOtisakObrasca(planA)).toBe(izracunajOtisakObrasca(planB));

    const skladiste = praznoSkladiste();
    const rezultatA = await mapirajObrazac(bajtoviA, planA, "obavestenje_devizno", { skladiste });
    expect(rezultatA).toMatchObject({ ok: false, status: "treba_pomoc" });
    expect(skladiste.memorija.size).toBe(0);

    const rezultatB = await mapirajObrazac(bajtoviB, planB, "obavestenje_devizno", { skladiste });
    expect(rezultatB).toMatchObject({ ok: false, status: "treba_pomoc" });
    expect(skladiste.memorija.size).toBe(0);
  });

  it("obrazac SA bar jednim stabilnim natpisom (bez polja) NIJE degenerisan - keš i dalje radi", async () => {
    process.env.FAKE_MAPA_OBRASCA = "1";
    const bajtovi = await sintetickiPdf([
      "Obrazac bez polja.",
      "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:50:60:15:0.9",
      "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:10:80:200:15:0.9",
      "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:10:110:60:15:0.9",
      "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:10:140:120:15:0.9",
    ]);
    const plan = await izvuciPlanObrasca(bajtovi);
    expect(plan.imaPolja).toBe(false);

    const skladiste = praznoSkladiste();
    const rezultat = await mapirajObrazac(bajtovi, plan, "obavestenje_devizno", { skladiste });
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(skladiste.memorija.size).toBe(1);

    const otisak = izracunajOtisakObrasca(plan);
    const drugiPoziv = await mapirajObrazac(bajtovi, plan, "obavestenje_devizno", { skladiste });
    expect(drugiPoziv).toMatchObject({ ok: true, izCeKa: true, otisak });
  });
});
