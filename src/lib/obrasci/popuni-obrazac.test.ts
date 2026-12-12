// Korak "Mejlovi banke 8c" (+ popravka) - testovi za popuni-obrazac.ts. Sintetički PDF-ovi (pdf-lib), mape
// IZGRAĐENE RUČNO u testu (bez AI/mreže - mapa-obrasca.ts ima svoje testove). Vizuelna provera (popravka
// tačka 3) se UVEK pokreće za ravne obrasce - FAKE_VIZUELNA_PROVERA_POPUNE=OK je podrazumevano postavljen
// (beforeEach) da ti testovi ne pokušaju pravi mrežni poziv; po potrebi se po testu menja na "PADA:<uloga>".
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument, PDFTextField, StandardFonts } from "pdf-lib";
import { izvuciPlanObrasca } from "./plan-obrasca";
import type { MapaObrasca } from "./mapa-obrasca";
import { izracunajPravougaonikZaSliku, izracunajUpisUPravougaonik, popuniObrazac, type PodaciZaPopunu } from "./popuni-obrazac";

beforeEach(() => {
  process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "OK";
});
afterEach(() => {
  delete process.env.FAKE_VIZUELNA_PROVERA_POPUNE;
});

// 1x1 crn piksel PNG (javno poznata najmanja moguća PNG slika) - SAMO za test, nije prava slika potpisa.
const PROBNA_SLIKA_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

async function pdfSaPoljima(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText("Naziv:", { x: 20, y: 250 });
  page.drawText("Iznos:", { x: 20, y: 200 });
  const form = doc.getForm();
  form.createTextField("Naziv").addToPage(page, { x: 100, y: 240, width: 200, height: 20, borderWidth: 0 });
  form.createTextField("Iznos").addToPage(page, { x: 100, y: 190, width: 200, height: 20 });
  const dugme = form.createButton("Reset");
  dugme.addToPage("Reset", page, { x: 300, y: 10, width: 60, height: 20 });
  return Buffer.from(await doc.save());
}

function mapaZaPoljaObrazac(): MapaObrasca {
  return {
    vrsta: "zahtev_prodaja_deviza",
    vrstaPredlogAi: "zahtev_prodaja_deviza",
    uloge: {
      naziv: { cilj: { tip: "polje", ime: "Naziv" }, pouzdanost: 0.95, obrazlozenje: "test" },
      iznos: { cilj: { tip: "polje", ime: "Iznos" }, pouzdanost: 0.95, obrazlozenje: "test" },
      potpis: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 30, sirina: 80, visina: 40 }, pouzdanost: 0.9, obrazlozenje: "test" },
    },
  };
}

async function ravanPdf(opts?: { sirina?: number; visina?: number }): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([opts?.sirina ?? 400, opts?.visina ?? 300]);
  page.drawText("Postojeci tekst obrasca", { x: 20, y: 50, size: 10 });
  return Buffer.from(await doc.save());
}

