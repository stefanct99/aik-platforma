import { describe, expect, it } from "vitest";
import {
  NIJE_UNETO,
  formatProcenatCeo,
  izracunajProdajuDeviza,
  maskirajBrojRacuna,
  nalogodavacPrikaz,
  pripremiNalogZaProdajuDeviza,
  pripremiRasporedPriliva,
  ukloniDijakritike,
} from "./mejl-banke-dokumenti";

describe("izracunajProdajuDeviza", () => {
  it("računa ostatak i procenat tačno iz parametra prodaje (50%)", () => {
    expect(izracunajProdajuDeviza(120_000, 60_000)).toEqual({ ostajeAmount: 60_000, procenat: 50 });
  });

  it("radi za procenat koji nije ceo broj", () => {
    expect(izracunajProdajuDeviza(100_000, 25_000)).toEqual({ ostajeAmount: 75_000, procenat: 25 });
    const { procenat } = izracunajProdajuDeviza(90_000, 30_000);
    expect(procenat).toBeCloseTo(33.333, 2);
  });

  it("prodaja celog priliva ostavlja 0 na računu (100%)", () => {
    expect(izracunajProdajuDeviza(50_000, 50_000)).toEqual({ ostajeAmount: 0, procenat: 100 });
  });

  it("ne deli nulom kad priliv nije pozitivan", () => {
    expect(izracunajProdajuDeviza(0, 0)).toEqual({ ostajeAmount: 0, procenat: 0 });
  });
});

describe("formatProcenatCeo", () => {
  it("zaokružuje na celu jedinicu, srpski format", () => {
    expect(formatProcenatCeo(50)).toBe("50");
    expect(formatProcenatCeo(33.333)).toBe("33");
    expect(formatProcenatCeo(66.666)).toBe("67");
  });
});

describe("maskirajBrojRacuna", () => {
  it("maskira srednji deo domaćeg formata banka-broj-kontrola, prva i zadnja grupa ostaju vidljive", () => {
    expect(maskirajBrojRacuna("160-1234567-90")).toBe("160-••••-90");
  });

  it("maskira nezavisno od dužine srednje grupe (ne otkriva dužinu)", () => {
    expect(maskirajBrojRacuna("160-1-90")).toBe("160-••••-90");
    expect(maskirajBrojRacuna("160-123456789012345-90")).toBe("160-••••-90");
  });

  it("ima odbranu za format bez crtica", () => {
    expect(maskirajBrojRacuna("1234567890")).toBe("12••••90");
    expect(maskirajBrojRacuna("12")).toBe("••••");
  });
});

describe("ukloniDijakritike / nalogodavacPrikaz", () => {
  it("skida sve srpske dijakritike, đ postaje dvoslov dj", () => {
    expect(ukloniDijakritike("Đorđe čćžš")).toBe("Djordje cczs");
  });

  it("nalogodavacPrikaz spaja ime vlasnika i naziv firme, bez dijakritika, VELIKIM SLOVIMA", () => {
    expect(nalogodavacPrikaz("Stefan Milošević", "Stephortless")).toBe("STEFAN MILOSEVIC STEPHORTLESS");
  });
});

