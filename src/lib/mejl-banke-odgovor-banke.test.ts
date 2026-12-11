// Mejlovi banke, Korak 7b - čisti testovi (bez baze) za uparivanje odgovora banke sa nalogom za prodaju
// deviza: tačno jedan kandidat, nula, dva, domen poklapanje i lookalike, kandidat sa već upisanim kursom
// se ne računa, dinarski ili bez prodaje se ne računa, replay (determinizam).
import { describe, expect, it } from "vitest";
import {
  dogadjajBankaOdgovorila,
  istiDomenMejla,
  pronadjiBankaOdgovorilaAt,
  upariOdgovorBanke,
  type KandidatZaUparivanje,
} from "./mejl-banke-odgovor-banke";

function kandidat(delimicno: Partial<KandidatZaUparivanje>): KandidatZaUparivanje {
  return {
    id: "k1",
    status: "poslato_banci",
    kind: "priliv",
    fxProdatoAmount: 100000,
    fxKurs: null,
    replyTo: "devizni.dokumenta@erstebank.rs",
    ...delimicno,
  };
}

describe("istiDomenMejla", () => {
  it("poklapa se - isti domen", () => {
    expect(istiDomenMejla("odgovor@erstebank.rs", "nalog@erstebank.rs")).toBe(true);
  });

  it("poklapa se bez obzira na veličinu slova", () => {
    expect(istiDomenMejla("Odgovor@ErsteBank.RS", "nalog@erstebank.rs")).toBe(true);
  });

  it("ne poklapa se - lookalike sufiks domen (banka.rs.evil.com)", () => {
    expect(istiDomenMejla("odgovor@erstebank.rs.evil.com", "nalog@erstebank.rs")).toBe(false);
  });

  it("ne poklapa se - lookalike crtica (banka-rs.com)", () => {
    expect(istiDomenMejla("odgovor@erste-bank.rs", "nalog@erstebank.rs")).toBe(false);
  });

  it("ne poklapa se - potpuno drugi domen", () => {
    expect(istiDomenMejla("odgovor@drugabanka.rs", "nalog@erstebank.rs")).toBe(false);
  });

  it("vraća false za neispravnu adresu (bez @)", () => {
    expect(istiDomenMejla("nijeadresa", "nalog@erstebank.rs")).toBe(false);
  });
});

describe("upariOdgovorBanke", () => {
  it("tačno jedan kandidat - uparuje se", () => {
    const rezultat = upariOdgovorBanke([kandidat({ id: "n1" })], "banka@erstebank.rs");
    expect(rezultat).toEqual({ ishod: "upareno", nalogId: "n1" });
  });

  it("nula kandidata - nema uparivanja", () => {
    const rezultat = upariOdgovorBanke([], "banka@erstebank.rs");
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("dva kandidata (isti domen) - nema uparivanja, ne biramo nijedan", () => {
    const rezultat = upariOdgovorBanke(
      [kandidat({ id: "n1" }), kandidat({ id: "n2" })],
      "banka@erstebank.rs",
    );
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("domen se ne poklapa - nema uparivanja", () => {
    const rezultat = upariOdgovorBanke([kandidat({ id: "n1" })], "banka@drugabanka.rs");
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("domen lookalike (banka.rs.evil.com) - nema uparivanja", () => {
    const rezultat = upariOdgovorBanke([kandidat({ id: "n1" })], "banka@erstebank.rs.evil.com");
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("kandidat sa već upisanim kursom (fxKurs != null) se ne računa", () => {
    const rezultat = upariOdgovorBanke([kandidat({ id: "n1", fxKurs: 117.5 })], "banka@erstebank.rs");
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("dinarski priliv (fxProdatoAmount == null) se ne računa", () => {
    const rezultat = upariOdgovorBanke([kandidat({ id: "n1", fxProdatoAmount: null })], "banka@erstebank.rs");
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("kind zahtev_dodatni_dokument se ne računa", () => {
    const rezultat = upariOdgovorBanke(
      [kandidat({ id: "n1", kind: "zahtev_dodatni_dokument" })],
      "banka@erstebank.rs",
    );
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("status ceka_odobrenje (još nije poslato banci) se ne računa", () => {
    const rezultat = upariOdgovorBanke([kandidat({ id: "n1", status: "ceka_odobrenje" })], "banka@erstebank.rs");
    expect(rezultat.ishod).toBe("neupareno");
  });

  it("status poslato_automatski takođe važi kao kandidat", () => {
    const rezultat = upariOdgovorBanke(
      [kandidat({ id: "n1", status: "poslato_automatski" })],
      "banka@erstebank.rs",
    );
    expect(rezultat).toEqual({ ishod: "upareno", nalogId: "n1" });
  });

  it("replay - isti ulaz daje isti (determinističan) rezultat", () => {
    const kandidati = [kandidat({ id: "n1" })];
    const prvi = upariOdgovorBanke(kandidati, "banka@erstebank.rs");
    const drugi = upariOdgovorBanke(kandidati, "banka@erstebank.rs");
    expect(drugi).toEqual(prvi);
  });
});

describe("dogadjajBankaOdgovorila / pronadjiBankaOdgovorilaAt", () => {
  it("upisuje i pronalazi događaj sa referencom na mejl odgovora", () => {
    const sada = new Date("2026-03-01T10:00:00.000Z");
    const dogadjaj = dogadjajBankaOdgovorila(sada, "mejl-123", { kurs: null, dinari: null });
    expect(dogadjaj).toEqual({
      label: "Banka odgovorila",
      at: sada.toISOString(),
      mejlOdgovoraId: "mejl-123",
      procitaniKurs: null,
      procitanoDinari: null,
    });
    expect(pronadjiBankaOdgovorilaAt([dogadjaj])).toBe(sada.toISOString());
  });

  it("upisuje pročitane vrednosti kursa/dinara kad su poznate", () => {
    const sada = new Date("2026-03-01T10:00:00.000Z");
    const dogadjaj = dogadjajBankaOdgovorila(sada, "mejl-123", { kurs: 117.2, dinari: 28128000 });
    expect(dogadjaj.procitaniKurs).toBe(117.2);
    expect(dogadjaj.procitanoDinari).toBe(28128000);
  });

  it("vraća null kad događaj ne postoji u istoriji", () => {
    expect(pronadjiBankaOdgovorilaAt([{ label: "Mejl stigao", at: "2026-01-01T00:00:00.000Z" }])).toBeNull();
  });

  it("vraća null za null istoriju", () => {
    expect(pronadjiBankaOdgovorilaAt(null)).toBeNull();
  });
});
