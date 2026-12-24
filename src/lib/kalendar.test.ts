// Kalendar (Korak 10f-1, ispravka izgleda) - čisti test, bez baze.
import { describe, expect, it } from "vitest";
import {
  danKljuc,
  datumOdDanKljuca,
  filtrirajZaListaFilter,
  napomenaPomerenogRoka,
  naslovDana,
  naslovDanaPun,
  nedeljeMeseca,
  oznakaDana,
  razvrstajZaListu,
  sastaviDogadjajeMeseca,
  tekstBrojFakturaKasni,
  tekstBrojDogadjaja,
  tipoviUDanu,
  tipoviUDogadjajima,
  mesecIndeksZaPrelazIzGodine,
  jeTekuciMesecUGodini,
  nazivIGodinaMeseca,
  validirajNaslovDogadjaja,
  validirajNapomenuDogadjaja,
  SVI_TIPOVI,
  type KalendarDogadjaj,
} from "./kalendar";

function dan(godina: number, mesec: number, dan: number): Date {
  return new Date(godina, mesec - 1, dan);
}

function osnovniDogadjaj(delovi: Partial<KalendarDogadjaj> & Pick<KalendarDogadjaj, "tip" | "datum" | "kljuc">): KalendarDogadjaj {
  return {
    celijaTekst: "",
    naslov: "",
    brojFakture: null,
    tipLabela: "",
    mobilniNaslov: "",
    mobilniPodnaslov: "",
    iznosPara: null,
    valuta: "RSD",
    billingEmail: null,
    jezik: null,
    automatskoPlacanje: null,
    ...delovi,
  };
}

describe("nedeljeMeseca", () => {
  it("novembar 2026 (počinje nedeljom 1.11, završava ponedeljkom 30.11.) - 6 nedelja, sve dužine 7", () => {
    const nedelje = nedeljeMeseca(2026, 10); // mesecIndeks 10 = novembar
    expect(nedelje.length).toBe(6);
    for (const n of nedelje) expect(n.length).toBe(7);
  });

  it("prva nedelja počinje ponedeljkom, dani iz prethodnog meseca imaju uMesecu:false", () => {
    const nedelje = nedeljeMeseca(2026, 10);
    const prvaNedelja = nedelje[0];
    expect(prvaNedelja[0].datum.getDay()).toBe(1); // ponedeljak
    // 1. novembar 2026. je nedelja -> prvih 6 dana prikaza (pon-sub) su iz oktobra.
    expect(prvaNedelja.slice(0, 6).every((d) => !d.uMesecu)).toBe(true);
    expect(prvaNedelja[6].uMesecu).toBe(true);
    expect(prvaNedelja[6].datum.getDate()).toBe(1);
  });

  it("poslednja nedelja sadrži dane iz sledećeg meseca kao uMesecu:false", () => {
    const nedelje = nedeljeMeseca(2026, 10);
    const poslednja = nedelje[nedelje.length - 1];
    expect(poslednja.some((d) => !d.uMesecu && d.datum.getMonth() === 11)).toBe(true);
  });

  it("februar (kratak mesec) i dalje daje pune nedelje od po 7 dana", () => {
    const nedelje = nedeljeMeseca(2026, 1); // februar
    for (const n of nedelje) expect(n.length).toBe(7);
    const sviDaniUMesecu = nedelje.flat().filter((d) => d.uMesecu);
    expect(sviDaniUMesecu.length).toBe(28); // 2026 nije prestupna
  });
});

describe("nazivIGodinaMeseca", () => {
  it("veliko početno slovo meseca + godina", () => {
    expect(nazivIGodinaMeseca(2026, 10)).toBe("Novembar 2026");
    expect(nazivIGodinaMeseca(2027, 0)).toBe("Januar 2027");
  });
});