describe("pripremiRasporedPriliva", () => {
  const osnovniUlaz = {
    jeDinarski: false,
    datum: new Date(Date.UTC(2026, 10, 15)),
    ownerName: "Stefan Milošević",
    businessName: "Stephortless",
    pib: "123456789",
    banka: "Erste Bank",
    racun: "RS35123456789012345678",
    iznosPriliva: 120_000,
    valutaPriliva: "EUR",
    posiljalac: "Acme Inc.",
    brojFakture: "25/26-14",
    sifraOsnova: "302",
    partijaKnjizenja: null,
  };

  it("popunjava sva polja kad su svi podaci poznati (devizni - partija knjiženja je null, ne prikazuje se)", () => {
    const podaci = pripremiRasporedPriliva(osnovniUlaz);
    expect(podaci).toEqual({
      jeDinarski: false,
      datum: "15.11.2026.",
      nalogodavac: "STEFAN MILOSEVIC STEPHORTLESS",
      pib: "123456789",
      banka: "Erste Bank",
      iban: "RS35123456789012345678",
      iznosPriliva: "1.200,00 EUR",
      posiljalac: "Acme Inc.",
      brojFakture: "25/26-14",
      osnovPriliva: NIJE_UNETO,
      sifraOsnova: "302",
      partijaKnjizenja: null,
      potpis: "Stefan Milošević",
    });
  });

  it("osnov priliva je UVEK 'Nije uneto' (nema izvora u projektu), šifra osnova dolazi iz podešavanja firme", () => {
    const podaci = pripremiRasporedPriliva(osnovniUlaz);
    expect(podaci.osnovPriliva).toBe(NIJE_UNETO);
    expect(podaci.sifraOsnova).toBe("302");
  });

  it("šifra osnova prazna/samo-razmak postaje 'Nije uneto', ne prazan string", () => {
    expect(pripremiRasporedPriliva({ ...osnovniUlaz, sifraOsnova: "   " }).sifraOsnova).toBe(NIJE_UNETO);
  });

  it("nedostajući podaci (banka/račun/iznos/faktura) postaju 'Nije uneto', ne izmišljena vrednost", () => {
    const podaci = pripremiRasporedPriliva({
      ...osnovniUlaz,
      banka: null,
      racun: null,
      iznosPriliva: null,
      valutaPriliva: null,
      brojFakture: null,
    });
    expect(podaci.banka).toBe(NIJE_UNETO);
    expect(podaci.iban).toBe(NIJE_UNETO);
    expect(podaci.iznosPriliva).toBe(NIJE_UNETO);
    expect(podaci.brojFakture).toBe(NIJE_UNETO);
  });

  it("dinarski: partija knjiženja se prenosi (trim), prazna/null postaje 'Nije uneto'", () => {
    expect(pripremiRasporedPriliva({ ...osnovniUlaz, jeDinarski: true, partijaKnjizenja: "1-123-45" }).partijaKnjizenja).toBe(
      "1-123-45",
    );
    expect(pripremiRasporedPriliva({ ...osnovniUlaz, jeDinarski: true, partijaKnjizenja: null }).partijaKnjizenja).toBe(
      NIJE_UNETO,
    );
    expect(pripremiRasporedPriliva({ ...osnovniUlaz, jeDinarski: true, partijaKnjizenja: "  " }).partijaKnjizenja).toBe(
      NIJE_UNETO,
    );
  });

  it("devizni: partija knjiženja je UVEK null (ne prikazuje se), bez obzira na ulaz", () => {
    expect(pripremiRasporedPriliva({ ...osnovniUlaz, jeDinarski: false, partijaKnjizenja: "1-123-45" }).partijaKnjizenja).toBeNull();
  });
});

describe("pripremiNalogZaProdajuDeviza", () => {
  const osnovniUlaz = {
    datum: new Date(Date.UTC(2026, 10, 15)),
    ownerName: "Stefan Milošević",
    businessName: "Stephortless",
    pib: "123456789",
    deviznaBanka: "Erste Bank",
    deviznaIban: "RS35123456789012345678",
    valutaPriliva: "EUR",
    iznosPriliva: 120_000,
    prodajaAmount: 60_000,
    racunDinaraFormatted: "160-1234567-90",
  };

  it("računa procenat/ostatak IZ prodajaAmount i popunjava sva polja", () => {
    const podaci = pripremiNalogZaProdajuDeviza(osnovniUlaz);
    expect(podaci.valuta).toBe("EUR");
    expect(podaci.priliv).toBe("1.200,00");
    expect(podaci.naslovProdaje).toBe("Iznos za prodaju (50 %)");
    expect(podaci.prodaja).toBe("600,00");
    expect(podaci.ostaje).toBe("600,00");
    expect(podaci.racunDinara).toBe("160-••••-90");
    expect(podaci.kurs).toBe("Po kursu banke");
    expect(podaci.potpis).toBe("Stefan Milošević");
  });

  it("kad prodajaAmount nije poznat, prodaja/ostatak/procenat su 'Nije uneto', bez izmišljanja", () => {
    const podaci = pripremiNalogZaProdajuDeviza({ ...osnovniUlaz, prodajaAmount: null });
    expect(podaci.naslovProdaje).toBe("Iznos za prodaju");
    expect(podaci.prodaja).toBe(NIJE_UNETO);
    expect(podaci.ostaje).toBe(NIJE_UNETO);
  });

  it("kad račun za priliv dinara nije poznat, polje je 'Nije uneto' (ne maskira se null)", () => {
    const podaci = pripremiNalogZaProdajuDeviza({ ...osnovniUlaz, racunDinaraFormatted: null });
    expect(podaci.racunDinara).toBe(NIJE_UNETO);
  });

  it("kurs je UVEK doslovno 'Po kursu banke' (kurs nije poznat pre slanja)", () => {
    const podaci = pripremiNalogZaProdajuDeviza(osnovniUlaz);
    expect(podaci.kurs).toBe("Po kursu banke");
  });
});
