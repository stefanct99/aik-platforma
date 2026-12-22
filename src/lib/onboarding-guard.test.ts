import { describe, expect, it } from "vitest";
import {
  trebaPreusmeravanjeNaOnboarding,
  trebaPreusmeravanjeNaPocetnu,
  trebaPreusmeravanjeNaPrviUlaz,
  trebaPreusmeravanjeNaPocetnuIzPrvogUlaza,
  jeDozvoljenaRutaBezPrvogUlaza,
} from "./onboarding-guard";

describe("trebaPreusmeravanjeNaOnboarding", () => {
  it("preusmerava kad onboarding nije završen", () => {
    expect(trebaPreusmeravanjeNaOnboarding(null)).toBe(true);
    expect(trebaPreusmeravanjeNaOnboarding(undefined)).toBe(true);
  });

  it("ne preusmerava kad je onboarding završen", () => {
    expect(trebaPreusmeravanjeNaOnboarding(new Date())).toBe(false);
  });
});

describe("trebaPreusmeravanjeNaPocetnu", () => {
  it("preusmerava na početnu kad je onboarding već završen", () => {
    expect(trebaPreusmeravanjeNaPocetnu(new Date())).toBe(true);
  });

  it("ne preusmerava kad onboarding nije završen", () => {
    expect(trebaPreusmeravanjeNaPocetnu(null)).toBe(false);
    expect(trebaPreusmeravanjeNaPocetnu(undefined)).toBe(false);
  });
});

describe("trebaPreusmeravanjeNaPrviUlaz", () => {
  it("preusmerava kad 'Prvi ulaz' nije završen", () => {
    expect(trebaPreusmeravanjeNaPrviUlaz(null)).toBe(true);
    expect(trebaPreusmeravanjeNaPrviUlaz(undefined)).toBe(true);
  });

  it("ne preusmerava kad je 'Prvi ulaz' završen", () => {
    expect(trebaPreusmeravanjeNaPrviUlaz(new Date())).toBe(false);
  });
});

describe("trebaPreusmeravanjeNaPocetnuIzPrvogUlaza", () => {
  it("preusmerava na početnu kad je 'Prvi ulaz' već završen", () => {
    expect(trebaPreusmeravanjeNaPocetnuIzPrvogUlaza(new Date())).toBe(true);
  });

  it("ne preusmerava dok 'Prvi ulaz' nije završen", () => {
    expect(trebaPreusmeravanjeNaPocetnuIzPrvogUlaza(null)).toBe(false);
    expect(trebaPreusmeravanjeNaPocetnuIzPrvogUlaza(undefined)).toBe(false);
  });
});

describe("jeDozvoljenaRutaBezPrvogUlaza", () => {
  it("dozvoljava /prvi-ulaz, /porez i /mejlovi-banke (i njihove podrute)", () => {
    expect(jeDozvoljenaRutaBezPrvogUlaza("/prvi-ulaz")).toBe(true);
    expect(jeDozvoljenaRutaBezPrvogUlaza("/prvi-ulaz/pocetak")).toBe(true);
    expect(jeDozvoljenaRutaBezPrvogUlaza("/porez")).toBe(true);
    expect(jeDozvoljenaRutaBezPrvogUlaza("/porez/dodaj-resenje")).toBe(true);
    expect(jeDozvoljenaRutaBezPrvogUlaza("/mejlovi-banke")).toBe(true);
    expect(jeDozvoljenaRutaBezPrvogUlaza("/mejlovi-banke/podesavanja")).toBe(true);
  });

  it("ne dozvoljava ostale rute", () => {
    expect(jeDozvoljenaRutaBezPrvogUlaza("/pocetna")).toBe(false);
    expect(jeDozvoljenaRutaBezPrvogUlaza("/fakture")).toBe(false);
    expect(jeDozvoljenaRutaBezPrvogUlaza("")).toBe(false);
  });
});
