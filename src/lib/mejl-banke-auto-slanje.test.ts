// Mejlovi banke, Korak 6c ("automatska obrada (srž)") - čisti testovi, bez baze.
import { describe, expect, it } from "vitest";
import { efektivnoAutoSendKlijenta } from "./mejl-banke-podesavanja";
import {
  adreseSePoklapaju,
  dopuniStaSamUradioAutomatski,
  izgradiIstorijuAutomatski,
  izracunajFxProdajuAutomatski,
  jedinstvenaAdresaIzTeksta,
  procenatProdaje,
  proveriUsloveAutoSlanja,
  spisakPrilogaTekst,
} from "./mejl-banke-auto-slanje";

describe("jedinstvenaAdresaIzTeksta", () => {
  it("vraća jedinu adresu kad je tačno jedna", () => {
    expect(jedinstvenaAdresaIzTeksta("obavestenja@erstebank.rs")).toBe("obavestenja@erstebank.rs");
  });

  it("vraća null kad nema adrese", () => {
    expect(jedinstvenaAdresaIzTeksta("nema ovde ničega")).toBeNull();
  });

  it("vraća null za dve odvojene adrese (zarez)", () => {
    expect(jedinstvenaAdresaIzTeksta("a@erstebank.rs, b@erstebank.rs")).toBeNull();
  });

  it("vraća null kad prikazno ime samo liči na adresu (lažiranje)", () => {
    expect(jedinstvenaAdresaIzTeksta("prava@erstebank.rs <lazna@zlo.rs>")).toBeNull();
  });
});

describe("adreseSePoklapaju (zadatak tačka A4)", () => {
  it("poklapa se - ista adresa", () => {
    expect(adreseSePoklapaju("obavestenja@erstebank.rs", "obavestenja@erstebank.rs")).toBe(true);
  });

  it("poklapa se - isti domen, druga mailbox adresa (legitiman slučaj 'Kome vraćam')", () => {
    expect(adreseSePoklapaju("devizni.dokumenta@erstebank.rs", "obavestenja@erstebank.rs")).toBe(true);
  });

  it("poklapa se bez obzira na velika/mala slova", () => {
    expect(adreseSePoklapaju("Obavestenja@ErsteBank.rs", "obavestenja@erstebank.rs")).toBe(true);
  });

  it("odbija subdomen-trik (erstebank.rs.evil.com)", () => {
    expect(adreseSePoklapaju("devizni@erstebank.rs.evil.com", "obavestenja@erstebank.rs")).toBe(false);
  });

  it("odbija ubačenu crticu (erste-bank.rs)", () => {
    expect(adreseSePoklapaju("devizni@erste-bank.rs", "obavestenja@erstebank.rs")).toBe(false);
  });

  it("odbija punycode/IDN lažnjak (različit string od pravog domena)", () => {
    expect(adreseSePoklapaju("devizni@xn--erstebank-ids.rs", "obavestenja@erstebank.rs")).toBe(false);
  });

  it("odbija kad replyTo ima višestruke adrese, iako jedna ima tačan domen", () => {
    expect(adreseSePoklapaju("devizni@erstebank.rs, hakovano@zlo.rs", "obavestenja@erstebank.rs")).toBe(false);
  });

  it("odbija kad replyTo nema nijednu adresu", () => {
    expect(adreseSePoklapaju("", "obavestenja@erstebank.rs")).toBe(false);
  });
});

const OSNOVNI_ULAZ = {
  amount: 120000,
  currency: "EUR",
  invoiceId: "inv_1",
  replyTo: "obavestenja@erstebank.rs",
  senderEmail: "obavestenja@erstebank.rs",
};

