import { describe, expect, it } from "vitest";
import {
  POCETNA_SEKCIJE_PODRAZUMEVANO,
  jeSekcijaVidljiva,
  jeTrakaSekcija,
  podrazumevaniRaspored,
  premestiSekciju,
  sekcijeTrakeZaPrikaz,
  ucitajIzSacuvanog,
} from "./pocetna-raspored";

describe("podrazumevaniRaspored", () => {
  it("svih 8 sekcija uključeno, u podrazumevanom redosledu", () => {
    const raspored = podrazumevaniRaspored();
    expect(raspored.map((s) => s.id)).toEqual(POCETNA_SEKCIJE_PODRAZUMEVANO);
    expect(raspored.every((s) => s.prikazano)).toBe(true);
  });
});

describe("ucitajIzSacuvanog", () => {
  it("nema sačuvanog reda (null) - vraća podrazumevani raspored", () => {
    expect(ucitajIzSacuvanog(null)).toEqual(podrazumevaniRaspored());
  });

  it("nije niz (pokvarena vrednost u bazi) - vraća podrazumevani raspored", () => {
    expect(ucitajIzSacuvanog({ nije: "niz" })).toEqual(podrazumevaniRaspored());
  });

  it("čuva sačuvani redosled i prikazano:false", () => {
    const sacuvano = [
      { id: "prihod-po-klijentu", prikazano: true },
      { id: "prihod-limit", prikazano: false },
    ];
    const raspored = ucitajIzSacuvanog(sacuvano);
    expect(raspored[0]).toEqual({ id: "prihod-po-klijentu", prikazano: true });
    expect(raspored[1]).toEqual({ id: "prihod-limit", prikazano: false });
  });

  it("nepoznat id se odbacuje", () => {
    const raspored = ucitajIzSacuvanog([{ id: "ne-postoji", prikazano: true }]);
    expect(raspored.map((s) => s.id)).toEqual(POCETNA_SEKCIJE_PODRAZUMEVANO);
  });

  it("dupliran id - uzima se samo prvo pojavljivanje", () => {
    const raspored = ucitajIzSacuvanog([
      { id: "ceka-tebe", prikazano: false },
      { id: "ceka-tebe", prikazano: true },
    ]);
    expect(raspored.filter((s) => s.id === "ceka-tebe")).toEqual([{ id: "ceka-tebe", prikazano: false }]);
  });

  it("sekcija koja nedostaje u sačuvanom redu (dodata posle poslednjeg čuvanja) - dodaje se na kraj, uključena", () => {
    const sacuvanoBezJedne = POCETNA_SEKCIJE_PODRAZUMEVANO.filter((id) => id !== "prihod-po-klijentu").map((id) => ({
      id,
      prikazano: true,
    }));
    const raspored = ucitajIzSacuvanog(sacuvanoBezJedne);
    expect(raspored.at(-1)).toEqual({ id: "prihod-po-klijentu", prikazano: true });
    expect(raspored).toHaveLength(8);
  });

  it("prikazano koje nije tačno 'false' (npr. nedostaje, ili je string) tretira se kao uključeno", () => {
    const raspored = ucitajIzSacuvanog([{ id: "ceka-tebe" }]);
    expect(raspored[0]).toEqual({ id: "ceka-tebe", prikazano: true });
  });
});

describe("jeSekcijaVidljiva", () => {
  it("vraća prikazano polje sekcije", () => {
    const raspored = ucitajIzSacuvanog([{ id: "traka-devizni", prikazano: false }]);
    expect(jeSekcijaVidljiva(raspored, "traka-devizni")).toBe(false);
    expect(jeSekcijaVidljiva(raspored, "ceka-tebe")).toBe(true);
  });
});

describe("premestiSekciju", () => {
  it("pomera sekciju sa jednog indeksa na drugi", () => {
    const raspored = podrazumevaniRaspored();
    const posle = premestiSekciju(raspored, 0, 2);
    expect(posle.map((s) => s.id)).toEqual([
      "ceka-tebe",
      "traka-naplaceno",
      "prihod-limit",
      "traka-neplacene",
      "traka-devizni",
      "traka-rok-porez",
      "poslednje-uplate",
      "prihod-po-klijentu",
    ]);
  });

  it("isti indeks - ne menja ništa", () => {
    const raspored = podrazumevaniRaspored();
    expect(premestiSekciju(raspored, 3, 3)).toEqual(raspored);
  });

  it("ciljni indeks van granica - ograničava se na kraj niza", () => {
    const raspored = podrazumevaniRaspored();
    const posle = premestiSekciju(raspored, 0, 999);
    expect(posle.at(-1)?.id).toBe("prihod-limit");
  });
});

describe("jeTrakaSekcija", () => {
  it("prepoznaje sve 4 kartice trake, ne i ostale sekcije", () => {
    expect(jeTrakaSekcija("traka-naplaceno")).toBe(true);
    expect(jeTrakaSekcija("traka-neplacene")).toBe(true);
    expect(jeTrakaSekcija("traka-devizni")).toBe(true);
    expect(jeTrakaSekcija("traka-rok-porez")).toBe(true);
    expect(jeTrakaSekcija("prihod-limit")).toBe(false);
    expect(jeTrakaSekcija("ceka-tebe")).toBe(false);
  });
});

describe("sekcijeTrakeZaPrikaz", () => {
  it("podrazumevani raspored - sve 4 kartice, podrazumevani redosled", () => {
    expect(sekcijeTrakeZaPrikaz(podrazumevaniRaspored())).toEqual([
      "traka-naplaceno",
      "traka-neplacene",
      "traka-devizni",
      "traka-rok-porez",
    ]);
  });

  it("jedna kartica isključena - preostale 3, redosled sačuvan", () => {
    const raspored = podrazumevaniRaspored().map((s) => (s.id === "traka-devizni" ? { ...s, prikazano: false } : s));
    expect(sekcijeTrakeZaPrikaz(raspored)).toEqual(["traka-naplaceno", "traka-neplacene", "traka-rok-porez"]);
  });

  it("sve 4 kartice isključene - prazan niz (traka red se uopšte ne prikazuje)", () => {
    const raspored = podrazumevaniRaspored().map((s) => (jeTrakaSekcija(s.id) ? { ...s, prikazano: false } : s));
    expect(sekcijeTrakeZaPrikaz(raspored)).toEqual([]);
  });

  it("kartice trake premeštene jedna u odnosu na drugu - prikaz prati NOVI redosled", () => {
    const raspored = podrazumevaniRaspored();
    const indeksDevizni = raspored.findIndex((s) => s.id === "traka-devizni");
    const premesteno = premestiSekciju(raspored, indeksDevizni, 0);
    expect(sekcijeTrakeZaPrikaz(premesteno)).toEqual([
      "traka-devizni",
      "traka-naplaceno",
      "traka-neplacene",
      "traka-rok-porez",
    ]);
  });

  it("stari sačuvani raspored bez traka-* polja (format pre uvođenja pojedinačnog prikaza) - učitavanje ih tolerantno dodaje na kraj, vidljive, u podrazumevanom redosledu", () => {
    const staroSacuvano = [
      { id: "ceka-tebe", prikazano: false },
      { id: "prihod-limit", prikazano: true },
    ];
    const raspored = ucitajIzSacuvanog(staroSacuvano);
    expect(sekcijeTrakeZaPrikaz(raspored)).toEqual([
      "traka-naplaceno",
      "traka-neplacene",
      "traka-devizni",
      "traka-rok-porez",
    ]);
    expect(raspored).toHaveLength(8);
  });
});
