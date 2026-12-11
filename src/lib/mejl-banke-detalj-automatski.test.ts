import { describe, expect, it } from "vitest";
import {
  istorijaProdajeDeviza,
  odrediKompozicijuAutomatskogSlanja,
  odrediUzrokPrikaza,
} from "./mejl-banke-detalj-automatski";

describe("odrediUzrokPrikaza", () => {
  it("zabeležen uzrok na stavci Istorije pobeđuje, bez obzira na trenutno stanje klijenta", () => {
    const istorija = [
      { label: "Mejl banke je stigao", at: "2026-11-15T10:00:00.000Z" },
      { label: "Poslato automatski", at: "2026-11-15T10:01:00.000Z", uzrok: "izuzetak" as const },
    ];
    // Trenutno stanje klijenta je SADA "nasledi" (promenjeno posle slanja) - zabeleženi "izuzetak" se ne
    // menja (zadatak: "promena podešavanja posle slanja NE menja prikaz uzroka starog slanja").
    expect(odrediUzrokPrikaza(istorija, "nasledi")).toEqual({ uzrok: "izuzetak", izveden: false });
  });

  it("stariji red bez zabeleženog uzroka - izveden iz trenutnog stanja klijenta (auto -> izuzetak)", () => {
    const istorija = [{ label: "Poslato automatski", at: "2026-11-15T10:01:00.000Z" }];
    expect(odrediUzrokPrikaza(istorija, "auto")).toEqual({ uzrok: "izuzetak", izveden: true });
  });

  it("stariji red bez zabeleženog uzroka - izveden iz trenutnog stanja klijenta (nasledi -> opste)", () => {
    const istorija = [{ label: "Poslato automatski", at: "2026-11-15T10:01:00.000Z" }];
    expect(odrediUzrokPrikaza(istorija, "nasledi")).toEqual({ uzrok: "opste", izveden: true });
  });

  it("istorija null (ne treba se desiti za poslato_automatski, ali bezbedno) - pada na izvedeno", () => {
    expect(odrediUzrokPrikaza(null, "ask")).toEqual({ uzrok: "opste", izveden: true });
  });
});

describe("odrediKompozicijuAutomatskogSlanja", () => {
  const istorijaOpste = [{ label: "Poslato automatski", at: "2026-11-15T10:01:00.000Z", uzrok: "opste" as const }];
  const istorijaIzuzetak = [{ label: "Poslato automatski", at: "2026-11-15T10:01:00.000Z", uzrok: "izuzetak" as const }];

  it("opšte podešavanje, dinarski (bez FX) - Slanje kartica DA, Prodaja deviza NE", () => {
    const kompozicija = odrediKompozicijuAutomatskogSlanja(
      { istorija: istorijaOpste, fxProdatoAmount: null, fxKurs: null, fxDobijenoRsd: null },
      "nasledi",
    );
    expect(kompozicija).toEqual({
      uzrok: "opste",
      uzrokIzveden: false,
      prikaziSlanjeKarticu: true,
      imaFxProdaju: false,
      kursPoznat: false,
    });
  });

  it("izuzetak klijenta, devizni sa prodajom, kurs NEPOZNAT - Slanje kartica NE, Prodaja deviza DA", () => {
    const kompozicija = odrediKompozicijuAutomatskogSlanja(
      { istorija: istorijaIzuzetak, fxProdatoAmount: 120_000, fxKurs: null, fxDobijenoRsd: null },
      "auto",
    );
    expect(kompozicija).toEqual({
      uzrok: "izuzetak",
      uzrokIzveden: false,
      prikaziSlanjeKarticu: false,
      imaFxProdaju: true,
      kursPoznat: false,
    });
  });

  it("opšte podešavanje, devizni sa prodajom, kurs POZNAT", () => {
    const kompozicija = odrediKompozicijuAutomatskogSlanja(
      { istorija: istorijaOpste, fxProdatoAmount: 120_000, fxKurs: 117.2, fxDobijenoRsd: 14_064_000 },
      "nasledi",
    );
    expect(kompozicija.kursPoznat).toBe(true);
    expect(kompozicija.imaFxProdaju).toBe(true);
  });

  it("devizni proknjizi (bez prodaje) - imaFxProdaju NE, kursPoznat nebitan (false)", () => {
    const kompozicija = odrediKompozicijuAutomatskogSlanja(
      { istorija: istorijaOpste, fxProdatoAmount: null, fxKurs: null, fxDobijenoRsd: null },
      "nasledi",
    );
    expect(kompozicija.imaFxProdaju).toBe(false);
    expect(kompozicija.kursPoznat).toBe(false);
  });
});