describe("popuniObrazac - obrazac sa poljima", () => {
  it("popunjava polja, uklanja dugme Reset, flatten-uje formu, provera je ok", async () => {
    const bajtovi = await pdfSaPoljima();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa = mapaZaPoljaObrazac();
    const podaci: PodaciZaPopunu = { naziv: "TEST PREDUZETNIK PR", iznos: "1919,97", potpisPng: PROBNA_SLIKA_PNG };

    const { izlaz, provera } = await popuniObrazac(bajtovi, plan, mapa, podaci);

    expect(provera.ok).toBe(true);
    expect(provera.brojStranicaOk).toBe(true);
    expect(provera.sveVrednostiNaMestu).toBe(true);
    expect(provera.nijedanUpisVanStranice).toBe(true);

    const docPosle = await PDFDocument.load(izlaz);
    expect(docPosle.getForm().getFields().find((f) => f.getName() === "Reset")).toBeUndefined();

    const planPosle = await izvuciPlanObrasca(izlaz);
    const tekstStranice = planPosle.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekstStranice).toContain("TEST PREDUZETNIK PR");
    expect(tekstStranice).toContain("1919,97");
  });

  it("ne dira polje koje nije u mapi", async () => {
    const bajtovi = await pdfSaPoljima();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "zahtev_prodaja_deviza",
      vrstaPredlogAi: "zahtev_prodaja_deviza",
      uloge: { naziv: { cilj: { tip: "polje", ime: "Naziv" }, pouzdanost: 0.95, obrazlozenje: "test" } },
    };

    const docPre = await PDFDocument.load(bajtovi);
    const iznosPre = docPre.getForm().getField("Iznos") as PDFTextField;
    expect(iznosPre.getText() ?? "").toBe("");

    const { izlaz } = await popuniObrazac(bajtovi, plan, mapa, { naziv: "Neko Ime" });
    const planPosle = await izvuciPlanObrasca(izlaz);
    const tekstStranice = planPosle.tekstualneStavke.map((s) => s.tekst).join(" ");
    expect(tekstStranice).toContain("Neko Ime");

    // Polje "Iznos" nije dirano - unutar NJEGOVOG pravougaonika (iz plana PRE popune) ne sme da se nađe
    // nijedna tekstualna stavka POSLE popune (proveravamo po POLOŽAJU, ne po nizu znakova u spojenom tekstu
    // cele stranice, jer redosled stavki iz pdfjs ekstrakcije ne odražava njihov vizuelni raspored).
    const rectIznos = plan.polja.find((p) => p.ime === "Iznos")!.pravougaonik;
    const stavkeUIznosu = planPosle.tekstualneStavke.filter(
      (s) => s.stranica === 0 && s.x >= rectIznos.x && s.x < rectIznos.x + rectIznos.sirina && Math.abs(s.y - rectIznos.y) < rectIznos.visina,
    );
    expect(stavkeUIznosu).toHaveLength(0);
  });
});

describe("popuniObrazac - ravan obrazac (tačka)", () => {
  it("upis na tačku koja NE preklapa postojeći tekst - provera je ok", async () => {
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: { sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 150, sirina: 60, visina: 12 }, pouzdanost: 0.9, obrazlozenje: "test" } },
    };

    const { izlaz, provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302" });

    expect(provera.ok).toBe(true);
    expect(provera.bezPreklapanjaSaPostojecimTekstom).toBe(true);
    const planPosle = await izvuciPlanObrasca(izlaz);
    expect(planPosle.tekstualneStavke.map((s) => s.tekst).join(" ")).toContain("302");
  });

  it("upis na tačku koja PREKLAPA postojeći tekst - bezPreklapanjaSaPostojecimTekstom=false, ok=false", async () => {
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const postojeciNatpis = plan.tekstualneStavke[0];

    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: {
        sifra_osnova: {
          // Dovoljno veliko da vrednost stane (ne testira se font-fit ovde) - i dalje garantovano
          // preklapa postojeći natpis jer deli isto (x, y) poreklo.
          cilj: { tip: "tacka", stranica: 0, x: postojeciNatpis.x, y: postojeciNatpis.y, sirina: 60, visina: 16 },
          pouzdanost: 0.9,
          obrazlozenje: "test",
        },
      },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302" });
    expect(provera.bezPreklapanjaSaPostojecimTekstom).toBe(false);
    expect(provera.ok).toBe(false);
  });

  it("upis van stranice - nijedanUpisVanStranice=false, ok=false", async () => {
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: { sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 380, y: 150, sirina: 60, visina: 12 }, pouzdanost: 0.9, obrazlozenje: "test" } },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302" });
    expect(provera.nijedanUpisVanStranice).toBe(false);
    expect(provera.ok).toBe(false);
  });
});

