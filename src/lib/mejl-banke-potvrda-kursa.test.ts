import { describe, expect, it } from "vitest";
import {
  dogadjajKursUpisan,
  jeDosledanKurs,
  odrediProcitaneVrednosti,
  odrediStanjeProdajeDeviza,
  parsirajKursRucnogUnosa,
  recenicaBankaOdgovorilaZaNalog,
  recenicaKursUpisan,
  validirajPotvrduKursa,
  zameniRecenicuKursUpisan,
} from "./mejl-banke-potvrda-kursa";

describe("parsirajKursRucnogUnosa", () => {
  it("prepoznaje srpski format (zarez kao decimalni separator)", () => {
    expect(parsirajKursRucnogUnosa("117,2034")).toEqual({ ok: true, kurs: 117.2034 });
  });

  it("prepoznaje engleski format (tačka kao decimalni separator)", () => {
    expect(parsirajKursRucnogUnosa("117.2034")).toEqual({ ok: true, kurs: 117.2034 });
  });

  it("prepoznaje srpski format sa hiljadarskom tačkom i zarezom", () => {
    expect(parsirajKursRucnogUnosa("1.117,20")).toEqual({ ok: true, kurs: 1117.2 });
  });

  it("prihvata do 4 decimale", () => {
    expect(parsirajKursRucnogUnosa("117,2")).toEqual({ ok: true, kurs: 117.2 });
    expect(parsirajKursRucnogUnosa("117,2034")).toEqual({ ok: true, kurs: 117.2034 });
  });

  it("odbija više od 4 decimale", () => {
    const r = parsirajKursRucnogUnosa("117,20345");
    expect(r).toEqual({ ok: false, greska: "Kurs može imati najviše 4 decimale." });
  });

  it("odbija nulu, negativan broj i tekst koji nije broj", () => {
    expect(parsirajKursRucnogUnosa("0")).toEqual({ ok: false, greska: "Kurs mora biti broj veći od 0." });
    expect(parsirajKursRucnogUnosa("-5")).toEqual({ ok: false, greska: "Kurs mora biti broj veći od 0." });
    expect(parsirajKursRucnogUnosa("abc")).toEqual({ ok: false, greska: "Kurs mora biti broj veći od 0." });
    expect(parsirajKursRucnogUnosa("")).toEqual({ ok: false, greska: "Kurs mora biti broj veći od 0." });
  });
});

describe("jeDosledanKurs / GRANICA_DOSLEDNOSTI_KURSA", () => {
  // 2.400,00 EUR (240000 para) x 117,20 = 28.128.000 para = 281.280,00 RSD - tačno.
  it("prolazi kad su brojevi tačno dosledni", () => {
    expect(jeDosledanKurs(240000, 117.2, 28128000)).toBe(true);
  });

  it("prolazi na samoj granici od 1% (granica je 1% OD PRIJAVLJENOG iznosa u dinarima)", () => {
    const tacno = 240000 * 117.2;
    // Granica je 1% od dinariPara (ne od "tačnog" iznosa) - birano tako da |tacno - dinariPara| == 1%
    // dinariPara TAČNO, u oba smera.
    expect(jeDosledanKurs(240000, 117.2, Math.round(tacno / 1.01))).toBe(true);
    expect(jeDosledanKurs(240000, 117.2, Math.round(tacno / 0.99))).toBe(true);
  });

  it("ne prolazi preko granice od 1%", () => {
    const tacno = 240000 * 117.2;
    expect(jeDosledanKurs(240000, 117.2, Math.round(tacno * 1.02))).toBe(false);
  });

  it("ne prolazi za dinariPara <= 0", () => {
    expect(jeDosledanKurs(240000, 117.2, 0)).toBe(false);
    expect(jeDosledanKurs(240000, 117.2, -100)).toBe(false);
  });
});

describe("odrediProcitaneVrednosti", () => {
  it("vraća pročitane vrednosti kad su oba teksta prisutna, parsirana i dosledna", () => {
    const r = odrediProcitaneVrednosti({ kursTekst: "117,20", dinariTekst: "281.280,00", fxProdatoAmount: 240000 });
    expect(r).toEqual({ kurs: 117.2, dinari: 28128000 });
  });

  it("vraća null/null kad jedan od tekstova nije pročitan", () => {
    expect(odrediProcitaneVrednosti({ kursTekst: null, dinariTekst: "281.280,00", fxProdatoAmount: 240000 })).toEqual({
      kurs: null,
      dinari: null,
    });
    expect(odrediProcitaneVrednosti({ kursTekst: "117,20", dinariTekst: null, fxProdatoAmount: 240000 })).toEqual({
      kurs: null,
      dinari: null,
    });
  });

  it("vraća null/null kad tekst nije broj koji se parsira", () => {
    const r = odrediProcitaneVrednosti({ kursTekst: "nije broj", dinariTekst: "281.280,00", fxProdatoAmount: 240000 });
    expect(r).toEqual({ kurs: null, dinari: null });
  });

  it("vraća null/null kad brojevi nisu dosledni (tretira se kao nije pročitano)", () => {
    const r = odrediProcitaneVrednosti({ kursTekst: "117,20", dinariTekst: "1,00", fxProdatoAmount: 240000 });
    expect(r).toEqual({ kurs: null, dinari: null });
  });
});

