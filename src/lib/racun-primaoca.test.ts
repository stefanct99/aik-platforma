import { describe, expect, it } from "vitest";
import {
  dopuniRacunNa18Cifara,
  formatirajRacunPrimaoca,
  normalizujRacunPrimaoca,
  validirajPozivNaBroj,
  validirajRacunPrimaoca,
} from "./racun-primaoca";

describe("normalizujRacunPrimaoca", () => {
  it("briše crtice", () => {
    expect(normalizujRacunPrimaoca("840-711122843-47")).toBe("84071112284347");
  });
  it("briše razmake", () => {
    expect(normalizujRacunPrimaoca("840 711122843 47")).toBe("84071112284347");
  });
  it("prazno ostaje prazno", () => {
    expect(normalizujRacunPrimaoca("")).toBe("");
  });
});

describe("dopuniRacunNa18Cifara (NBS uputstvo, primeri)", () => {
  it("165-55-74 -> 165000000000005574", () => {
    expect(dopuniRacunNa18Cifara("1655574")).toBe("165000000000005574");
  });
  it("310-1234567891211-86 (već 18 cifara, broj računa pun) -> nepromenjeno", () => {
    expect(dopuniRacunNa18Cifara("310123456789121186")).toBe("310123456789121186");
  });
});

describe("validirajRacunPrimaoca", () => {
  it("prazno polje je važeće (opciono)", () => {
    expect(validirajRacunPrimaoca("")).toEqual({ ok: true, cifre: "" });
    expect(validirajRacunPrimaoca("   ")).toEqual({ ok: true, cifre: "" });
  });

  it("ispravan račun iz NBS uputstva (310-1234567891211-86), sa crticama", () => {
    expect(validirajRacunPrimaoca("310-1234567891211-86")).toEqual({
      ok: true,
      cifre: "310123456789121186",
    });
  });

  it("ispravan račun iz NBS uputstva (165-55-74), bez crtica", () => {
    expect(validirajRacunPrimaoca("1655574")).toEqual({ ok: true, cifre: "1655574" });
  });

  it("neispravan kontrolni broj (poslednja cifra promenjena)", () => {
    expect(validirajRacunPrimaoca("310-1234567891211-87")).toEqual({
      ok: false,
      greska: "Kontrolni broj računa nije ispravan. Proveri broj računa.",
    });
  });

  it("previše kratko (manje od 6 cifara)", () => {
    const rezultat = validirajRacunPrimaoca("1234");
    expect(rezultat.ok).toBe(false);
  });

  it("previše dugačko (preko 18 cifara)", () => {
    const rezultat = validirajRacunPrimaoca("1234567890123456789");
    expect(rezultat.ok).toBe(false);
  });

  it("slova se ignorišu pri normalizaciji, pa validacija radi samo nad ciframa", () => {
    expect(validirajRacunPrimaoca("840-abc711122843-47")).toEqual(validirajRacunPrimaoca("840-711122843-47"));
  });
});

describe("formatirajRacunPrimaoca", () => {
  it("grupiše 3-X-2 prema stvarnoj dužini (ne dopunjuje na 18)", () => {
    expect(formatirajRacunPrimaoca("1655574")).toBe("165-55-74");
    expect(formatirajRacunPrimaoca("84071112284347")).toBe("840-711122843-47");
    expect(formatirajRacunPrimaoca("310123456789121186")).toBe("310-1234567891211-86");
  });
  it("prazno ostaje prazno", () => {
    expect(formatirajRacunPrimaoca("")).toBe("");
  });
});

describe("validirajPozivNaBroj", () => {
  it("prazno polje je važeće (opciono)", () => {
    expect(validirajPozivNaBroj("")).toEqual({ ok: true, vrednost: "" });
  });

  it("trimuje razmake na krajevima, čuva unutrašnje crtice/razmake", () => {
    // "97 19-2026-0481" (kontrolni broj 19 izračunat da bude ispravan za model 97 - Korak 10c-4 od sada
    // proverava ovaj model, pa fiksna test-vrednost mora stvarno da zadovolji kontrolu).
    expect(validirajPozivNaBroj("  97 19-2026-0481  ")).toEqual({
      ok: true,
      vrednost: "97 19-2026-0481",
    });
  });

  it("odbija predugačak unos", () => {
    const rezultat = validirajPozivNaBroj("1".repeat(31));
    expect(rezultat).toEqual({
      ok: false,
      greska: "Poziv na broj može imati najviše 30 karaktera.",
    });
  });

  it("odbija slova", () => {
    expect(validirajPozivNaBroj("97 AB-2026")).toEqual({
      ok: false,
      greska: "Poziv na broj može sadržati samo cifre, crtice i razmake.",
    });
  });
});

describe("validirajPozivNaBroj - kontrola kontrolnog broja za model 97 (Korak 10c-4, ISO 7064 MOD 97-10)", () => {
  // Generator ispravnog poziva za MODEL 97 (ne prepisuju se tuđi stvarni brojevi - zadatak): za datu
  // osnovu (r) računa kontrolni broj (c) tako da r+c (nadovezano) pri deljenju sa 97 daje ostatak 1,
  // pa vraća pune cifre "97" + c + r (isti redosled koji validirajPozivNaBroj očekuje/proverava).
  function napraviPozivModel97(osnova: string): string {
    const ostatakOsnove = (BigInt(osnova) * BigInt(100)) % BigInt(97);
    const kontrolniBroj = ((BigInt(1) - ostatakOsnove) % BigInt(97)) + BigInt(97);
    return `97${(kontrolniBroj % BigInt(97)).toString().padStart(2, "0")}${osnova}`;
  }

  it("ispravan poziv (model 97, generisan računom) prolazi", () => {
    const poziv = napraviPozivModel97("20260481");
    expect(validirajPozivNaBroj(poziv)).toEqual({ ok: true, vrednost: poziv });
  });

  it("isti poziv sa pogrešnom cifrom u osnovi pada, uz tačnu poruku greške", () => {
    const poziv = napraviPozivModel97("20260481");
    const poslednjaCifraPromenjena = poziv.slice(0, -1) + (poziv.at(-1) === "0" ? "1" : "0");
    expect(validirajPozivNaBroj(poslednjaCifraPromenjena)).toEqual({
      ok: false,
      greska: "Kontrolni broj poziva na broj nije ispravan. Proveri broj.",
    });
  });

  it("poziv sa drugim modelom (ne 97) prolazi bez provere kontrolnog broja", () => {
    expect(validirajPozivNaBroj("11 123")).toEqual({ ok: true, vrednost: "11 123" });
  });

  it("razmaci i crtice unutar ispravnog poziva i dalje prolaze (normalizacija pre provere)", () => {
    const osnova = "20260481";
    const poziv = napraviPozivModel97(osnova); // "97" + c + osnova, bez formatiranja
    const kontrolniBroj = poziv.slice(2, 4);
    const formatirano = `97-${kontrolniBroj}-2026-0481`; // iste cifre, raspoređene sa crticama
    expect(validirajPozivNaBroj(formatirano)).toEqual({ ok: true, vrednost: formatirano });
  });

  it("manje od 4 cifre posle modela 97 - kontrolni broj se ne proverava", () => {
    // "97123" -> posle modela samo "123" (3 cifre) - prekratko da bi se delilo na kontrolni broj (2) i
    // osnovu (bar 2), zadatak eksplicitno kaže da se tad NE proverava, bez obzira da li bi ispalo tačno.
    expect(validirajPozivNaBroj("97123")).toEqual({ ok: true, vrednost: "97123" });
  });
});