describe("popuniObrazac - vizuelna provera posle popune (popravka tačka 3)", () => {
  it("ravan obrazac - vizuelna provera se UVEK pokreće, čak i kad su strukturne provere ok", async () => {
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: { sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 150, sirina: 60, visina: 12 }, pouzdanost: 0.9, obrazlozenje: "test" } },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302" });
    expect(provera.vizuelnaProvera).not.toBeNull();
    expect(provera.vizuelnaProvera?.ok).toBe(true);
    expect(provera.ok).toBe(true);
  });

  it("vizuelna provera PADA za jednu ulogu - provera.ok=false, status='treba_pomoc'", async () => {
    process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "PADA:sifra_osnova";
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: { sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 150, sirina: 60, visina: 12 }, pouzdanost: 0.9, obrazlozenje: "test" } },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302" });
    expect(provera.vizuelnaProvera?.ok).toBe(true);
    if (provera.vizuelnaProvera?.ok) {
      expect(provera.vizuelnaProvera.stavke.find((s) => s.uloga === "sifra_osnova")?.naMestu).toBe(false);
    }
    expect(provera.ok).toBe(false);
    expect(provera.status).toBe("treba_pomoc");
  });

  it("obrazac SA poljima, sve uloge visoke pouzdanosti - vizuelna provera se NE pokreće", async () => {
    // Namerno postavljamo PADA - ako bi se provera ipak pokrenula, test bi pukao (dokazuje da se NIJE
    // pokrenula, ne samo da je "ok" slučajno vratila true).
    process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "PADA:naziv";
    const bajtovi = await pdfSaPoljima();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa = mapaZaPoljaObrazac();

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { naziv: "TEST PREDUZETNIK PR", iznos: "1919,97" });
    expect(provera.vizuelnaProvera).toBeNull();
    expect(provera.ok).toBe(true);
  });

  it("obrazac SA poljima ali NISKA pouzdanost jedne uloge - vizuelna provera SE pokreće", async () => {
    process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "OK";
    const bajtovi = await pdfSaPoljima();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "zahtev_prodaja_deviza",
      vrstaPredlogAi: "zahtev_prodaja_deviza",
      uloge: {
        naziv: { cilj: { tip: "polje", ime: "Naziv" }, pouzdanost: 0.7, obrazlozenje: "test" },
      },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { naziv: "TEST PREDUZETNIK PR" });
    expect(provera.vizuelnaProvera).not.toBeNull();
  });

  it("KAPIJA ZA POTPIS (popravka 3, tačka 3): NISKA samoprijavljena pouzdanost (0.3) ALI vizuelna provera OK - provera.ok=true (odluku donosi vizuelna provera, ne pouzdanost)", async () => {
    process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "OK";
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: {
        sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 150, sirina: 60, visina: 12 }, pouzdanost: 0.9, obrazlozenje: "test" },
        potpis: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 30, sirina: 80, visina: 40 }, pouzdanost: 0.3, obrazlozenje: "test" },
      },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302", potpisPng: PROBNA_SLIKA_PNG });
    expect(provera.vizuelnaProvera?.ok).toBe(true);
    expect(provera.ok).toBe(true);
  });

  it("KAPIJA ZA POTPIS (popravka 3, tačka 3): VISOKA samoprijavljena pouzdanost (0.95) ALI vizuelna provera PADA za potpis - provera.ok=false", async () => {
    process.env.FAKE_VIZUELNA_PROVERA_POPUNE = "PADA:potpis";
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: {
        sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 150, sirina: 60, visina: 12 }, pouzdanost: 0.9, obrazlozenje: "test" },
        potpis: { cilj: { tip: "tacka", stranica: 0, x: 20, y: 30, sirina: 80, visina: 40 }, pouzdanost: 0.95, obrazlozenje: "test" },
      },
    };

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302", potpisPng: PROBNA_SLIKA_PNG });
    expect(provera.vizuelnaProvera?.ok).toBe(true);
    if (provera.vizuelnaProvera?.ok) {
      expect(provera.vizuelnaProvera.stavke.find((s) => s.uloga === "potpis")?.naMestu).toBe(false);
    }
    expect(provera.ok).toBe(false);
  });
});

describe("potpis - slika unutar pravougaonika uloge", () => {
  it("čuva odnos stranica i ostaje unutar pravougaonika (šira slika od pravougaonika)", () => {
    const rez = izracunajPravougaonikZaSliku(200, 100, { x: 10, y: 10, sirina: 80, visina: 40 });
    // Slika 2:1, pravougaonik 2:1 - poklapaju se tačno.
    expect(rez).toEqual({ x: 10, y: 10, sirina: 80, visina: 40 });
  });

  it("uža/viša slika od pravougaonika - visina ograničava, centrirano po širini", () => {
    const rez = izracunajPravougaonikZaSliku(100, 100, { x: 0, y: 0, sirina: 80, visina: 40 });
    // Slika 1:1 u pravougaoniku 2:1 - visina (40) ograničava, širina crtanja = 40, centrirano (x=20).
    expect(rez.visina).toBe(40);
    expect(rez.sirina).toBe(40);
    expect(rez.x).toBe(20);
    expect(rez.y).toBe(0);
    // Unutar pravougaonika.
    expect(rez.x).toBeGreaterThanOrEqual(0);
    expect(rez.x + rez.sirina).toBeLessThanOrEqual(80);
  });

  it("popuniObrazac sa potpisPng ne prelazi ivice pravougaonika uloge 'potpis'", async () => {
    const bajtovi = await pdfSaPoljima();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa = mapaZaPoljaObrazac();

    const { provera } = await popuniObrazac(bajtovi, plan, mapa, { naziv: "X", potpisPng: PROBNA_SLIKA_PNG });
    expect(provera.napomene.filter((n) => n.ozbiljno)).toHaveLength(0);
  });
});