describe("odrediStanjeProdajeDeviza", () => {
  it("upisano kad je fxKurs poznat (pobeđuje sve ostalo)", () => {
    const stanje = odrediStanjeProdajeDeviza({
      fxKurs: 117.2,
      procitaniKurs: null,
      procitanoDinari: null,
      bankaOdgovorilaAt: "2026-01-01T00:00:00.000Z",
    });
    expect(stanje).toBe("upisano");
  });

  it("ceka_potvrdu_citano kad su pročitane vrednosti poznate (Mb13)", () => {
    const stanje = odrediStanjeProdajeDeviza({
      fxKurs: null,
      procitaniKurs: 117.2,
      procitanoDinari: 28128000,
      bankaOdgovorilaAt: "2026-01-01T00:00:00.000Z",
    });
    expect(stanje).toBe("ceka_potvrdu_citano");
  });

  it("ceka_potvrdu_rucno kad je banka odgovorila ali kurs nije pročitan (Mb15)", () => {
    const stanje = odrediStanjeProdajeDeviza({
      fxKurs: null,
      procitaniKurs: null,
      procitanoDinari: null,
      bankaOdgovorilaAt: "2026-01-01T00:00:00.000Z",
    });
    expect(stanje).toBe("ceka_potvrdu_rucno");
  });

  it("ceka_banku kad banka još nije odgovorila", () => {
    const stanje = odrediStanjeProdajeDeviza({
      fxKurs: null,
      procitaniKurs: null,
      procitanoDinari: null,
      bankaOdgovorilaAt: null,
    });
    expect(stanje).toBe("ceka_banku");
  });
});

describe("recenicaBankaOdgovorilaZaNalog / zameniRecenicuKursUpisan / dogadjajKursUpisan", () => {
  it("bira rečenicu 'čekam tvoju potvrdu' kad su vrednosti pročitane", () => {
    expect(recenicaBankaOdgovorilaZaNalog({ kurs: 117.2, dinari: 28128000 })).toBe(
      "Banka je odgovorila. Pročitao sam kurs i iznos u dinarima, čekam tvoju potvrdu.",
    );
  });

  it("bira rečenicu 'upiši ga ručno' kad vrednosti nisu pročitane", () => {
    expect(recenicaBankaOdgovorilaZaNalog({ kurs: null, dinari: null })).toBe(
      "Banka je odgovorila, ali kurs nisam uspeo da pročitam. Upiši ga ručno.",
    );
  });

  it("zamenjuje 'čekam tvoju potvrdu' sa konačnom rečenicom", () => {
    const postojece = ["Poslao sam sve banci.", "Banka je odgovorila. Pročitao sam kurs i iznos u dinarima, čekam tvoju potvrdu."];
    const nove = zameniRecenicuKursUpisan(postojece, 117.2, 28128000);
    expect(nove).toEqual(["Poslao sam sve banci.", recenicaKursUpisan(117.2, 28128000)]);
  });

  it("zamenjuje 'upiši ga ručno' sa konačnom rečenicom", () => {
    const postojece = ["Poslao sam sve banci.", "Banka je odgovorila, ali kurs nisam uspeo da pročitam. Upiši ga ručno."];
    const nove = zameniRecenicuKursUpisan(postojece, 117.2, 28128000);
    expect(nove).toEqual(["Poslao sam sve banci.", recenicaKursUpisan(117.2, 28128000)]);
  });

  it("recenicaKursUpisan prikazuje kurs sa do 4 decimale i dinare u srpskom formatu", () => {
    expect(recenicaKursUpisan(117.2034, 28128000)).toBe(
      "Banka je odgovorila. Upisao sam kurs 117,2034 i 281.280,00 RSD koje si potvrdio.",
    );
  });

  it("dogadjajKursUpisan vraća tipizovan događaj sa vremenom", () => {
    const sada = new Date("2026-03-01T10:00:00.000Z");
    expect(dogadjajKursUpisan(sada)).toEqual({ label: "Kurs upisan", at: sada.toISOString() });
  });
});

describe("validirajPotvrduKursa", () => {
  it("prolazi kad su oba broja validna i dosledna", () => {
    const r = validirajPotvrduKursa("117,20", "281.280,00", 240000);
    expect(r).toEqual({ ok: true, kurs: 117.2, dinariPara: 28128000 });
  });

  it("korisnik može ispraviti pročitanu vrednost pre potvrde (drugi broj, i dalje dosledan)", () => {
    // 2.400,00 EUR (240000 para) x 120 = 28.800.000 para = 288.000,00 RSD.
    const r = validirajPotvrduKursa("120", "288.000,00", 240000);
    expect(r).toEqual({ ok: true, kurs: 120, dinariPara: 28800000 });
  });

  it("greška po polju kad kurs nije valjan broj", () => {
    const r = validirajPotvrduKursa("nije broj", "281.280,00", 240000);
    expect(r).toEqual({ ok: false, greske: { kurs: "Kurs mora biti broj veći od 0." } });
  });

  it("greška po polju kad dinari nisu valjan broj", () => {
    const r = validirajPotvrduKursa("117,20", "nije broj", 240000);
    expect(r).toEqual({ ok: false, greske: { dinari: "Iznos mora biti broj veći od 0." } });
  });

  it("greška doslednosti (jedna poruka, ne po polju) kad brojevi ne odgovaraju jedno drugom", () => {
    const r = validirajPotvrduKursa("117,20", "1,00", 240000);
    expect(r).toEqual({ ok: false, greske: { doslednost: "Kurs i iznos u dinarima se ne slažu. Proveri oba broja." } });
  });
});
