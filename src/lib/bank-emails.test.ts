// Mejlovi banke (Korak "Mejlovi banke 1") - čisti test, bez baze.
import { describe, expect, it } from "vitest";
import {
  brojeviPoFilteru,
  filterZaStatus,
  formatKurs,
  formatStigloDetalj,
  formatStigloLista,
  formatStigloMeta,
  istakniAdresuUTekstu,
  naslovDetalja,
  naslovKratak,
  nazivPlatiocaIliZamena,
  odrediPrikazDetalja,
  parsirajMejloviFilter,
  razlikujuSeAdrese,
  recenicaSlanja,
  statusAdreseTekst,
  type BankEmailKind,
  type BankEmailStatus,
} from "./bank-emails";

describe("filterZaStatus", () => {
  it("ceka_odobrenje -> ceka", () => {
    expect(filterZaStatus("ceka_odobrenje")).toBe("ceka");
  });
  it("poslato_automatski i poslato_banci -> obradjeno", () => {
    expect(filterZaStatus("poslato_automatski")).toBe("obradjeno");
    expect(filterZaStatus("poslato_banci")).toBe("obradjeno");
  });
  it("treba_pomoc -> problem", () => {
    expect(filterZaStatus("treba_pomoc")).toBe("problem");
  });
  it("ignorisano -> obradjeno (Korak 5, zadatak tačka A3: ostaje u 'Obrađeno')", () => {
    expect(filterZaStatus("ignorisano")).toBe("obradjeno");
  });
});

describe("parsirajMejloviFilter", () => {
  it("nepoznat/nedostajuć parametar -> sve", () => {
    expect(parsirajMejloviFilter(undefined)).toBe("sve");
    expect(parsirajMejloviFilter("nepostojeci")).toBe("sve");
  });
  it("prepoznaje sva tri ostala filtera", () => {
    expect(parsirajMejloviFilter("ceka")).toBe("ceka");
    expect(parsirajMejloviFilter("obradjeno")).toBe("obradjeno");
    expect(parsirajMejloviFilter("problem")).toBe("problem");
  });
});

describe("brojeviPoFilteru", () => {
  it("broji isto kao primer sa Mb1 frejma (6/1/3/2)", () => {
    const statusi: BankEmailStatus[] = [
      "ceka_odobrenje",
      "poslato_automatski",
      "treba_pomoc",
      "poslato_banci",
      "treba_pomoc",
      "poslato_banci",
    ];
    expect(brojeviPoFilteru(statusi)).toEqual({ sve: 6, ceka: 1, obradjeno: 3, problem: 2 });
  });
  it("prazna lista -> sve nule", () => {
    expect(brojeviPoFilteru([])).toEqual({ sve: 0, ceka: 0, obradjeno: 0, problem: 0 });
  });
});

describe("nazivPlatiocaIliZamena", () => {
  it("naziv klijenta pobeđuje sve ostalo", () => {
    expect(nazivPlatiocaIliZamena("priliv", "Acme Inc.", "Neko drugo")).toBe("Acme Inc.");
  });
  it("bez klijenta, koristi se naziv pošiljaoca iz mejla", () => {
    expect(nazivPlatiocaIliZamena("priliv", null, "Joam Technologies LLC")).toBe("Joam Technologies LLC");
  });
  it("priliv bez prepoznatog pošiljaoca -> 'Nepoznat pošiljalac'", () => {
    expect(nazivPlatiocaIliZamena("priliv", null, null)).toBe("Nepoznat pošiljalac");
  });
  it("zahtev_dodatni_dokument bez klijenta -> 'Bez klijenta'", () => {
    expect(nazivPlatiocaIliZamena("zahtev_dodatni_dokument", null, null)).toBe("Bez klijenta");
  });
  it("odgovor_na_prodaju bez klijenta -> 'Bez klijenta' (Korak 7b)", () => {
    expect(nazivPlatiocaIliZamena("odgovor_na_prodaju", null, null)).toBe("Bez klijenta");
  });
});

describe("naslovDetalja", () => {
  it("priliv sa platiocem", () => {
    expect(naslovDetalja("priliv", "1.200,00 EUR", "Acme Inc.", "Subjekat")).toBe(
      "Priliv 1.200,00 EUR od Acme Inc.",
    );
  });
  it("priliv bez platioca (nepoznat pošiljalac)", () => {
    expect(naslovDetalja("priliv", "1.250,00 EUR", null, "Subjekat")).toBe("Priliv 1.250,00 EUR");
  });
  it("zahtev_dodatni_dokument ignoriše iznos/platioca/subjekat", () => {
    expect(naslovDetalja("zahtev_dodatni_dokument", null, null, "Subjekat")).toBe("Zahtev za dodatni dokument");
  });
  it("odgovor_na_prodaju ignoriše iznos/platioca/subjekat (Korak 7b)", () => {
    expect(naslovDetalja("odgovor_na_prodaju", null, null, "Subjekat")).toBe(
      "Odgovor banke na nalog za prodaju deviza",
    );
  });
  // Ispravka (korisnikova prijava, Korak "Mejlovi banke 2" tačka 3): priliv BEZ iznosa (AI nije
  // prepoznao iznos/valutu) ranije je davalo doslovno "Priliv null" - sad je naslov subjekat mejla.
  it("priliv BEZ iznosa (iznosTekst null) - naslov je subjekat mejla, NIKAD 'Priliv null'", () => {
    expect(naslovDetalja("priliv", null, "Acme Inc.", "Obaveštenje o prilivu na račun")).toBe(
      "Obaveštenje o prilivu na račun",
    );
    expect(naslovDetalja("priliv", null, null, "Obaveštenje o prilivu na račun")).toBe(
      "Obaveštenje o prilivu na račun",
    );
  });
});