describe("istorijaProdajeDeviza", () => {
  const sentAt = new Date("2026-11-15T10:01:00.000Z");
  const kursAt = new Date("2026-11-16T08:00:00.000Z");

  it("kurs nepoznat - 'Poslato banci' popunjeno, 'Čekam kurs od banke' NEpopunjeno, bez vremena", () => {
    const stavke = istorijaProdajeDeviza({ sentAt, kursPoznat: false, kursZabelezenAt: kursAt });
    expect(stavke).toEqual([
      { label: "Poslato banci", at: sentAt.toISOString(), popunjeno: true },
      { label: "Čekam kurs od banke", at: null, popunjeno: false },
    ]);
  });

  it("kurs poznat - 'Kurs upisan' popunjeno, sa vremenom", () => {
    const stavke = istorijaProdajeDeviza({ sentAt, kursPoznat: true, kursZabelezenAt: kursAt });
    expect(stavke).toEqual([
      { label: "Poslato banci", at: sentAt.toISOString(), popunjeno: true },
      { label: "Kurs upisan", at: kursAt.toISOString(), popunjeno: true },
    ]);
  });

  // Korak 7b: "Banka odgovorila" ubačeno kao SREDNJI korak kad je bankaOdgovorilaAt zadato - kurs i dalje
  // može biti nepoznat (7c), zato poslednji korak ostaje NEpopunjen dok kurs stvarno ne stigne. Korak 7c:
  // taj poslednji korak ima JEDAN od TRI teksta zavisno od procitanoUspesno (podrazumevano false - "Čekam
  // tvoj unos kursa" - test ispod to pokriva; drugi test niže pokriva procitanoUspesno:true).
  it("banka odgovorila, kurs nepoznat, nepročitano - tri koraka, 'Čekam tvoj unos kursa' poslednji", () => {
    const odgovorioAt = "2026-11-15T12:00:00.000Z";
    const stavke = istorijaProdajeDeviza({ sentAt, kursPoznat: false, kursZabelezenAt: kursAt, bankaOdgovorilaAt: odgovorioAt });
    expect(stavke).toEqual([
      { label: "Poslato banci", at: sentAt.toISOString(), popunjeno: true },
      { label: "Banka odgovorila", at: odgovorioAt, popunjeno: true },
      { label: "Čekam tvoj unos kursa", at: null, popunjeno: false },
    ]);
  });

  it("banka odgovorila, kurs nepoznat, pročitano - 'Čekam tvoju potvrdu kursa' poslednji", () => {
    const odgovorioAt = "2026-11-15T12:00:00.000Z";
    const stavke = istorijaProdajeDeviza({
      sentAt,
      kursPoznat: false,
      kursZabelezenAt: kursAt,
      bankaOdgovorilaAt: odgovorioAt,
      procitanoUspesno: true,
    });
    expect(stavke).toEqual([
      { label: "Poslato banci", at: sentAt.toISOString(), popunjeno: true },
      { label: "Banka odgovorila", at: odgovorioAt, popunjeno: true },
      { label: "Čekam tvoju potvrdu kursa", at: null, popunjeno: false },
    ]);
  });

  it("banka odgovorila, kurs KASNIJE poznat - tri koraka, 'Kurs upisan' poslednji", () => {
    const odgovorioAt = "2026-11-15T12:00:00.000Z";
    const stavke = istorijaProdajeDeviza({ sentAt, kursPoznat: true, kursZabelezenAt: kursAt, bankaOdgovorilaAt: odgovorioAt });
    expect(stavke).toEqual([
      { label: "Poslato banci", at: sentAt.toISOString(), popunjeno: true },
      { label: "Banka odgovorila", at: odgovorioAt, popunjeno: true },
      { label: "Kurs upisan", at: kursAt.toISOString(), popunjeno: true },
    ]);
  });

  it("bankaOdgovorilaAt izostavljen - ponašanje IDENTIČNO starom (bez trećeg koraka)", () => {
    const stavke = istorijaProdajeDeviza({ sentAt, kursPoznat: false, kursZabelezenAt: kursAt });
    expect(stavke).toHaveLength(2);
  });
});
