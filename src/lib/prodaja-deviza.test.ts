// Korak 9i-2 ("Prodaj devize", Mb27-30) - testovi za prodaja-deviza.ts (čista logika, bez baze).
import { describe, expect, it } from "vitest";
import {
  jeIspravnaAdresa,
  maskirajIban,
  podrazumevaniNaslovZahteva,
  podrazumevanaPorukaZahteva,
  tekstPotvrdeProdaje,
  validirajProdajuDeviza,
} from "./prodaja-deviza";

describe("jeIspravnaAdresa", () => {
  it("prihvata adresu sa @", () => {
    expect(jeIspravnaAdresa("banka@primer.rs")).toBe(true);
  });

  it("odbija praznu/samo-razmak adresu", () => {
    expect(jeIspravnaAdresa("")).toBe(false);
    expect(jeIspravnaAdresa("   ")).toBe(false);
  });

  it("odbija tekst bez @", () => {
    expect(jeIspravnaAdresa("nije-mejl")).toBe(false);
  });
});

describe("validirajProdajuDeviza", () => {
  it("prolazi bez grešaka za ispravne vrednosti", () => {
    expect(validirajProdajuDeviza({ racunId: "racun-1", iznos: 50000, adresa: "banka@primer.rs" })).toEqual({});
  });

  it("javlja grešku kad račun nije izabran", () => {
    expect(validirajProdajuDeviza({ racunId: "", iznos: 50000, adresa: "banka@primer.rs" }).racun).toBe(
      "Izaberi devizni račun.",
    );
  });

  it("javlja grešku za nulu i negativan iznos (nema gornje granice - samostalna prodaja)", () => {
    expect(validirajProdajuDeviza({ racunId: "racun-1", iznos: 0, adresa: "banka@primer.rs" }).iznos).toMatch(
      /veći od nule/,
    );
    expect(validirajProdajuDeviza({ racunId: "racun-1", iznos: -100, adresa: "banka@primer.rs" }).iznos).toMatch(
      /veći od nule/,
    );
  });

  it("prihvata bilo koji pozitivan iznos, i veoma veliki (aplikacija ne vidi stanje računa)", () => {
    expect(validirajProdajuDeviza({ racunId: "racun-1", iznos: 999_999_999, adresa: "banka@primer.rs" }).iznos).toBeUndefined();
  });

  it("javlja grešku za neispravnu/praznu adresu", () => {
    expect(validirajProdajuDeviza({ racunId: "racun-1", iznos: 50000, adresa: "" }).adresa).toBe(
      "Upiši ispravnu adresu pre slanja.",
    );
    expect(validirajProdajuDeviza({ racunId: "racun-1", iznos: 50000, adresa: "nije-mejl" }).adresa).toBe(
      "Upiši ispravnu adresu pre slanja.",
    );
  });
});

describe("podrazumevaniNaslovZahteva/podrazumevanaPorukaZahteva", () => {
  it("naslov je fiksan tekst", () => {
    expect(podrazumevaniNaslovZahteva()).toBe("Zahtev za prodaju deviza");
  });

  it("poruka sadrži kratak tekst i potpis", () => {
    const poruka = podrazumevanaPorukaZahteva("Stefan Milošević");
    expect(poruka).toContain("u prilogu šaljem zahtev za prodaju deviza");
    expect(poruka).toContain("Stefan Milošević");
  });
});

describe("tekstPotvrdeProdaje", () => {
  it("sadrži iznos, valutu i napomenu o dinarima na tekući račun", () => {
    const tekst = tekstPotvrdeProdaje(250_000, "EUR");
    expect(tekst).toContain("2.500,00 EUR");
    expect(tekst).toContain("deviznog računa EUR");
    expect(tekst).toContain("tekući račun");
  });
});

describe("maskirajIban", () => {
  it("prikazuje samo poslednjih 6 cifara, u obliku 4+2 (kao u Mb27 okviru - '•••• 3456 78')", () => {
    expect(maskirajIban("RS35123456789012345678")).toBe("•••• 3456 78");
  });

  it("kratak ulaz (<=6 karaktera) prikazuje ceo, bez skraćivanja", () => {
    expect(maskirajIban("12345")).toBe("•••• 12345");
  });
});