describe("proveriUsloveAutoSlanja (zadatak tačka A, uslovi 2-4)", () => {
  it("prolazi kad su svi uslovi ispunjeni", () => {
    expect(proveriUsloveAutoSlanja(OSNOVNI_ULAZ)).toEqual({ ok: true });
  });

  it("blokira kad iznos nije prepoznat", () => {
    const rez = proveriUsloveAutoSlanja({ ...OSNOVNI_ULAZ, amount: null });
    expect(rez.ok).toBe(false);
    expect(!rez.ok && rez.razlog).toMatch(/iznos ili valuta/);
  });

  it("blokira kad valuta nije prepoznata", () => {
    const rez = proveriUsloveAutoSlanja({ ...OSNOVNI_ULAZ, currency: null });
    expect(rez.ok).toBe(false);
  });

  it("blokira kad faktura nije povezana (invoiceId null)", () => {
    const rez = proveriUsloveAutoSlanja({ ...OSNOVNI_ULAZ, invoiceId: null });
    expect(rez.ok).toBe(false);
    expect(!rez.ok && rez.razlog).toMatch(/nije povezan sa fakturom/);
  });

  it("blokira kad se adresa za odgovor razlikuje od pošiljaoca (lookalike domen)", () => {
    const rez = proveriUsloveAutoSlanja({ ...OSNOVNI_ULAZ, replyTo: "devizni@erste-bank.rs" });
    expect(rez.ok).toBe(false);
    expect(!rez.ok && rez.razlog).toMatch(/adresa za odgovor se razlikuje/);
  });

  it("blokira kad replyTo ima višestruke adrese", () => {
    const rez = proveriUsloveAutoSlanja({ ...OSNOVNI_ULAZ, replyTo: "a@erstebank.rs, b@erstebank.rs" });
    expect(rez.ok).toBe(false);
  });
});

describe("efektivnoAutoSendKlijenta - kombinacije relevantne za 6c", () => {
  it("klijent 'auto' je izuzetak uz opšte 'ask' (efektivno uključeno)", () => {
    expect(efektivnoAutoSendKlijenta("ask", "auto")).toBe(true);
  });

  it("klijent 'ask' je izuzetak uz opšte 'auto' (efektivno isključeno)", () => {
    expect(efektivnoAutoSendKlijenta("auto", "ask")).toBe(false);
  });

  it("klijent 'nasledi' prati opšte 'auto'", () => {
    expect(efektivnoAutoSendKlijenta("auto", "nasledi")).toBe(true);
  });

  it("klijent 'nasledi' prati opšte 'ask'", () => {
    expect(efektivnoAutoSendKlijenta("ask", "nasledi")).toBe(false);
  });
});

describe("izracunajFxProdajuAutomatski (zadatak tačka C)", () => {
  it("dinarski priliv nikad nema prodaju, bez obzira na fxMode", () => {
    expect(izracunajFxProdajuAutomatski("prodaj_sve", null, 100000, "RSD")).toBeNull();
  });

  it("proknjizi - bez prodaje", () => {
    expect(izracunajFxProdajuAutomatski("proknjizi", null, 120000, "EUR")).toBeNull();
  });

  it("prodaj_sve - ceo iznos", () => {
    expect(izracunajFxProdajuAutomatski("prodaj_sve", null, 120000, "EUR")).toBe(120000);
  });

  it("prodaj_deo - procenat od iznosa, zaokruženo", () => {
    expect(izracunajFxProdajuAutomatski("prodaj_deo", 50, 120001, "EUR")).toBe(60001);
  });
});

describe("izgradiIstorijuAutomatski", () => {
  it("vraća tačno 3 stavke, poslednja je 'Poslato automatski'", () => {
    const receivedAt = new Date("2026-12-01T10:00:00.000Z");
    const sada = new Date("2026-12-01T10:05:00.000Z");
    const istorija = izgradiIstorijuAutomatski({ receivedAt, sada, uzrok: "opste" });
    expect(istorija).toHaveLength(3);
    expect(istorija[2].label).toBe("Poslato automatski");
    expect(istorija[2].at).toBe(sada.toISOString());
    expect(istorija[0].at).toBe(receivedAt.toISOString());
  });

  it("Korak 6d: uzrok se beleži SAMO na poslednjoj stavci", () => {
    const receivedAt = new Date("2026-12-01T10:00:00.000Z");
    const sada = new Date("2026-12-01T10:05:00.000Z");
    const istorija = izgradiIstorijuAutomatski({ receivedAt, sada, uzrok: "izuzetak" });
    expect(istorija[2].uzrok).toBe("izuzetak");
    expect(istorija[0].uzrok).toBeUndefined();
    expect(istorija[1].uzrok).toBeUndefined();
  });
});