describe("sastaviDogadjajeMeseca", () => {
  it("pravi 'drzava' događaj sa tačnim tekstom, bez njega ako je plaćeno", () => {
    const placeno = sastaviDogadjajeMeseca({
      drzava: {
        rok: dan(2026, 11, 16),
        mesecUslugeNaziv: "oktobar",
        ukupnoPara: 2_292_960,
        placeno: true,
        automatskoPlacanje: false,
      },
      fakture: [],
      ponavljajuce: [],
    });
    expect(placeno).toHaveLength(0);

    const neplaceno = sastaviDogadjajeMeseca({
      drzava: {
        rok: dan(2026, 11, 16),
        mesecUslugeNaziv: "oktobar",
        ukupnoPara: 2_292_960,
        placeno: false,
        automatskoPlacanje: false,
      },
      fakture: [],
      ponavljajuce: [],
    });
    expect(neplaceno).toHaveLength(1);
    expect(neplaceno[0]).toMatchObject({
      tip: "drzava",
      celijaTekst: "Porez i doprinosi",
      naslov: "Porez i doprinosi za oktobar",
      brojFakture: null,
      tipLabela: "Država, za oktobar",
      mobilniNaslov: "Porez i doprinosi",
      mobilniPodnaslov: "Država, za oktobar",
      iznosPara: 2_292_960,
      billingEmail: null,
      jezik: null,
      automatskoPlacanje: false,
    });
  });

  it("trajni nalog (automatsko plaćanje) i dalje pravi događaj kad nije plaćeno, sa automatskoPlacanje:true (Korak 10f-3 - dugme 'Označi kao plaćeno' se ne prikazuje za ovaj mesec)", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: {
        rok: dan(2026, 11, 16),
        mesecUslugeNaziv: "oktobar",
        ukupnoPara: 2_292_960,
        placeno: false,
        automatskoPlacanje: true,
      },
      fakture: [],
      ponavljajuce: [],
    });
    expect(dogadjaji).toHaveLength(1);
    expect(dogadjaji[0].automatskoPlacanje).toBe(true);
  });

  it("faktura dospeva -> tip 'dospeva', tekst '{broj} dospeva', brojFakture postavljen", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: null,
      fakture: [
        {
          id: "f1",
          broj: "25/26-13",
          klijentNaziv: "Northwind Ltd.",
          rokDatum: dan(2026, 11, 20),
          ukupnoPara: 90_000,
          valuta: "EUR",
          kasni: false,
          brojDanaKasnjenja: 0,
          billingEmail: null,
          jezik: "sr",
        },
      ],
      ponavljajuce: [],
    });
    expect(dogadjaji[0]).toMatchObject({
      tip: "dospeva",
      celijaTekst: "25/26-13 dospeva",
      naslov: "Northwind Ltd.",
      brojFakture: "25/26-13",
      tipLabela: "Dospeva",
      mobilniNaslov: "Faktura 25/26-13",
      mobilniPodnaslov: "Northwind Ltd. · Dospeva",
    });
  });

  it("faktura kasni -> tip 'kasni', tekst '{broj} dospela', labela 'Kasni N dana'", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: null,
      fakture: [
        {
          id: "f2",
          broj: "25/26-11",
          klijentNaziv: "Joam Technologies LLC",
          rokDatum: dan(2026, 11, 4),
          ukupnoPara: 44_128,
          valuta: "USD",
          kasni: true,
          brojDanaKasnjenja: 12,
          billingEmail: "joam@primer.com",
          jezik: "en",
        },
      ],
      ponavljajuce: [],
    });
    expect(dogadjaji[0]).toMatchObject({
      tip: "kasni",
      celijaTekst: "25/26-11 dospela",
      tipLabela: "Kasni 12 dana",
      mobilniNaslov: "Faktura 25/26-11",
      mobilniPodnaslov: "Joam Technologies LLC · Kasni 12 dana",
      billingEmail: "joam@primer.com",
      jezik: "en",
    });
  });

  it("ponavljajuća -> tekst sa nazivom klijenta (ne brojem fakture), bez brojFakture", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: null,
      fakture: [],
      ponavljajuce: [
        { id: "p1", klijentNaziv: "Acme Inc.", datum: dan(2026, 11, 17), iznosPara: 90_000, valuta: "EUR" },
      ],
    });
    expect(dogadjaji[0]).toMatchObject({
      tip: "ponavljajuca",
      celijaTekst: "Acme Inc. se šalje",
      naslov: "Acme Inc.",
      brojFakture: null,
      tipLabela: "Ponavljajuća faktura se šalje",
      mobilniNaslov: "Ponavljajuća faktura", // bez broja fakture (zadatak tačka 5)
      mobilniPodnaslov: "Acme Inc. · Se šalje",
      billingEmail: null,
      jezik: null,
    });
  });

  it("svi događaji su sortirani hronološki", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: {
        rok: dan(2026, 11, 16),
        mesecUslugeNaziv: "oktobar",
        ukupnoPara: 1,
        placeno: false,
        automatskoPlacanje: false,
      },
      fakture: [
        {
          id: "f1",
          broj: "A",
          klijentNaziv: "A",
          rokDatum: dan(2026, 11, 3),
          ukupnoPara: 1,
          valuta: "EUR",
          kasni: false,
          brojDanaKasnjenja: 0,
          billingEmail: null,
          jezik: "sr",
        },
      ],
      ponavljajuce: [{ id: "p1", klijentNaziv: "B", datum: dan(2026, 11, 25), iznosPara: 1, valuta: "EUR" }],
    });
    expect(dogadjaji.map((d) => d.datum.getDate())).toEqual([3, 16, 25]);
  });
});

