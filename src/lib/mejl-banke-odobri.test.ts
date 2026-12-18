import { describe, expect, it } from "vitest";
import {
  dopuniStaSamUradio,
  istorijaLabelaZaTelefon,
  izgradiIstoriju,
  izracunajPrilozi,
  nazivFajlaPriloga,
  podrazumevanaPoruka,
  podrazumevaniNaslov,
  tekstPotvrde,
  validirajIznosProdaje,
  validirajOdobrenje,
} from "./mejl-banke-odobri";

describe("validirajOdobrenje", () => {
  it("prolazi bez grešaka za ispravne vrednosti (devizni, partija se ne proverava)", () => {
    expect(validirajOdobrenje("banka@primer.rs", "Re: nešto", "Poštovani,", false, "")).toEqual({});
  });

  it("javlja grešku za neispravnu adresu (bez @)", () => {
    expect(validirajOdobrenje("nije-mejl", "Naslov", "Poruka", false, "").adresa).toBe(
      "Upiši ispravnu adresu pre slanja.",
    );
  });

  it("javlja grešku za praznu/samo-razmak adresu", () => {
    expect(validirajOdobrenje("   ", "Naslov", "Poruka", false, "").adresa).toBeDefined();
  });

  it("javlja grešku za prazan naslov (posle trim-a)", () => {
    expect(validirajOdobrenje("a@b.rs", "   ", "Poruka", false, "").naslov).toBe("Naslov ne sme biti prazan.");
  });

  it("javlja grešku za praznu poruku", () => {
    expect(validirajOdobrenje("a@b.rs", "Naslov", "", false, "").poruka).toBe("Poruka ne sme biti prazna.");
  });

  it("dinarski: javlja grešku za praznu partiju knjiženja", () => {
    expect(validirajOdobrenje("a@b.rs", "Naslov", "Poruka", true, "   ").partijaKnjizenja).toBe(
      "Upiši partiju knjiženja pre slanja - obavezna je za dinarski priliv.",
    );
  });

  it("dinarski: prolazi kad je partija knjiženja uneta", () => {
    expect(validirajOdobrenje("a@b.rs", "Naslov", "Poruka", true, "1-123-45").partijaKnjizenja).toBeUndefined();
  });

  it("devizni: partija knjiženja se ne proverava čak ni kad je prazna", () => {
    expect(validirajOdobrenje("a@b.rs", "Naslov", "Poruka", false, "").partijaKnjizenja).toBeUndefined();
  });
});

describe("validirajIznosProdaje", () => {
  it("odbija nulu i negativan iznos", () => {
    expect(validirajIznosProdaje(0, 1000)).toMatch(/veći od nule/);
    expect(validirajIznosProdaje(-5, 1000)).toMatch(/veći od nule/);
  });

  it("odbija iznos veći od priliva", () => {
    expect(validirajIznosProdaje(1001, 1000)).toMatch(/Ne možeš prodati više/);
  });

  it("prihvata iznos u granicama (uključujući ceo priliv)", () => {
    expect(validirajIznosProdaje(500, 1000)).toBeNull();
    expect(validirajIznosProdaje(1000, 1000)).toBeNull();
  });
});

describe("izracunajPrilozi", () => {
  it("devizni, 'Samo proknjiži' (posaljiZahtev: false): samo obaveštenje, NIKAD zahtev", () => {
    expect(izracunajPrilozi({ invoiceNumber: null, jeDinarski: false, posaljiZahtev: false })).toEqual(["raspored"]);
  });

  it("devizni, prodaja izabrana (posaljiZahtev: true) bez fakture: obaveštenje + zahtev za prodaju deviza", () => {
    expect(izracunajPrilozi({ invoiceNumber: null, jeDinarski: false, posaljiZahtev: true })).toEqual([
      "raspored",
      "prodaja",
    ]);
  });

  it("devizni, prodaja izabrana, sa fakturom: faktura + obaveštenje + zahtev za prodaju deviza", () => {
    expect(izracunajPrilozi({ invoiceNumber: "25/26-14", jeDinarski: false, posaljiZahtev: true })).toEqual([
      "faktura",
      "raspored",
      "prodaja",
    ]);
  });

  it("dinarski: nikad zahtev za prodaju deviza, čak ni kad bi posaljiZahtev bio true", () => {
    expect(izracunajPrilozi({ invoiceNumber: "25/26-14", jeDinarski: true, posaljiZahtev: true })).toEqual([
      "faktura",
      "raspored",
    ]);
  });
});

