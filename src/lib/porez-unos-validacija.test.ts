// Validacija ručnog unosa (Korak 10e-12) - IZVUČENO iz /porez/unos/actions.ts, prvi put direktno
// jedinično testirano (akcija sama ranije nije imala test - tanak omotač, testirano E2E; ova logika je
// sada deljena i sa "Primeni nove iznose", PorNov, pa zaslužuje sopstveni test).
import { describe, expect, it } from "vitest";
import { imePoljaPoziva, imePoljaRacuna, validirajUnosIznosa } from "./porez-unos-validacija";

// Isti brojevi kao e2e/porez-podeseno.spec.ts (POTPUN_PREGLED) - stvarno važeći račun/poziv (MOD 97).
const VREDNE_VREDNOSTI: Record<string, string> = {
  porez: "4950,00",
  pio: "12311,28",
  zdravstveno: "5283,59",
  nezaposlenost: "384,73",
  porez_racun: "84071112284332",
  porez_poziv: "97 2322690000007108682",
  pio_racun: "",
  pio_poziv: "",
  zdravstveno_racun: "",
  zdravstveno_poziv: "",
  nezaposlenost_racun: "",
  nezaposlenost_poziv: "",
};

describe("validirajUnosIznosa", () => {
  it("važeće vrednosti - vraća iznose u para i kontakt (prazno polje = null)", () => {
    const rezultat = validirajUnosIznosa(VREDNE_VREDNOSTI);
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.iznosi).toEqual({ porez: 495_000, pio: 1_231_128, zdravstveno: 528_359, nezaposlenost: 38_473 });
    expect(rezultat.kontakt.porez).toEqual({ racun: "84071112284332", poziv: "97 2322690000007108682" });
    expect(rezultat.kontakt.pio).toEqual({ racun: null, poziv: null });
  });

  it("nevažeći iznos (nije broj) vraća grešku za TU stavku, ostale prolaze", () => {
    const rezultat = validirajUnosIznosa({ ...VREDNE_VREDNOSTI, porez: "abv" });
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.greske.porez).toBe("Iznos mora biti broj veći od 0.");
    expect(rezultat.greske.pio).toBeUndefined();
  });

  it("nevažeći račun primaoca (pogrešna kontrolna cifra) vraća grešku na polju '<vrsta>_racun'", () => {
    const rezultat = validirajUnosIznosa({ ...VREDNE_VREDNOSTI, porez_racun: "84071112284399" });
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.greske[imePoljaRacuna("porez")]).toBe("Kontrolni broj računa nije ispravan. Proveri broj računa.");
  });

  it("nevažeći poziv na broj (model 97, pogrešna kontrola) vraća grešku na polju '<vrsta>_poziv'", () => {
    const rezultat = validirajUnosIznosa({ ...VREDNE_VREDNOSTI, porez_poziv: "97 1111111111111111" });
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.greske[imePoljaPoziva("porez")]).toBeDefined();
  });

  it("nedostajuće polje (undefined) se tretira kao prazno - iznos i dalje obavezan", () => {
    const bezRacuna = { ...VREDNE_VREDNOSTI };
    delete bezRacuna.porez_racun;
    const rezultat = validirajUnosIznosa(bezRacuna);
    expect(rezultat.ok).toBe(true);
  });
});