describe("filtrirajZaListaFilter", () => {
  const dogadjaji: KalendarDogadjaj[] = [
    osnovniDogadjaj({ tip: "drzava", datum: dan(2026, 11, 16), kljuc: "a" }),
    osnovniDogadjaj({ tip: "dospeva", datum: dan(2026, 11, 20), kljuc: "b" }),
    osnovniDogadjaj({ tip: "kasni", datum: dan(2026, 11, 4), kljuc: "c" }),
    osnovniDogadjaj({ tip: "ponavljajuca", datum: dan(2026, 11, 25), kljuc: "d" }),
  ];

  it("'svi' vraća sve", () => {
    expect(filtrirajZaListaFilter(dogadjaji, "svi")).toHaveLength(4);
  });
  it("'drzava' vraća samo državu", () => {
    expect(filtrirajZaListaFilter(dogadjaji, "drzava").map((d) => d.kljuc)).toEqual(["a"]);
  });
  it("'kasne' vraća samo kasne", () => {
    expect(filtrirajZaListaFilter(dogadjaji, "kasne").map((d) => d.kljuc)).toEqual(["c"]);
  });
  it("'fakture' vraća dospeva+kasni+ponavljajuća (sve osim države)", () => {
    expect(filtrirajZaListaFilter(dogadjaji, "fakture").map((d) => d.kljuc)).toEqual(["b", "c", "d"]);
  });
});

describe("tipoviUDanu", () => {
  it("vraća jedinstvene tipove prisutne tog dana, najviše 3", () => {
    const datum = dan(2026, 11, 16);
    const dogadjaji: KalendarDogadjaj[] = [
      osnovniDogadjaj({ tip: "drzava", datum, kljuc: "a" }),
      osnovniDogadjaj({ tip: "dospeva", datum, kljuc: "b" }),
      osnovniDogadjaj({ tip: "kasni", datum, kljuc: "c" }),
      osnovniDogadjaj({ tip: "ponavljajuca", datum, kljuc: "d" }),
      osnovniDogadjaj({ tip: "dospeva", datum, kljuc: "e" }), // isti tip ponovo - ne duplira se
    ];
    expect(tipoviUDanu(dogadjaji, datum)).toEqual(["drzava", "dospeva", "kasni"]);
  });

  it("prazan dan -> prazna lista", () => {
    expect(tipoviUDanu([], dan(2026, 11, 16))).toEqual([]);
  });
});

describe("tekstBrojFakturaKasni", () => {
  it("srpska gramatika (1/2-4/5+)", () => {
    expect(tekstBrojFakturaKasni(1)).toBe("1 faktura kasni");
    expect(tekstBrojFakturaKasni(2)).toBe("2 fakture kasne");
    expect(tekstBrojFakturaKasni(4)).toBe("4 fakture kasne");
    expect(tekstBrojFakturaKasni(5)).toBe("5 fakture kasne");
  });
});

describe("naslovDana", () => {
  const danas = dan(2026, 11, 15);
  it("Danas/Sutra imaju prednost, inače pun naziv dana (runda 2: Li1/PhLi1 format)", () => {
    expect(naslovDana(dan(2026, 11, 15), danas)).toBe("Danas, 15. novembar");
    expect(naslovDana(dan(2026, 11, 16), danas)).toBe("Sutra, 16. novembar");
    expect(naslovDana(dan(2026, 11, 20), danas)).toBe("Petak, 20. novembar");
    expect(naslovDana(dan(2026, 11, 3), danas)).toBe("Utorak, 3. novembar");
  });
});