describe("nazivFajlaPriloga", () => {
  it("formatira naziv fakture sa crtom umesto kose crte", () => {
    expect(nazivFajlaPriloga("faktura", "25/26-14")).toBe("Faktura 25-26-14.pdf");
  });

  it("raspored i prodaja imaju fiksne nazive", () => {
    expect(nazivFajlaPriloga("raspored", null)).toBe("Obaveštenje o prilivu.pdf");
    expect(nazivFajlaPriloga("prodaja", null)).toBe("Zahtev za prodaju deviza.pdf");
  });
});

describe("podrazumevaniNaslov", () => {
  it("dodaje 'Re: ' ispred naslova mejla", () => {
    expect(podrazumevaniNaslov("Priliv 1.200,00 EUR")).toBe("Re: Priliv 1.200,00 EUR");
  });
});

describe("podrazumevanaPoruka", () => {
  it("sadrži iznos, pošiljaoca, fakturu i potpis kad su svi podaci poznati", () => {
    const poruka = podrazumevanaPoruka({
      amount: 120_000,
      currency: "EUR",
      posiljalac: "Acme Inc.",
      invoiceNumber: "25/26-14",
      ownerName: "Stefan Milošević",
      posaljiZahtev: false,
    });
    expect(poruka).toContain("1.200,00 EUR");
    expect(poruka).toContain("Acme Inc.");
    expect(poruka).toContain("fakturu 25/26-14");
    expect(poruka).toContain("Stefan Milošević");
  });

  it("bez fakture izostavlja nabrajanje dokumenata", () => {
    const poruka = podrazumevanaPoruka({
      amount: 120_000,
      currency: "EUR",
      posiljalac: "Acme Inc.",
      invoiceNumber: null,
      ownerName: "Stefan Milošević",
      posaljiZahtev: false,
    });
    expect(poruka).not.toContain("fakturu");
    expect(poruka).toContain("dokumentaciju za priliv");
  });

  it("bez poznatog iznosa ne izmišlja broj", () => {
    const poruka = podrazumevanaPoruka({
      amount: null,
      currency: null,
      posiljalac: "Acme Inc.",
      invoiceNumber: null,
      ownerName: "Stefan Milošević",
      posaljiZahtev: false,
    });
    expect(poruka).not.toMatch(/\d/);
  });

  it("Korak 9i-2: posaljiZahtev true dodaje 'zahtev za prodaju deviza' na kraj spiska", () => {
    const poruka = podrazumevanaPoruka({
      amount: 120_000,
      currency: "EUR",
      posiljalac: "Acme Inc.",
      invoiceNumber: "25/26-14",
      ownerName: "Stefan Milošević",
      posaljiZahtev: true,
    });
    expect(poruka).toContain("fakturu 25/26-14, obaveštenje o prilivu i zahtev za prodaju deviza");
  });

  it("Korak 9i-2: dinarski (posaljiZahtev: false) više ne pominje zahtev za prodaju deviza (ISPRAVKA)", () => {
    const poruka = podrazumevanaPoruka({
      amount: 50_000,
      currency: "RSD",
      posiljalac: "Acme Inc.",
      invoiceNumber: "25/26-14",
      ownerName: "Stefan Milošević",
      posaljiZahtev: false,
    });
    expect(poruka).not.toContain("prodaju deviza");
  });
});

describe("izgradiIstoriju", () => {
  it("vraća tačno četiri stavke tim redosledom", () => {
    const receivedAt = new Date("2026-11-15T10:12:00.000Z");
    const sada = new Date("2026-11-15T10:20:00.000Z");
    const istorija = izgradiIstoriju({ receivedAt, sada, adresa: "banka@primer.rs" });
    expect(istorija.map((s) => s.label)).toEqual([
      "Mejl banke je stigao",
      "Pripremio sam dokumenta",
      "Ti si odobrio slanje",
      "Poslato na banka@primer.rs",
    ]);
    expect(istorija[0].at).toBe(receivedAt.toISOString());
    expect(istorija[2].at).toBe(sada.toISOString());
  });
});