describe("formatStigloLista", () => {
  const sada = new Date(2026, 10, 15, 14, 30);
  it("isti dan -> 'Danas, HH:MM' (primer sa Mb1: Danas, 10:12)", () => {
    expect(formatStigloLista(new Date(2026, 10, 15, 10, 12), sada)).toBe("Danas, 10:12");
  });
  it("prethodni dan -> 'Juče, HH:MM'", () => {
    expect(formatStigloLista(new Date(2026, 10, 14, 15, 3), sada)).toBe("Juče, 15:03");
  });
  it("stariji datum -> 'DD.MM., HH:MM' bez godine (primer sa Mb1: 02.11., 09:41)", () => {
    expect(formatStigloLista(new Date(2026, 10, 2, 9, 41), sada)).toBe("02.11., 09:41");
  });
});

describe("formatStigloDetalj", () => {
  const sada = new Date(2026, 10, 15, 14, 30);
  it("isti dan -> 'danas u HH:MM' (primer sa Mb3/Mb10)", () => {
    expect(formatStigloDetalj(new Date(2026, 10, 15, 10, 12), sada)).toBe("danas u 10:12");
  });
  it("stariji datum -> 'DD.MM.GGGG u HH:MM' sa godinom (primer sa Mb11)", () => {
    expect(formatStigloDetalj(new Date(2026, 10, 2, 9, 41), sada)).toBe("02.11.2026 u 09:41");
  });
});

describe("statusAdreseTekst", () => {
  const sada = new Date(2026, 10, 15, 12, 0);
  it("desktop, pre 2 sata (primer sa Mb1)", () => {
    expect(statusAdreseTekst(new Date(2026, 10, 15, 10, 0), sada, false)).toBe("Povezano, poslednji mejl pre 2 sata");
  });
  it("telefon dodaje reč 'banke' (primer sa PhMb1)", () => {
    expect(statusAdreseTekst(new Date(2026, 10, 15, 10, 0), sada, true)).toBe(
      "Povezano, poslednji mejl banke pre 2 sata",
    );
  });
  it("bez mejla -> 'Povezano'", () => {
    expect(statusAdreseTekst(null, sada, false)).toBe("Povezano");
  });
});

describe("formatKurs", () => {
  it("2 decimale, zarez (primer sa Mb11: 117,20)", () => {
    expect(formatKurs(117.2)).toBe("117,20");
  });
});

describe("formatStigloMeta", () => {
  it("uvek puni datum sa godinom, bez 'danas'/'juče' (primer sa Mb3: Stiglo: 15.11.2026 u 10:12)", () => {
    expect(formatStigloMeta(new Date(2026, 10, 15, 10, 12))).toBe("15.11.2026 u 10:12");
  });
});

describe("naslovKratak", () => {
  it("priliv - BEZ platioca, za razliku od naslovDetalja (primer sa Mb3 mrvica)", () => {
    expect(naslovKratak("priliv", "1.200,00 EUR", "Subjekat")).toBe("Priliv 1.200,00 EUR");
  });
  it("zahtev_dodatni_dokument", () => {
    expect(naslovKratak("zahtev_dodatni_dokument", null, "Subjekat")).toBe("Zahtev za dodatni dokument");
  });
  it("odgovor_na_prodaju (Korak 7b)", () => {
    expect(naslovKratak("odgovor_na_prodaju", null, "Subjekat")).toBe("Odgovor banke");
  });
  it("priliv BEZ iznosa (iznosTekst null) - naslov je subjekat mejla, NIKAD 'Priliv null'", () => {
    expect(naslovKratak("priliv", null, "Obaveštenje o prilivu na račun")).toBe(
      "Obaveštenje o prilivu na račun",
    );
  });
});

describe("razlikujuSeAdrese", () => {
  it("iste adrese - false", () => {
    expect(razlikujuSeAdrese("obavestenja@erstebank.rs", "obavestenja@erstebank.rs")).toBe(false);
  });
  it("iste adrese, razlika u velikim/malim slovima i razmaku - i dalje false", () => {
    expect(razlikujuSeAdrese("  Obavestenja@ErsteBank.rs ", "obavestenja@erstebank.rs")).toBe(false);
  });
  it("različite adrese - true", () => {
    expect(razlikujuSeAdrese("devizni.dokumenta@erstebank.rs", "obavestenja@erstebank.rs")).toBe(true);
  });
});

