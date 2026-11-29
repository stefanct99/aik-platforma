import { describe, expect, it } from "vitest";
import { napraviIpsQrPayload } from "./porez-ips-qr";

// Izmišljeni test podaci (zadatak): račun sa POZNATIM ISPRAVNIM kontrolnim brojem (isti primer kao u
// racun-primaoca.ts/NBS uputstvu - 310-1234567891211-86, već 18 cifara, dopuna je no-op) i izmišljen
// poziv na broj.
const RACUN_18 = "310123456789121186"; // 310-1234567891211-86 (cifre, kao što se čuva u bazi)
const POZIV = "97 12-345";

describe("napraviIpsQrPayload", () => {
  it("pravi ispravan payload (sva polja, tačan redosled, RO samo cifre, I sa zarezom bez hiljadarske tačke)", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "porez",
      racun: RACUN_18,
      poziv: POZIV,
      iznosPara: 495_000, // 4.950,00 din
      godinaResenja: 2026,
    });
    expect(rezultat).toEqual({
      ok: true,
      payload:
        "K:PR|V:01|C:1|R:310123456789121186|N:Poreska uprava Republike Srbije|I:RSD4950,00|SF:253|S:Porez na paušalni prihod za 2026|RO:9712345",
    });
  });

  it("dopunjava kraći račun na 18 cifara (banka+kontrolne ostaju, sredina se dopunjava nulama)", () => {
    // Isti primer kao komentar u racun-primaoca.ts (NBS uputstvo): "165-55-74" -> 165000000000005574.
    const rezultat = napraviIpsQrPayload({
      vrsta: "pio",
      racun: "1655574",
      poziv: "123",
      iznosPara: 1_231_128,
      godinaResenja: 2025,
    });
    expect(rezultat.ok).toBe(true);
    expect(rezultat.ok && rezultat.payload).toContain("R:165000000000005574");
  });

  it("format iznosa: uvek dve decimale, bez hiljadarskog razdvajača, zarez kao decimalni separator", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "zdravstveno",
      racun: RACUN_18,
      poziv: POZIV,
      iznosPara: 123_456_789, // 1.234.567,89 din
      godinaResenja: 2026,
    });
    expect(rezultat.ok).toBe(true);
    expect(rezultat.ok && rezultat.payload).toContain("I:RSD1234567,89");
  });

  it("RO sadrži samo cifre (briše razmake i crtice iz modela i poziva na broj)", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "nezaposlenost",
      racun: RACUN_18,
      poziv: "97 2322690000007108682",
      iznosPara: 38_473,
      godinaResenja: 2026,
    });
    expect(rezultat.ok).toBe(true);
    expect(rezultat.ok && rezultat.payload).toContain("RO:972322690000007108682");
  });

  it("svrha uplate je po stavci i koristi godinu REŠENJA (ne godinu meseca plaćanja)", () => {
    const godina = 2026;
    const ocekivano: Record<string, string> = {
      porez: "Porez na paušalni prihod za 2026",
      pio: "Doprinos za PIO za 2026. godinu",
      zdravstveno: "Doprinos za ZDRO za 2026. godinu",
      nezaposlenost: "Doprinos za NEZ za 2026. godinu",
    };
    for (const vrsta of ["porez", "pio", "zdravstveno", "nezaposlenost"] as const) {
      const rezultat = napraviIpsQrPayload({
        vrsta,
        racun: RACUN_18,
        poziv: POZIV,
        iznosPara: 1000,
        godinaResenja: godina,
      });
      expect(rezultat.ok).toBe(true);
      expect(rezultat.ok && rezultat.payload).toContain(`S:${ocekivano[vrsta]}`);
    }
  });

  it("nema računa -> greška kao rezultat (ne izuzetak), bez payload-a", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "porez",
      racun: null,
      poziv: POZIV,
      iznosPara: 1000,
      godinaResenja: 2026,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Nema računa primaoca za ovu stavku." });
  });

  it("nema poziva na broj -> greška kao rezultat", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "porez",
      racun: RACUN_18,
      poziv: null,
      iznosPara: 1000,
      godinaResenja: 2026,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Nema poziva na broj za ovu stavku." });
  });

  it("prekratak/neispravan račun (manje od 5 cifara, ne može da se dopuni na 18) -> greška", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "porez",
      racun: "12",
      poziv: POZIV,
      iznosPara: 1000,
      godinaResenja: 2026,
    });
    expect(rezultat).toEqual({
      ok: false,
      razlog: "Račun primaoca nije ispravnog formata (očekuje se 18 cifara).",
    });
  });

  it("poziv na broj bez ijedne cifre -> greška", () => {
    const rezultat = napraviIpsQrPayload({
      vrsta: "porez",
      racun: RACUN_18,
      poziv: "---",
      iznosPara: 1000,
      godinaResenja: 2026,
    });
    expect(rezultat).toEqual({ ok: false, razlog: "Poziv na broj ne sadrži nijednu cifru." });
  });
});