describe("razvrstajZaListu", () => {
  const danas = dan(2026, 11, 15);

  it("'Kasni' grupa je prva kad ima kasnih, zatim dani hronološki", () => {
    const dogadjaji: KalendarDogadjaj[] = [
      osnovniDogadjaj({ tip: "dospeva", datum: dan(2026, 11, 20), kljuc: "dospeva-20" }),
      osnovniDogadjaj({ tip: "kasni", datum: dan(2026, 11, 4), kljuc: "kasni-4" }),
      osnovniDogadjaj({ tip: "drzava", datum: dan(2026, 11, 16), kljuc: "drzava" }),
    ];
    const grupe = razvrstajZaListu(dogadjaji, danas);
    expect(grupe[0].naslov).toBe("Kasni");
    expect(grupe[0].stavke.map((d) => d.kljuc)).toEqual(["kasni-4"]);
    expect(grupe[1].naslov).toBe("Sutra, 16. novembar");
    expect(grupe[2].naslov).toBe("Petak, 20. novembar");
  });

  it("bez kasnih - nema 'Kasni' grupe", () => {
    const dogadjaji: KalendarDogadjaj[] = [osnovniDogadjaj({ tip: "drzava", datum: dan(2026, 11, 15), kljuc: "drzava" })];
    const grupe = razvrstajZaListu(dogadjaji, danas);
    expect(grupe.map((g) => g.naslov)).toEqual(["Danas, 15. novembar"]);
  });

  it("više stavki istog dana se grupišu zajedno", () => {
    const dogadjaji: KalendarDogadjaj[] = [
      osnovniDogadjaj({ tip: "drzava", datum: dan(2026, 11, 20), kljuc: "a" }),
      osnovniDogadjaj({ tip: "dospeva", datum: dan(2026, 11, 20), kljuc: "b" }),
    ];
    const grupe = razvrstajZaListu(dogadjaji, danas);
    expect(grupe).toHaveLength(1);
    expect(grupe[0].stavke).toHaveLength(2);
  });
});

describe("danKljuc / datumOdDanKljuca", () => {
  it("danKljuc formatira kao YYYY-MM-DD, datumOdDanKljuca je obrnuto", () => {
    const datum = dan(2026, 11, 16);
    expect(danKljuc(datum)).toBe("2026-11-16");
    expect(datumOdDanKljuca("2026-11-16")).toEqual(datum);
  });

  it("datumOdDanKljuca vraća null za neispravan oblik ili nepostojeći datum", () => {
    expect(datumOdDanKljuca("nije-datum")).toBeNull();
    expect(datumOdDanKljuca("2026-13-01")).toBeNull(); // mesec 13 ne postoji
    expect(datumOdDanKljuca("2026-02-30")).toBeNull(); // 30. februar ne postoji
    expect(datumOdDanKljuca("2026-11-16T00:00:00")).toBeNull(); // mora biti TAČNO YYYY-MM-DD
  });
});

describe("naslovDanaPun", () => {
  it("'Ponedeljak, 16. novembar' - pun naziv dana i meseca, bez godine", () => {
    expect(naslovDanaPun(dan(2026, 11, 16))).toBe("Ponedeljak, 16. novembar");
    expect(naslovDanaPun(dan(2026, 11, 15))).toBe("Nedelja, 15. novembar");
  });
});

describe("oznakaDana", () => {
  const danas = dan(2026, 11, 15);

  it("Danas/Sutra/Juče sa brojem događaja, inače samo broj", () => {
    expect(oznakaDana(danas, danas, 1)).toBe("Danas, 1 događaj");
    expect(oznakaDana(dan(2026, 11, 16), danas, 2)).toBe("Sutra, 2 događaja");
    expect(oznakaDana(dan(2026, 11, 14), danas, 3)).toBe("Juče, 3 događaja");
    expect(oznakaDana(dan(2026, 11, 20), danas, 5)).toBe("5 događaja");
  });

  it("jednina SAMO za tačno 1 (2-4 i 5+ imaju isti oblik 'događaja')", () => {
    expect(oznakaDana(dan(2026, 11, 20), danas, 1)).toBe("1 događaj");
    expect(oznakaDana(dan(2026, 11, 20), danas, 2)).toBe("2 događaja");
    expect(oznakaDana(dan(2026, 11, 20), danas, 4)).toBe("4 događaja");
    expect(oznakaDana(dan(2026, 11, 20), danas, 7)).toBe("7 događaja");
  });
});