describe("dopuniStaSamUradio", () => {
  it("dinarski: dodaje jednu rečenicu o knjiženju u dinarima", () => {
    const rezultat = dopuniStaSamUradio({
      postojece: ["Pročitao sam mejl."],
      jeDinarski: true,
      amount: 120_000,
      fxProdatoAmount: null,
      fxProcenat: null,
    });
    expect(rezultat).toEqual(["Pročitao sam mejl.", "Ceo iznos knjižim u dinarima i označavam fakturu kao plaćenu."]);
  });

  it("devizni bez prodaje: samo rečenica o slanju banci", () => {
    const rezultat = dopuniStaSamUradio({
      postojece: ["Pročitao sam mejl."],
      jeDinarski: false,
      amount: 120_000,
      fxProdatoAmount: null,
      fxProcenat: null,
    });
    expect(rezultat).toEqual(["Pročitao sam mejl.", "Poslao sam sve banci na adresu izvedenu iz domena banke."]);
  });

  // Korak 7a, ispravka: NE tvrdi da je prodaja već izvršena (kurs se saznaje kasnije, od banke) - isti
  // obrazac teksta kao automatski put (dopuniStaSamUradioAutomatski).
  it("devizni sa delimičnom prodajom: 'nalog da proda X% priliva', bez tvrdnje da su dinari već stigli", () => {
    const rezultat = dopuniStaSamUradio({
      postojece: ["Pročitao sam mejl."],
      jeDinarski: false,
      amount: 120_000,
      fxProdatoAmount: 60_000,
      fxProcenat: 50,
    });
    expect(rezultat).toEqual([
      "Pročitao sam mejl.",
      "Poslao sam sve banci na adresu izvedenu iz domena banke.",
      "Poslao sam banci nalog da proda 50% priliva. Dinare upisujem kad banka javi kurs.",
    ]);
  });

  it("devizni sa prodajom CELOG priliva (fxProdatoAmount === amount): 'nalog da proda ceo priliv'", () => {
    const rezultat = dopuniStaSamUradio({
      postojece: ["Pročitao sam mejl."],
      jeDinarski: false,
      amount: 120_000,
      fxProdatoAmount: 120_000,
      fxProcenat: 100,
    });
    expect(rezultat).toEqual([
      "Pročitao sam mejl.",
      "Poslao sam sve banci na adresu izvedenu iz domena banke.",
      "Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs.",
    ]);
  });
});

describe("tekstPotvrde", () => {
  it("sa iznosom i fakturom: obe rečenice", () => {
    expect(tekstPotvrde({ amount: 120_000, currency: "EUR", invoiceNumber: "25/26-14" })).toBe(
      "Priliv od 1.200,00 EUR je prijavljen. Faktura 25/26-14 je označena kao plaćena.",
    );
  });

  it("bez fakture: samo rečenica o prilivu", () => {
    expect(tekstPotvrde({ amount: 120_000, currency: "EUR", invoiceNumber: null })).toBe(
      "Priliv od 1.200,00 EUR je prijavljen.",
    );
  });

  it("bez poznatog iznosa ne izmišlja iznos (faktura sme imati svoje cifre u broju)", () => {
    const tekst = tekstPotvrde({ amount: null, currency: null, invoiceNumber: "25/26-14" });
    expect(tekst).not.toContain("Priliv");
    expect(tekst).toBe("Faktura 25/26-14 je označena kao plaćena.");
  });

  it("bez iznosa i bez fakture: prazan tekst", () => {
    expect(tekstPotvrde({ amount: null, currency: null, invoiceNumber: null })).toBe("");
  });
});

describe("istorijaLabelaZaTelefon", () => {
  it("skraćuje 'Poslato na {adresa}' na 'Poslato banci'", () => {
    expect(istorijaLabelaZaTelefon("Poslato na banka@primer.rs")).toBe("Poslato banci");
  });

  it("ostale stavke ostaju nepromenjene", () => {
    expect(istorijaLabelaZaTelefon("Ti si odobrio slanje")).toBe("Ti si odobrio slanje");
  });
});
