// OPCIONI test sa PRAVIM pozivom Anthropic API-ja (zadatak, Korak 10e-2) - NE pokreće se u običnom
// "npm test" (ne postoji proces.env.RUN_REAL_CITANJE_TEST), samo kad se eksplicitno uključi:
//
//   RUN_REAL_CITANJE_TEST=1 npx vitest run src/lib/resenje-citanje.real.test.ts
//
// Koristi IZMIŠLJEN sintetički PDF (generisan ovde, isti puppeteer-core kao izvoz Knjige prihoda,
// src/lib/pdf.ts) sa izmišljenim brojevima - NIKAD pravo rešenje. Trošak jednog poziva (pri pisanju ovog
// testa, model claude-sonnet-5-5): videti izveštaj Koraka 10e-2.
//
// Oblik "uplatnice" (popravka pre 10e-3) - model poziva na broj (97) je u SVOJOJ ZASEBNOJ koloni,
// odvojeno od poziva, kao na stvarnim uplatnicama (ne u istom tekstu kao poziv). Račun/poziv su STVARNE
// (ispravne) vrednosti sa jedne uplatnice, provереne direktno kroz validirajRacunPrimaoca/
// validirajPozivNaBroj pre pisanja ovog testa - PIB/godina/iznosi su i dalje izmišljeni.
import { describe, expect, it } from "vitest";
import { renderujIzvozUPdf } from "./pdf";
import { procitajResenje } from "./resenje-citanje";

const SINTETICKI_HTML = `
<!doctype html>
<html>
  <body style="font-family: sans-serif; font-size: 13px;">
    <h2>REŠENJE</h2>
    <p>o visini akontacije poreza na prihod od samostalne delatnosti i doprinosa za obavezno socijalno
    osiguranje za 2031. godinu</p>
    <p>PIB: 999999999</p>
    <table border="1" cellpadding="6">
      <tr><th>Vrsta obaveze</th><th>Mesečni iznos</th><th>Račun primaoca</th><th>Model</th><th>Poziv na broj</th></tr>
      <tr><td>Porez na prihod od samostalne delatnosti</td><td>7.777,00</td><td>840-711122843-32</td><td>97</td><td>2322690000007108682</td></tr>
      <tr><td>PIO za radni staž</td><td>8.888,00</td><td>840-711122843-32</td><td>97</td><td>2322690000007108682</td></tr>
      <tr><td>Zdravstveno osiguranje</td><td>3.333,00</td><td>840-711122843-32</td><td>97</td><td>2322690000007108682</td></tr>
      <tr><td>Osiguranje za slučaj nezaposlenosti</td><td>444,00</td><td>840-711122843-32</td><td>97</td><td>2322690000007108682</td></tr>
    </table>
  </body>
</html>
`;

describe.skipIf(!process.env.RUN_REAL_CITANJE_TEST)("procitajResenje (pravi API poziv)", () => {
  it("čita sintetički PDF (oblik uplatnice, model u zasebnoj koloni) i spaja model+poziv kao ručni unos", async () => {
    const pdf = await renderujIzvozUPdf(SINTETICKI_HTML);

    const rezultat = await procitajResenje(pdf, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;

    expect(rezultat.rezultat.godina).toBe(2031);
    expect(rezultat.rezultat.pib).toBe("999999999");
    expect(rezultat.rezultat.stavke.porez.mesecniIznosPara).toBe(777700);
    expect(rezultat.rezultat.stavke.pio.mesecniIznosPara).toBe(888800);
    expect(rezultat.rezultat.stavke.zdravstveno.mesecniIznosPara).toBe(333300);
    expect(rezultat.rezultat.stavke.nezaposlenost.mesecniIznosPara).toBe(44400);

    for (const stavka of Object.values(rezultat.rezultat.stavke)) {
      expect(stavka.racunPrimaoca).toBe("84071112284332");
      // Model (97, zasebna kolona) MORA da se spoji sa pozivom, isti oblik kao ručni unos.
      expect(stavka.pozivNaBroj).toBe("97 2322690000007108682");
      expect(stavka.trebaRucnuProveru).toBe(false);
    }
  }, 65_000);
});