describe("napomenaPomerenogRoka", () => {
  it("null kad rok pada tačno na 15.", () => {
    expect(napomenaPomerenogRoka(dan(2026, 11, 15))).toBeNull();
  });

  it("tekst sa stvarnim datumima kad je rok pomeren (15. pada u nedelju, rok je ponedeljak 16.)", () => {
    // Nov 2026: 15. je nedelja (getDay()===0), rok je pomeren na ponedeljak 16. - isti primer kao u zadatku.
    expect(napomenaPomerenogRoka(dan(2026, 11, 16))).toBe(
      "Rok 15.11. pada u nedelju, zato je plaćanje do ponedeljka 16.11.",
    );
  });
});

describe("tekstBrojDogadjaja (Korak 10f-5 - izvezeno, isti tekst kao u oznakaDana)", () => {
  it("jednina samo za tačno 1, inače 'događaja'", () => {
    expect(tekstBrojDogadjaja(1)).toBe("1 događaj");
    expect(tekstBrojDogadjaja(2)).toBe("2 događaja");
    expect(tekstBrojDogadjaja(5)).toBe("5 događaja");
  });
});

describe("tipoviUDogadjajima (Korak 10f-5, kartica meseca u pogledu Godina)", () => {
  it("vraća jedinstvene tipove, redosled SVI_TIPOVI, BEZ ograničenja na 3", () => {
    const dogadjaji: KalendarDogadjaj[] = [
      osnovniDogadjaj({ tip: "kasni", datum: dan(2026, 11, 4), kljuc: "a" }),
      osnovniDogadjaj({ tip: "drzava", datum: dan(2026, 11, 15), kljuc: "b" }),
      osnovniDogadjaj({ tip: "ponavljajuca", datum: dan(2026, 11, 20), kljuc: "c" }),
      osnovniDogadjaj({ tip: "dospeva", datum: dan(2026, 11, 22), kljuc: "d" }),
      osnovniDogadjaj({ tip: "dospeva", datum: dan(2026, 11, 25), kljuc: "e" }), // isti tip ponovo
    ];
    expect(tipoviUDogadjajima(dogadjaji)).toEqual(["drzava", "dospeva", "kasni", "ponavljajuca"]);
  });

  it("prazan mesec -> prazna lista", () => {
    expect(tipoviUDogadjajima([])).toEqual([]);
  });
});

describe("mesecIndeksZaPrelazIzGodine (Korak 10f-5, prelaz Godina -> Mesec)", () => {
  it("tekuća godina -> tekući mesec", () => {
    const danas = dan(2026, 11, 15);
    expect(mesecIndeksZaPrelazIzGodine(2026, danas)).toBe(10); // novembar, mesecIndeks 10
  });

  it("druga godina (prošla ili buduća) -> januar (mesecIndeks 0)", () => {
    const danas = dan(2026, 11, 15);
    expect(mesecIndeksZaPrelazIzGodine(2025, danas)).toBe(0);
    expect(mesecIndeksZaPrelazIzGodine(2027, danas)).toBe(0);
  });
});

describe("jeTekuciMesecUGodini (Korak 10f-5, okvir/'sad' u kartici meseca)", () => {
  const danas = dan(2026, 11, 15);

  it("tačno tekući mesec tekuće godine -> true", () => {
    expect(jeTekuciMesecUGodini(2026, 10, danas)).toBe(true);
  });

  it("drugi mesec iste godine, ili isti mesecIndeks druge godine -> false", () => {
    expect(jeTekuciMesecUGodini(2026, 9, danas)).toBe(false);
    expect(jeTekuciMesecUGodini(2025, 10, danas)).toBe(false);
  });
});

