import { describe, expect, it } from "vitest";
import {
  composeInboundAddress,
  generateInboundCode,
  izvuciMejlAdresu,
  rasclaniInboundAdresu,
  slugifyBusinessName,
} from "./inbound-mail";

describe("slugifyBusinessName", () => {
  it("transliteruje srpsku latinicu i uklanja razmake/znakove", () => {
    expect(slugifyBusinessName("Stephortless PR")).toBe("stephortlesspr");
    expect(slugifyBusinessName("Đurđević Šoštarić d.o.o.")).toBe("djurdjevicsostaricdoo");
  });

  it("nikad ne vraća prazan string", () => {
    expect(slugifyBusinessName("!!!")).toBe("firma");
    expect(slugifyBusinessName("")).toBe("firma");
  });
});

describe("generateInboundCode", () => {
  it("vraća kod tražene dužine, samo mala slova i cifre", () => {
    const kod = generateInboundCode(4);
    expect(kod).toHaveLength(4);
    expect(kod).toMatch(/^[a-z0-9]{4}$/);
  });
});

describe("composeInboundAddress", () => {
  it("spaja slug, kod i domen", () => {
    expect(composeInboundAddress("stephortless", "4k7q")).toBe(
      "stephortless-4k7q@prijem.tvojaiknjigovodja.rs",
    );
  });
});

describe("rasclaniInboundAdresu (Korak 10e-9)", () => {
  it("rastavlja slug i kod na poslednjoj crtici", () => {
    expect(rasclaniInboundAdresu("stephortless-4k7q@prijem.tvojaiknjigovodja.rs")).toEqual({
      slug: "stephortless",
      code: "4k7q",
    });
  });

  it("slug sa SOPSTVENIM crticama - kod je i dalje SAMO poslednji deo", () => {
    expect(rasclaniInboundAdresu("moja-firma-doo-4k7q@prijem.tvojaiknjigovodja.rs")).toEqual({
      slug: "moja-firma-doo",
      code: "4k7q",
    });
  });

  it("bez razlike velikih/malih slova (domen i lokalni deo)", () => {
    expect(rasclaniInboundAdresu("Stephortless-4K7Q@PRIJEM.tvojaiknjigovodja.rs")).toEqual({
      slug: "stephortless",
      code: "4k7q",
    });
  });

  it("pogrešan domen - null", () => {
    expect(rasclaniInboundAdresu("stephortless-4k7q@primer.rs")).toBeNull();
  });

  it("bez crtice u lokalnom delu (nema kako da se razdvoji) - null", () => {
    expect(rasclaniInboundAdresu("stephortless@prijem.tvojaiknjigovodja.rs")).toBeNull();
  });

  it("bez @ - null", () => {
    expect(rasclaniInboundAdresu("nije-mejl-adresa")).toBeNull();
  });

  it("crtica na samom početku ili kraju lokalnog dela (prazan slug/kod) - null", () => {
    expect(rasclaniInboundAdresu("-4k7q@prijem.tvojaiknjigovodja.rs")).toBeNull();
    expect(rasclaniInboundAdresu("stephortless-@prijem.tvojaiknjigovodja.rs")).toBeNull();
  });
});

describe("izvuciMejlAdresu (Korak 10e-9)", () => {
  it("izvlači adresu iz oblika 'Ime <adresa>'", () => {
    expect(izvuciMejlAdresu("Stefan Milošević <stefan@primer.rs>")).toBe("stefan@primer.rs");
  });

  it("gola adresa ostaje nepromenjena (samo trim)", () => {
    expect(izvuciMejlAdresu("  stefan@primer.rs  ")).toBe("stefan@primer.rs");
  });
});
