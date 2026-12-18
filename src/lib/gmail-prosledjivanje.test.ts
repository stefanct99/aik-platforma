import { describe, expect, it } from "vitest";
import {
  GMAIL_PROSLEDJIVANJE_POSILJALAC,
  izvuciGmailPotvrdniKod,
  jeGmailProsledjivanjeMejl,
  jeIstekaoGmailKod,
} from "./gmail-prosledjivanje";

describe("jeGmailProsledjivanjeMejl (Korak 9j)", () => {
  it("tačna adresa, bez prikazanog imena - prepoznato", () => {
    expect(jeGmailProsledjivanjeMejl({ from: GMAIL_PROSLEDJIVANJE_POSILJALAC })).toBe(true);
  });

  it("tačna adresa, SA prikazanim imenom ('Gmail Team <...>') - prepoznato", () => {
    expect(jeGmailProsledjivanjeMejl({ from: `Gmail Team <${GMAIL_PROSLEDJIVANJE_POSILJALAC}>` })).toBe(true);
  });

  it("velika/mala slova se ne razlikuju", () => {
    expect(jeGmailProsledjivanjeMejl({ from: GMAIL_PROSLEDJIVANJE_POSILJALAC.toUpperCase() })).toBe(true);
  });

  it("lookalike domen (ne tačna adresa) - NIJE prepoznato", () => {
    expect(jeGmailProsledjivanjeMejl({ from: "forwarding-noreply@google.com.evil.com" })).toBe(false);
  });

  it("drugi Google pošiljalac (nije baš ovaj) - NIJE prepoznato", () => {
    expect(jeGmailProsledjivanjeMejl({ from: "no-reply@accounts.google.com" })).toBe(false);
  });

  it("obična banka - NIJE prepoznato", () => {
    expect(jeGmailProsledjivanjeMejl({ from: "Erste Bank <obavestenja@erstebank.rs>" })).toBe(false);
  });
});

describe("izvuciGmailPotvrdniKod (Korak 9j - tolerantno, bilo koja dužina 4-10 cifara)", () => {
  it("6 cifara (mokap Mb34: '481592')", () => {
    expect(izvuciGmailPotvrdniKod("Upiši potvrdni kod: 481592 da potvrdiš adresu.")).toBe("481592");
  });

  it("8 cifara (stvaran primer iz arhive: 'Confirmation code: 99427480')", () => {
    expect(
      izvuciGmailPotvrdniKod(
        "neko@primer.rs has requested to automatically forward mail. Confirmation code: 99427480",
      ),
    ).toBe("99427480");
  });

  it("srpska reč 'kod' (ne samo engleska 'code')", () => {
    expect(izvuciGmailPotvrdniKod("Tvoj kod je 123456.")).toBe("123456");
  });

  it("kod se ponavlja kasnije u istom telu (fallback rečenica) - uzima se prvi pogodak, ista vrednost", () => {
    const telo =
      "Confirmation code: 99427480. If you aren't able to access the link, you can send the confirmation code 99427480 to neko@primer.rs.";
    expect(izvuciGmailPotvrdniKod(telo)).toBe("99427480");
  });

  it("nema nijedan broj posle 'code'/'kod' - null (mejl bez koda)", () => {
    expect(izvuciGmailPotvrdniKod("Nema nijedan broj u ovoj poruci.")).toBeNull();
  });

  it("broj postoji, ali NE posle reči code/kod - null (ne pogađa slučajan broj)", () => {
    expect(izvuciGmailPotvrdniKod("Ovo je telo sa brojem 123456 negde usred rečenice.")).toBeNull();
  });

  it("prazno/nedostaje telo - null", () => {
    expect(izvuciGmailPotvrdniKod(undefined)).toBeNull();
    expect(izvuciGmailPotvrdniKod("")).toBeNull();
  });
});

describe("jeIstekaoGmailKod (Korak 9j - rok 48h)", () => {
  it("taman primljen - nije istekao", () => {
    const sada = new Date("2026-01-01T12:00:00Z");
    expect(jeIstekaoGmailKod(sada, sada)).toBe(false);
  });

  it("47h59m posle - još uvek nije istekao", () => {
    const primljeno = new Date("2026-01-01T00:00:00Z");
    const sada = new Date("2026-01-02T23:59:00Z");
    expect(jeIstekaoGmailKod(primljeno, sada)).toBe(false);
  });

  it("tačno 48h posle - već istekao (granica je uključena)", () => {
    const primljeno = new Date("2026-01-01T00:00:00Z");
    const sada = new Date("2026-01-03T00:00:00Z");
    expect(jeIstekaoGmailKod(primljeno, sada)).toBe(true);
  });

  it("49h posle - istekao", () => {
    const primljeno = new Date("2026-01-01T00:00:00Z");
    const sada = new Date("2026-01-03T01:00:00Z");
    expect(jeIstekaoGmailKod(primljeno, sada)).toBe(true);
  });
});