describe("spisakPrilogaTekst (Korak 6d)", () => {
  it("dinarski (faktura + raspored) - dve stavke spojene sa 'i'", () => {
    expect(spisakPrilogaTekst({ invoiceNumber: "25/26-09", fxProdatoAmount: null })).toBe("fakturu i raspored priliva");
  });

  it("devizni sa prodajom (faktura + raspored + prodaja) - tri stavke, zarez pa 'i'", () => {
    expect(spisakPrilogaTekst({ invoiceNumber: "25/26-12", fxProdatoAmount: 120_000 })).toBe(
      "fakturu, raspored priliva i nalog za prodaju deviza",
    );
  });
});

describe("dopuniStaSamUradioAutomatski (Korak 6d)", () => {
  const postojece = ["Pročitao sam mejl: ...", "Povezao sam uplatu sa fakturom 25/26-09 (Studio Nova d.o.o.)."];

  it("dinarski priliv - dve rečenice, BEZ 'poslao sam sve banci' (kao Mb10)", () => {
    const stavke = dopuniStaSamUradioAutomatski({
      postojece,
      jeDinarski: true,
      invoiceNumber: "25/26-09",
      fxProdatoAmount: null,
      fxMode: "proknjizi",
      fxProcenat: null,
    });
    expect(stavke).toEqual([
      ...postojece,
      "Prodaja deviza nije potrebna, jer je priliv u dinarima.",
      "Ceo iznos knjižim u dinarima i označavam fakturu kao plaćenu.",
    ]);
  });

  it("devizni, prodaj_sve (ceo priliv) - NE tvrdi da je prodaja izvršena, bez kursa", () => {
    const stavke = dopuniStaSamUradioAutomatski({
      postojece,
      jeDinarski: false,
      invoiceNumber: "25/26-12",
      fxProdatoAmount: 120_000,
      fxMode: "prodaj_sve",
      fxProcenat: 100,
    });
    expect(stavke.slice(postojece.length)).toEqual([
      "Pripremio sam fakturu, raspored priliva i nalog za prodaju deviza.",
      "Poslao sam sve banci na adresu iz mejla.",
      "Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs.",
    ]);
  });

  it("devizni, prodaj_deo (40%) - koristi procenat u rečenici", () => {
    const stavke = dopuniStaSamUradioAutomatski({
      postojece: [],
      jeDinarski: false,
      invoiceNumber: "25/26-12",
      fxProdatoAmount: 48_000,
      fxMode: "prodaj_deo",
      fxProcenat: 40,
    });
    expect(stavke).toEqual([
      "Pripremio sam fakturu, raspored priliva i nalog za prodaju deviza.",
      "Poslao sam sve banci na adresu iz mejla.",
      "Poslao sam banci nalog da proda 40% priliva. Dinare upisujem kad banka javi kurs.",
    ]);
  });

  it("devizni, proknjizi (bez prodaje) - priliv ostaje na deviznom računu, faktura plaćena", () => {
    const stavke = dopuniStaSamUradioAutomatski({
      postojece: [],
      jeDinarski: false,
      invoiceNumber: "25/26-12",
      fxProdatoAmount: null,
      fxMode: "proknjizi",
      fxProcenat: null,
    });
    expect(stavke).toEqual([
      "Pripremio sam fakturu i raspored priliva.",
      "Poslao sam sve banci na adresu iz mejla.",
      "Priliv ostaje na deviznom računu, prodaju ne radim jer je tako podešeno.",
      "Faktura 25/26-12 je označena kao plaćena.",
    ]);
  });
});

describe("procenatProdaje", () => {
  it("null kad nije prodato ništa", () => {
    expect(procenatProdaje(100000, null)).toBeNull();
  });

  it("procenat prodatog dela", () => {
    expect(procenatProdaje(100000, 50000)).toBe(50);
  });
});