describe("sastaviDogadjajeMeseca - 'moj' (Korak 10f-6, ručni događaj)", () => {
  it("pravi 'moj' događaj sa tačnim kljuc/celijaTekst/tipLabela/mobilniPodnaslov, bez iznosa", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: null,
      fakture: [],
      ponavljajuce: [],
      mojiDogadjaji: [{ id: "abc123", naslov: "Sastanak sa knjigovođom", datum: dan(2026, 11, 20) }],
    });
    expect(dogadjaji).toHaveLength(1);
    expect(dogadjaji[0]).toMatchObject({
      tip: "moj",
      kljuc: "moj-abc123",
      celijaTekst: "Sastanak sa knjigovođom",
      naslov: "Sastanak sa knjigovođom",
      brojFakture: null,
      tipLabela: "Moj događaj",
      mobilniNaslov: "Sastanak sa knjigovođom",
      mobilniPodnaslov: "Moj događaj",
      iznosPara: null,
      billingEmail: null,
      jezik: null,
      automatskoPlacanje: null,
    });
  });

  it("izostavljen mojiDogadjaji (undefined) ne baca grešku, ne pravi događaje", () => {
    const dogadjaji = sastaviDogadjajeMeseca({ drzava: null, fakture: [], ponavljajuce: [] });
    expect(dogadjaji).toHaveLength(0);
  });

  it("više 'moj' događaja se sortira hronološki zajedno sa ostalim tipovima", () => {
    const dogadjaji = sastaviDogadjajeMeseca({
      drzava: null,
      fakture: [],
      ponavljajuce: [],
      mojiDogadjaji: [
        { id: "2", naslov: "Drugi", datum: dan(2026, 11, 20) },
        { id: "1", naslov: "Prvi", datum: dan(2026, 11, 5) },
      ],
    });
    expect(dogadjaji.map((d) => d.naslov)).toEqual(["Prvi", "Drugi"]);
  });
});

describe("tipoviUDanu/tipoviUDogadjajima/SVI_TIPOVI - 'moj' je deo generičke liste tipova (Korak 10f-6)", () => {
  it("SVI_TIPOVI sadrži 'moj' na kraju (legenda/Godina ga automatski dobijaju)", () => {
    expect(SVI_TIPOVI).toContain("moj");
    expect(SVI_TIPOVI.at(-1)).toBe("moj");
  });

  it("tipoviUDanu uključuje 'moj' kad postoji događaj tog dana", () => {
    const datum = dan(2026, 11, 20);
    const dogadjaji: KalendarDogadjaj[] = [osnovniDogadjaj({ tip: "moj", datum, kljuc: "moj-1" })];
    expect(tipoviUDanu(dogadjaji, datum)).toEqual(["moj"]);
  });

  it("tipoviUDogadjajima uključuje 'moj' (kartica meseca u pogledu Godina)", () => {
    const dogadjaji: KalendarDogadjaj[] = [osnovniDogadjaj({ tip: "moj", datum: dan(2026, 11, 20), kljuc: "moj-1" })];
    expect(tipoviUDogadjajima(dogadjaji)).toEqual(["moj"]);
  });
});

describe("razvrstajZaListu - 'moj' se grupiše po danu kao i ostali tipovi bez 'kasni' statusa", () => {
  it("'moj' događaj ide u grupu svog dana, ne u 'Kasni'", () => {
    const danas = dan(2026, 11, 15);
    const dogadjaji: KalendarDogadjaj[] = [
      osnovniDogadjaj({ tip: "moj", datum: dan(2026, 11, 16), kljuc: "moj-1" }),
    ];
    const grupe = razvrstajZaListu(dogadjaji, danas);
    expect(grupe).toHaveLength(1);
    expect(grupe[0].naslov).not.toBe("Kasni");
    expect(grupe[0].stavke[0].tip).toBe("moj");
  });
});

describe("validirajNaslovDogadjaja (Korak 10f-6, zadatak B)", () => {
  it("prazan ili samo razmaci -> greška 'obavezan'", () => {
    expect(validirajNaslovDogadjaja("")).toBe("Naslov je obavezan.");
    expect(validirajNaslovDogadjaja("   ")).toBe("Naslov je obavezan.");
  });

  it("1 znak (posle trim-a) -> ispravno (donja granica)", () => {
    expect(validirajNaslovDogadjaja("A")).toBeNull();
    expect(validirajNaslovDogadjaja("  A  ")).toBeNull();
  });

  it("tačno 80 znakova -> ispravno, 81 -> greška (gornja granica)", () => {
    expect(validirajNaslovDogadjaja("a".repeat(80))).toBeNull();
    expect(validirajNaslovDogadjaja("a".repeat(81))).toBe("Naslov može imati najviše 80 znakova.");
  });
});

describe("validirajNapomenuDogadjaja (Korak 10f-6, zadatak B)", () => {
  it("prazna napomena -> ispravno (neobavezno polje)", () => {
    expect(validirajNapomenuDogadjaja("")).toBeNull();
  });

  it("tačno 500 znakova -> ispravno, 501 -> greška (gornja granica)", () => {
    expect(validirajNapomenuDogadjaja("a".repeat(500))).toBeNull();
    expect(validirajNapomenuDogadjaja("a".repeat(501))).toBe("Napomena može imati najviše 500 znakova.");
  });
});
