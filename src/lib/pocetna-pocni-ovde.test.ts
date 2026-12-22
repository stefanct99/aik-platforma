import { describe, it, expect } from "vitest";
import {
  sastaviPocniOvde,
  brojZavrsenihKoraka,
  jeOnboardingChecklistGotov,
  nedostajeSamoResenje,
} from "./pocetna-pocni-ovde";

describe("sastaviPocniOvde", () => {
  it("novi korisnik: nalog i firma završeni, rešenje je sledeći istaknut korak", () => {
    const koraci = sastaviPocniOvde({ imaResenje: false, imaMejlBanke: false, imaFakturu: false });
    expect(koraci.map((k) => [k.kljuc, k.stanje])).toEqual([
      ["nalog", "zavrseno"],
      ["firma", "zavrseno"],
      ["resenje", "sledece"],
      ["mejlovi", "naredno"],
      ["faktura", "naredno"],
    ]);
    expect(brojZavrsenihKoraka(koraci)).toBe(2);
    expect(jeOnboardingChecklistGotov(koraci)).toBe(false);
  });

  it("završeni koraci nemaju dugme/rutu/link, nezavršeni imaju", () => {
    const koraci = sastaviPocniOvde({ imaResenje: false, imaMejlBanke: false, imaFakturu: false });
    const nalog = koraci.find((k) => k.kljuc === "nalog")!;
    expect(nalog.cta).toBeNull();
    expect(nalog.ruta).toBeNull();

    const resenje = koraci.find((k) => k.kljuc === "resenje")!;
    expect(resenje.cta).toBe("Dodaj rešenje");
    expect(resenje.ruta).toBe("/porez");
    expect(resenje.link).toBe("Kako do rešenja");

    const mejlovi = koraci.find((k) => k.kljuc === "mejlovi")!;
    expect(mejlovi.link).toBeNull();
  });

  it("samo rešenje nedostaje: 'sledece' je resenje, ostatak zavrseno, nedostajeSamoResenje je true", () => {
    const koraci = sastaviPocniOvde({ imaResenje: false, imaMejlBanke: true, imaFakturu: true });
    expect(koraci.map((k) => k.stanje)).toEqual(["zavrseno", "zavrseno", "sledece", "zavrseno", "zavrseno"]);
    expect(nedostajeSamoResenje(koraci)).toBe(true);
  });

  it("nedostajeSamoResenje je false kad nedostaje i nešto drugo", () => {
    const koraci = sastaviPocniOvde({ imaResenje: false, imaMejlBanke: false, imaFakturu: true });
    expect(nedostajeSamoResenje(koraci)).toBe(false);
  });

  it("svi koraci završeni: jeOnboardingChecklistGotov je true, nijedan korak nema dugme", () => {
    const koraci = sastaviPocniOvde({ imaResenje: true, imaMejlBanke: true, imaFakturu: true });
    expect(jeOnboardingChecklistGotov(koraci)).toBe(true);
    expect(brojZavrsenihKoraka(koraci)).toBe(5);
    expect(koraci.every((k) => k.cta === null)).toBe(true);
  });

  it("redosled je uvek fiksan, a korak koji JESTE završen ostaje 'zavrseno' i kad je posle 'sledece' koraka", () => {
    const koraci = sastaviPocniOvde({ imaResenje: true, imaMejlBanke: false, imaFakturu: true });
    expect(koraci.map((k) => k.kljuc)).toEqual(["nalog", "firma", "resenje", "mejlovi", "faktura"]);
    expect(koraci.map((k) => k.stanje)).toEqual(["zavrseno", "zavrseno", "zavrseno", "sledece", "zavrseno"]);
  });

  it("rešenje izričito preskočeno u Prvom ulazu: ne pojavljuje se uopšte, 'sledece' prelazi na mejlove", () => {
    const koraci = sastaviPocniOvde({
      imaResenje: false,
      imaMejlBanke: false,
      imaFakturu: false,
      resenjePreskoceno: true,
    });
    expect(koraci.map((k) => k.kljuc)).toEqual(["nalog", "firma", "mejlovi", "faktura"]);
    expect(koraci.map((k) => k.stanje)).toEqual(["zavrseno", "zavrseno", "sledece", "naredno"]);
  });

  it("mejlovi banke izričito preskočeni: ne pojavljuju se, a rešenje (neodgovoreno) ostaje 'sledece'", () => {
    const koraci = sastaviPocniOvde({
      imaResenje: false,
      imaMejlBanke: false,
      imaFakturu: false,
      mejloviPreskoceni: true,
    });
    expect(koraci.map((k) => k.kljuc)).toEqual(["nalog", "firma", "resenje", "faktura"]);
    expect(koraci.map((k) => k.stanje)).toEqual(["zavrseno", "zavrseno", "sledece", "naredno"]);
  });

  it("oba preskočena: ostaju samo nalog/firma/faktura, faktura je 'sledece'", () => {
    const koraci = sastaviPocniOvde({
      imaResenje: false,
      imaMejlBanke: false,
      imaFakturu: false,
      resenjePreskoceno: true,
      mejloviPreskoceni: true,
    });
    expect(koraci.map((k) => k.kljuc)).toEqual(["nalog", "firma", "faktura"]);
    expect(koraci.map((k) => k.stanje)).toEqual(["zavrseno", "zavrseno", "sledece"]);
  });
});