describe("izracunajUpisUPravougaonik (popravka 2, tačka 3) - upis u ćeliju/tačku sa smanjenjem fonta", () => {
  async function font() {
    const doc = await PDFDocument.create();
    return doc.embedFont(StandardFonts.Helvetica);
  }

  it("tekst staje na MAX fontu - koristi max veličinu, levo poravnato, vertikalno centrirano", async () => {
    const f = await font();
    const rez = izracunajUpisUPravougaonik(f, "302", { x: 100, y: 200, sirina: 60, visina: 25 });
    expect(rez).not.toBeNull();
    if (!rez) return;
    expect(rez.velicinaFonta).toBe(10);
    expect(rez.x).toBeGreaterThan(100); // pomereno za padding, ne na samu ivicu
    expect(rez.y).toBeGreaterThan(200);
    expect(rez.y).toBeLessThan(225);
  });

  it("dug tekst koji NE staje na max fontu, ali staje na manjem - smanjuje font (popravka tačka 3: 'smanji font do donje granice')", async () => {
    const f = await font();
    const uzak = { x: 0, y: 0, sirina: 70, visina: 25 };
    const najveciKojiStane = izracunajUpisUPravougaonik(f, "PREDUZECE DOO", uzak);
    expect(najveciKojiStane).not.toBeNull();
    if (!najveciKojiStane) return;
    expect(najveciKojiStane.velicinaFonta).toBeLessThan(10);
    expect(najveciKojiStane.velicinaFonta).toBeGreaterThanOrEqual(7);
  });

  it("tekst ne staje NI na minimalnom fontu (7pt) - vraća null (pozivalac mora odbiti, ne seći/preklapati)", async () => {
    const f = await font();
    const rez = izracunajUpisUPravougaonik(f, "OVO JE MNOGO PREDUGACAK TEKST ZA OVU USKU CELIJU", { x: 0, y: 0, sirina: 25, visina: 10 });
    expect(rez).toBeNull();
  });

  it("popuniObrazac - upis u ćeliju (cilj 'tacka') koji ne staje ni na min fontu -> napomena ozbiljno, status treba_pomoc, NIŠTA se ne upisuje", async () => {
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: {
        sifra_osnova: {
          cilj: { tip: "tacka", stranica: 0, x: 200, y: 150, sirina: 25, visina: 10 },
          pouzdanost: 0.9,
          obrazlozenje: "test",
        },
      },
    };

    const { izlaz, provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "OVO JE MNOGO PREDUGAČAK TEKST ZA OVU USKU ĆELIJU" });
    expect(provera.ok).toBe(false);
    expect(provera.napomene.some((n) => n.ozbiljno)).toBe(true);
    const planPosle = await izvuciPlanObrasca(izlaz);
    expect(planPosle.tekstualneStavke.map((s) => s.tekst).join(" ")).not.toContain("PREDUGAČAK");
  });

  it("popuniObrazac - upis u ćeliju 'tacka' koja je dovoljno velika - tekst se upisuje unutar granica ćelije", async () => {
    const bajtovi = await ravanPdf();
    const plan = await izvuciPlanObrasca(bajtovi);
    // Simulira ćeliju tabele (slična veličina kao realne detektovane ćelije - 60x23pt).
    const mapa: MapaObrasca = {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_dinarsko",
      uloge: { sifra_osnova: { cilj: { tip: "tacka", stranica: 0, x: 200, y: 150, sirina: 60, visina: 23 }, pouzdanost: 0.9, obrazlozenje: "test" } },
    };

    const { izlaz, provera } = await popuniObrazac(bajtovi, plan, mapa, { sifra_osnova: "302" });
    expect(provera.ok).toBe(true);
    const planPosle = await izvuciPlanObrasca(izlaz);
    expect(planPosle.tekstualneStavke.map((s) => s.tekst).join(" ")).toContain("302");
  });
});