describe("recenicaSlanja", () => {
  it("čeka odobrenje (primer sa Mb3: Acme Inc.)", () => {
    expect(recenicaSlanja(true, "Acme Inc.")).toBe("Za Acme Inc. tražim tvoje odobrenje pre slanja.");
  });
  it("poslato automatski (primer sa Mb10: Studio Nova d.o.o.)", () => {
    expect(recenicaSlanja(false, "Studio Nova d.o.o.")).toBe("Za Studio Nova d.o.o. šaljem automatski, bez pitanja.");
  });
});

function mejlZa(delimicno: {
  status: BankEmailStatus;
  kind?: BankEmailKind;
  amount?: number | null;
  currency?: string | null;
  fxProdatoAmount?: number | null;
}) {
  return {
    kind: "priliv" as BankEmailKind,
    amount: null,
    currency: null,
    fxProdatoAmount: null,
    ...delimicno,
  };
}

describe("odrediPrikazDetalja", () => {
  it("ceka_odobrenje -> ceka (Mb3)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "ceka_odobrenje" }))).toBe("ceka");
  });
  it("poslato_automatski bez fx -> poslato_dinarski (Mb10)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "poslato_automatski" }))).toBe("poslato_dinarski");
  });
  it("poslato_automatski sa fx -> poslato_devizni (Mb11)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "poslato_automatski", fxProdatoAmount: 240000 }))).toBe(
      "poslato_devizni",
    );
  });
  it("poslato_banci prati isto pravilo kao poslato_automatski", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "poslato_banci" }))).toBe("poslato_dinarski");
    expect(odrediPrikazDetalja(mejlZa({ status: "poslato_banci", fxProdatoAmount: 100 }))).toBe("poslato_devizni");
  });
  it("poslato_banci sa kind=zahtev_dodatni_dokument -> poslato_dokument (Korak 5, deo B)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "poslato_banci", kind: "zahtev_dodatni_dokument" }))).toBe(
      "poslato_dokument",
    );
  });
  it("treba_pomoc, kind=priliv, sa iznosom/valutom -> treba_pomoc_priliv (Mb6)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "treba_pomoc", amount: 1000, currency: "EUR" }))).toBe(
      "treba_pomoc_priliv",
    );
  });
  it("treba_pomoc, kind=priliv, bez iznosa/valute -> treba_pomoc_nepoznato", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "treba_pomoc" }))).toBe("treba_pomoc_nepoznato");
  });
  it("treba_pomoc, kind=zahtev_dodatni_dokument -> treba_pomoc_dokument (Mb7)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "treba_pomoc", kind: "zahtev_dodatni_dokument" }))).toBe(
      "treba_pomoc_dokument",
    );
  });
  it("ignorisano -> ignorisano, samo za čitanje", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "ignorisano" }))).toBe("ignorisano");
  });
  it("treba_pomoc, kind=odgovor_na_prodaju -> treba_pomoc_odgovor_banke (Korak 7b)", () => {
    expect(odrediPrikazDetalja(mejlZa({ status: "treba_pomoc", kind: "odgovor_na_prodaju" }))).toBe(
      "treba_pomoc_odgovor_banke",
    );
  });
});

describe("istakniAdresuUTekstu", () => {
  it("bez adrese u tekstu - jedan neistaknut segment", () => {
    expect(istakniAdresuUTekstu("Poštovani,\nhvala.", "nema@ovde.rs")).toEqual([
      { tekst: "Poštovani,\nhvala.", istaknuto: false },
    ]);
  });
  it("adresa u sredini teksta - tri segmenta, srednji istaknut", () => {
    expect(istakniAdresuUTekstu("Pošaljite na a@b.rs molim vas.", "a@b.rs")).toEqual([
      { tekst: "Pošaljite na ", istaknuto: false },
      { tekst: "a@b.rs", istaknuto: true },
      { tekst: " molim vas.", istaknuto: false },
    ]);
  });
  it("adresa se pojavljuje više puta - svako pojavljivanje istaknuto", () => {
    expect(istakniAdresuUTekstu("x@y.rs i opet x@y.rs.", "x@y.rs")).toEqual([
      { tekst: "x@y.rs", istaknuto: true },
      { tekst: " i opet ", istaknuto: false },
      { tekst: "x@y.rs", istaknuto: true },
      { tekst: ".", istaknuto: false },
    ]);
  });
  it("prazna adresa - tekst se vraća neizmenjen", () => {
    expect(istakniAdresuUTekstu("Tekst bez adrese.", "")).toEqual([
      { tekst: "Tekst bez adrese.", istaknuto: false },
    ]);
  });
});
