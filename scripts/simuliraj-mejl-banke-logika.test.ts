import { describe, expect, it } from "vitest";
import { parsirajMejlSimulatora, proveriLokalnoOkruzenje } from "./simuliraj-mejl-banke-logika";

describe("parsirajMejlSimulatora", () => {
  it("parsira pun primer sa Odgovor-na i prilozima", () => {
    const rezultat = parsirajMejlSimulatora(
      [
        "Od: Erste Bank <obavestenja@erstebank.rs>",
        "Odgovor-na: devizni.dokumenta@erstebank.rs",
        "Naslov: Priliv 500,00 EUR",
        "Prilog: avizo-primer.txt",
        "",
        "Poštovani,",
        "",
        "stigao je priliv.",
      ].join("\n"),
    );
    expect(rezultat).toEqual({
      ok: true,
      mejl: {
        od: "Erste Bank <obavestenja@erstebank.rs>",
        odgovorNa: "devizni.dokumenta@erstebank.rs",
        naslov: "Priliv 500,00 EUR",
        prilozi: ["avizo-primer.txt"],
        telo: "Poštovani,\n\nstigao je priliv.",
      },
    });
  });

  it("parsira minimalan primer bez Odgovor-na i bez priloga", () => {
    const rezultat = parsirajMejlSimulatora(["Od: banka@primer.rs", "Naslov: Test", "", "Telo mejla."].join("\n"));
    expect(rezultat).toEqual({
      ok: true,
      mejl: { od: "banka@primer.rs", odgovorNa: null, naslov: "Test", prilozi: [], telo: "Telo mejla." },
    });
  });

  it("prihvata više Prilog: linija", () => {
    const rezultat = parsirajMejlSimulatora(
      ["Od: banka@primer.rs", "Naslov: Test", "Prilog: a.pdf", "Prilog: b.txt", "", "Telo."].join("\n"),
    );
    expect(rezultat.ok).toBe(true);
    if (rezultat.ok) expect(rezultat.mejl.prilozi).toEqual(["a.pdf", "b.txt"]);
  });

  it("podržava CRLF (\\r\\n) završetke redova", () => {
    const rezultat = parsirajMejlSimulatora("Od: banka@primer.rs\r\nNaslov: Test\r\n\r\nTelo.");
    expect(rezultat.ok).toBe(true);
    if (rezultat.ok) expect(rezultat.mejl.telo).toBe("Telo.");
  });

  it("greška: nedostaje prazan red", () => {
    const rezultat = parsirajMejlSimulatora("Od: banka@primer.rs\nNaslov: Test\nTelo bez praznog reda.");
    expect(rezultat).toEqual({ ok: false, greska: "Nedostaje prazan red koji razdvaja zaglavlje od tela mejla." });
  });

  it("greška: nedostaje Od:", () => {
    const rezultat = parsirajMejlSimulatora(["Naslov: Test", "", "Telo."].join("\n"));
    expect(rezultat).toEqual({ ok: false, greska: 'Nedostaje obavezno zaglavlje "Od:".' });
  });

  it("greška: nedostaje Naslov:", () => {
    const rezultat = parsirajMejlSimulatora(["Od: banka@primer.rs", "", "Telo."].join("\n"));
    expect(rezultat).toEqual({ ok: false, greska: 'Nedostaje obavezno zaglavlje "Naslov:".' });
  });

  it("greška: prazno telo", () => {
    const rezultat = parsirajMejlSimulatora(["Od: banka@primer.rs", "Naslov: Test", "", "   "].join("\n"));
    expect(rezultat).toEqual({ ok: false, greska: "Telo mejla (posle praznog reda) je prazno." });
  });

  it("greška: nepoznato zaglavlje", () => {
    const rezultat = parsirajMejlSimulatora(["Kome: banka@primer.rs", "Naslov: Test", "", "Telo."].join("\n"));
    expect(rezultat.ok).toBe(false);
    if (!rezultat.ok) expect(rezultat.greska).toContain('Nepoznato zaglavlje "Kome:"');
  });

  it("greška: Od: se pojavljuje dvaput", () => {
    const rezultat = parsirajMejlSimulatora(
      ["Od: a@primer.rs", "Od: b@primer.rs", "Naslov: Test", "", "Telo."].join("\n"),
    );
    expect(rezultat).toEqual({ ok: false, greska: 'Zaglavlje "Od:" se pojavljuje više puta.' });
  });
});

describe("proveriLokalnoOkruzenje", () => {
  it("dozvoljava localhost van produkcije", () => {
    expect(proveriLokalnoOkruzenje({ nodeEnv: "development", databaseUrl: "postgresql://u:p@localhost:5432/db" })).toEqual({
      ok: true,
    });
  });

  it("dozvoljava 127.0.0.1", () => {
    expect(proveriLokalnoOkruzenje({ nodeEnv: undefined, databaseUrl: "postgresql://u:p@127.0.0.1:5432/db" })).toEqual(
      { ok: true },
    );
  });

  it("odbija NODE_ENV production", () => {
    const rezultat = proveriLokalnoOkruzenje({ nodeEnv: "production", databaseUrl: "postgresql://u:p@localhost/db" });
    expect(rezultat.ok).toBe(false);
  });

  it("odbija kad DATABASE_URL nije podešen", () => {
    const rezultat = proveriLokalnoOkruzenje({ nodeEnv: "development", databaseUrl: undefined });
    expect(rezultat.ok).toBe(false);
  });

  it("odbija udaljen host", () => {
    const rezultat = proveriLokalnoOkruzenje({
      nodeEnv: "development",
      databaseUrl: "postgresql://u:p@baza.primer.rs:5432/db",
    });
    expect(rezultat).toEqual({
      ok: false,
      razlog: 'Baza nije lokalna (host "baza.primer.rs") - ovaj alat radi SAMO prema localhost bazi.',
    });
  });

  it("odbija host koji samo IZGLEDA lokalan (localhost kao podniz)", () => {
    const rezultat = proveriLokalnoOkruzenje({
      nodeEnv: "development",
      databaseUrl: "postgresql://u:p@localhost.napadac.com:5432/db",
    });
    expect(rezultat.ok).toBe(false);
  });

  it("odbija neispravan DATABASE_URL", () => {
    const rezultat = proveriLokalnoOkruzenje({ nodeEnv: "development", databaseUrl: "nije-url" });
    expect(rezultat.ok).toBe(false);
  });
});
