// AI čitanje rešenja (Korak 10e-2) - Anthropic SDK je MOCK-ovan (nema pravih API poziva, nema troška).
// Pravi API poziv (opciono, sintetički PDF) je u resenje-citanje.real.test.ts, NE ovde.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockCreate = vi.fn();

class FakeAPIConnectionTimeoutError extends Error {
  constructor(opts?: { message?: string }) {
    super(opts?.message ?? "timeout");
  }
}

vi.mock("@anthropic-ai/sdk", () => {
  class FakeAnthropic {
    messages = { create: mockCreate };
  }
  return { default: FakeAnthropic, APIConnectionTimeoutError: FakeAPIConnectionTimeoutError };
});

const { procitajResenje } = await import("./resenje-citanje");
const { APIConnectionTimeoutError } = await import("@anthropic-ai/sdk");

function odgovor(json: unknown, stopReason = "end_turn") {
  return { stop_reason: stopReason, content: [{ type: "text", text: JSON.stringify(json) }] };
}

const PRAZNA_STAVKA = { mesecniIznosTekst: null, racunPrimaoca: null, model: null, pozivNaBroj: null };
function sveStavke(stavka: unknown) {
  return { porez: stavka, pio: stavka, zdravstveno: stavka, nezaposlenost: stavka };
}

const PDF = Buffer.from("%PDF-1.7\nprobno rešenje\n");

beforeEach(() => {
  mockCreate.mockReset();
  delete process.env.ANTHROPIC_MODEL_RESENJE;
});
afterEach(() => {
  delete process.env.ANTHROPIC_MODEL_RESENJE;
});

describe("procitajResenje", () => {
  it("sve pročitano - sve vrednosti prolaze postojeću validaciju (isto kao ručni unos)", async () => {
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: sveStavke({
          mesecniIznosTekst: "4.950,00",
          racunPrimaoca: "310-1234567891211-86", // tačan primer iz NBS uputstva (racun-primaoca.ts)
          model: null, // bez zasebnog polja za model (uobičajen slučaj na rešenju, ne na uplatnici)
          pozivNaBroj: "1234567", // ne počinje sa 97, samo format se provera
        }),
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.rezultat.godina).toBe(2026);
    expect(rezultat.rezultat.pib).toBe("123456789");
    for (const stavka of Object.values(rezultat.rezultat.stavke)) {
      expect(stavka.mesecniIznosPara).toBe(495000);
      expect(stavka.racunPrimaoca).toBe("310123456789121186");
      expect(stavka.pozivNaBroj).toBe("1234567");
      expect(stavka.trebaRucnuProveru).toBe(false);
    }
    // Sve je pročitano iz PRVOG poziva - ponovni poziv se NE pokreće (nema potrebe).
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  describe("pouzdanost čitanja - ponovni pokušaj i spajanje po polju", () => {
    const VAZECI_POZIV_97 = "97 2322690000007108682"; // tačan primer (racun-primaoca.ts)
    const NEVAZECI_POZIV_97 = "97 2322690000007108683"; // pogrešan kontrolni broj (tačan je ...682)

    it("prvi pokušaj loš (nevažeći poziv), drugi dobar - koristi vrednost iz drugog, ne obeležava", async () => {
      mockCreate
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: 2026,
            pib: "123456789",
            stavke: sveStavke({ mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: NEVAZECI_POZIV_97 }),
          }),
        )
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: 2026,
            pib: "123456789",
            stavke: sveStavke({ mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: VAZECI_POZIV_97 }),
          }),
        );

      const rezultat = await procitajResenje(PDF, "application/pdf");
      expect(rezultat.ok).toBe(true);
      if (!rezultat.ok) return;
      expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBe(VAZECI_POZIV_97);
      expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(false);
      expect(mockCreate).toHaveBeenCalledTimes(2);
    });

    it("oba pokušaja dobra i ISTA vrednost - koristi je, ne obeležava (ponovni pokušaj pokrenut zbog godine)", async () => {
      const stavkaOk = { mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: VAZECI_POZIV_97 };
      mockCreate
        .mockResolvedValueOnce(
          odgovor({ jeResenje: true, godina: null, pib: "123456789", stavke: sveStavke(stavkaOk) }),
        )
        .mockResolvedValueOnce(
          odgovor({ jeResenje: true, godina: 2026, pib: "123456789", stavke: sveStavke(stavkaOk) }),
        );

      const rezultat = await procitajResenje(PDF, "application/pdf");
      expect(rezultat.ok).toBe(true);
      if (!rezultat.ok) return;
      expect(rezultat.rezultat.godina).toBe(2026); // drugi pokušaj je popunio godinu
      expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBe(VAZECI_POZIV_97); // ista vrednost iz oba
      expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(false);
      expect(mockCreate).toHaveBeenCalledTimes(2);
    });

    it("oba pokušaja dobra, ali RAZLIČITA - ne biramo, obeležava se za ručnu proveru", async () => {
      mockCreate
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: null, // nedostaje - pokreće ponovni pokušaj
            pib: "123456789",
            stavke: sveStavke({ mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: "11112222" }),
          }),
        )
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: 2026,
            pib: "123456789",
            stavke: sveStavke({ mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: "33334444" }),
          }),
        );

      const rezultat = await procitajResenje(PDF, "application/pdf");
      expect(rezultat.ok).toBe(true);
      if (!rezultat.ok) return;
      // Obe vrednosti su VAŽEĆE (format OK, ne počinju sa 97) ali RAZLIČITE - ne biramo, ostaje prazno.
      expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBeNull();
      expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(true);
      expect(mockCreate).toHaveBeenCalledTimes(2);
    });

    it("oba pokušaja loša - ostaje prazno i obeleženo, vrednosti se NIKAD ne mešaju", async () => {
      mockCreate
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: 2026,
            pib: "123456789",
            stavke: sveStavke({ mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: NEVAZECI_POZIV_97 }),
          }),
        )
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: 2026,
            pib: "123456789",
            stavke: sveStavke({
              mesecniIznosTekst: "4.950,00",
              racunPrimaoca: null,
              model: null,
              pozivNaBroj: "97 2322690000007108684", // drugačiji, i dalje POGREŠAN kontrolni broj
            }),
          }),
        );

      const rezultat = await procitajResenje(PDF, "application/pdf");
      expect(rezultat.ok).toBe(true);
      if (!rezultat.ok) return;
      expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBeNull();
      expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(true);
      expect(mockCreate).toHaveBeenCalledTimes(2);
    });

    it("drugi pokušaj ne uspe (greška servisa) - ostaje rezultat prvog pokušaja, ne baca izuzetak", async () => {
      mockCreate
        .mockResolvedValueOnce(
          odgovor({
            jeResenje: true,
            godina: 2026,
            pib: "123456789",
            stavke: sveStavke({ mesecniIznosTekst: "4.950,00", racunPrimaoca: null, model: null, pozivNaBroj: null }),
          }),
        )
        .mockRejectedValueOnce(new Error("500 greška servisa"));

      const rezultat = await procitajResenje(PDF, "application/pdf");
      expect(rezultat.ok).toBe(true); // prvi pokušaj je ok:true (samo nepotpun) - ukupan rezultat ostaje ok
      if (!rezultat.ok) return;
      expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBeNull();
      expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(false); // "ne znam", nije greška
      expect(mockCreate).toHaveBeenCalledTimes(2);
    });

    it("drugi poziv ide sa PREOSTALIM vremenom do roka, ne punih 60s", async () => {
      vi.useFakeTimers();
      const sadaPocetni = Date.now();
      mockCreate.mockImplementationOnce(async () => {
        vi.advanceTimersByTime(40_000); // prvi poziv "traje" 40s
        return odgovor({
          jeResenje: true,
          godina: null,
          pib: "123456789",
          stavke: sveStavke(PRAZNA_STAVKA),
        });
      });
      mockCreate.mockResolvedValueOnce(
        odgovor({ jeResenje: true, godina: 2026, pib: "123456789", stavke: sveStavke(PRAZNA_STAVKA) }),
      );

      const posao = procitajResenje(PDF, "application/pdf");
      await vi.runAllTimersAsync();
      await posao;

      const drugiPozivOpcije = mockCreate.mock.calls[1][1];
      expect(drugiPozivOpcije.timeout).toBeLessThan(60_000);
      expect(drugiPozivOpcije.timeout).toBeGreaterThan(15_000); // ~20s preostalo (60-40), sa tolerancijom
      vi.useRealTimers();
      void sadaPocetni;
    });
  });

  it("uplatnica sa ZASEBNIM poljem za model - model i poziv se spajaju u isti oblik kao ručni unos", async () => {
    // Stvarne vrednosti sa uplatnice (zadatak): model 97 u SVOJOJ kućici, poziv odvojeno.
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: sveStavke({
          mesecniIznosTekst: "4.950,00",
          racunPrimaoca: "840-711122843-32",
          model: "97",
          pozivNaBroj: "2322690000007108682",
        }),
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    for (const stavka of Object.values(rezultat.rezultat.stavke)) {
      expect(stavka.racunPrimaoca).toBe("84071112284332");
      // Isti oblik kao ručni unos (TaxObligation.referenceNumber) - "<model> <poziv>".
      expect(stavka.pozivNaBroj).toBe("97 2322690000007108682");
      expect(stavka.trebaRucnuProveru).toBe(false);
    }
  });

  it("uplatnica sa ZASEBNIM poljem za model - POGREŠAN kontrolni broj se odbija i obeležava", async () => {
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: sveStavke({
          mesecniIznosTekst: "4.950,00",
          racunPrimaoca: "840-711122843-32",
          model: "97",
          pozivNaBroj: "2322690000007108683", // tačan je ...682 - pogrešan kontrolni broj
        }),
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBeNull();
    expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(true);
  });

  it("jedno polje prazno - model vraća null umesto nagađanja, NE obeležava se kao greška", async () => {
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: {
          porez: {
            mesecniIznosTekst: "4.950,00",
            racunPrimaoca: "310-1234567891211-86",
            model: null,
            pozivNaBroj: null,
          },
          pio: PRAZNA_STAVKA,
          zdravstveno: PRAZNA_STAVKA,
          nezaposlenost: PRAZNA_STAVKA,
        },
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBeNull();
    expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(false);
    expect(rezultat.rezultat.stavke.pio.mesecniIznosPara).toBeNull();
    expect(rezultat.rezultat.stavke.pio.trebaRucnuProveru).toBe(false);
  });

  it("loš mod 97 račun - polje ostaje prazno i obeleženo za ručnu proveru, vrednost se NE ispravlja", async () => {
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: sveStavke({
          mesecniIznosTekst: "4.950,00",
          racunPrimaoca: "310-1234567891211-87", // pogrešne kontrolne cifre (tačne su -86)
          model: null,
          pozivNaBroj: null,
        }),
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.rezultat.stavke.porez.racunPrimaoca).toBeNull();
    expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(true);
  });

  it("loš poziv na broj, model UNUTAR istog teksta (bez zasebnog polja) - polje ostaje prazno i obeleženo", async () => {
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: sveStavke({
          mesecniIznosTekst: "4.950,00",
          racunPrimaoca: null,
          model: null,
          pozivNaBroj: "97 2322690000007108683", // tačan primer je ...682 (racun-primaoca.ts)
        }),
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBeNull();
    expect(rezultat.rezultat.stavke.porez.trebaRucnuProveru).toBe(true);
  });

  it("model slučajno dupliran i u pozivNaBroj - ne spaja se dvaput ('97 97...')", async () => {
    mockCreate.mockResolvedValue(
      odgovor({
        jeResenje: true,
        godina: 2026,
        pib: "123456789",
        stavke: sveStavke({
          mesecniIznosTekst: "4.950,00",
          racunPrimaoca: null,
          model: "97",
          pozivNaBroj: "97 2322690000007108682", // model je VEĆ deo ovog teksta
        }),
      }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(true);
    if (!rezultat.ok) return;
    expect(rezultat.rezultat.stavke.porez.pozivNaBroj).toBe("97 2322690000007108682");
  });

  it("dokument nije rešenje - jasna poruka, ne čita se dalje", async () => {
    mockCreate.mockResolvedValue(
      odgovor({ jeResenje: false, godina: null, pib: null, stavke: sveStavke(PRAZNA_STAVKA) }),
    );

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat).toEqual({
      ok: false,
      razlog: "Ovo ne izgleda kao rešenje Poreske uprave. Proveri fajl ili unesi iznose ručno.",
    });
  });

  it("neispravan JSON u odgovoru modela - greška, ne baca izuzetak", async () => {
    mockCreate.mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: "ovo nije JSON" }] });

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(false);
  });

  it("JSON ispravan, ali ne odgovara očekivanom obliku - greška, ne baca izuzetak", async () => {
    mockCreate.mockResolvedValue(odgovor({ jeResenje: true })); // nedostaju godina/pib/stavke

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(false);
  });

  it("model odbije da odgovori (stop_reason refusal) - greška, ne baca izuzetak", async () => {
    mockCreate.mockResolvedValue(odgovor({ jeResenje: true, godina: 2026, pib: null, stavke: sveStavke(PRAZNA_STAVKA) }, "refusal"));

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(false);
  });

  it("istek vremena - jasna poruka, API se poziva sa rokom (timeout opcijom)", async () => {
    mockCreate.mockRejectedValue(new APIConnectionTimeoutError({ message: "timeout" }));

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat).toEqual({
      ok: false,
      razlog: "Čitanje je trajalo previše dugo. Pokušaj ponovo ili unesi iznose ručno.",
    });
    expect(mockCreate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ timeout: 60_000 }));
  });

  it("greška servisa (mreža/API) - jasna poruka, ne izlaže sirovu grešku", async () => {
    mockCreate.mockRejectedValue(new Error("500 internal error sa osetljivim detaljima"));

    const rezultat = await procitajResenje(PDF, "application/pdf");
    expect(rezultat.ok).toBe(false);
    if (rezultat.ok) return;
    expect(rezultat.razlog).not.toContain("osetljivim");
  });

  it("slika preko API limita za AI čitanje (10 MB base64) se odbija PRE poziva API-ja", async () => {
    const velikaSlika = Buffer.alloc(8 * 1024 * 1024, 1); // base64 ~10.9 MB, preko limita
    const rezultat = await procitajResenje(velikaSlika, "image/jpeg");
    expect(rezultat.ok).toBe(false);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("šalje PDF kao 'document' blok, podrazumevani model i strukturiranu šemu", async () => {
    mockCreate.mockResolvedValue(
      odgovor({ jeResenje: true, godina: 2026, pib: null, stavke: sveStavke(PRAZNA_STAVKA) }),
    );
    await procitajResenje(PDF, "application/pdf");

    const poziv = mockCreate.mock.calls[0][0];
    expect(poziv.model).toBe("claude-sonnet-5-5");
    expect(poziv.output_config.format.type).toBe("json_schema");
    expect(poziv.messages[0].content[0]).toEqual({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: PDF.toString("base64") },
    });
  });

  it("šalje sliku kao 'image' blok (JPG/PNG)", async () => {
    mockCreate.mockResolvedValue(
      odgovor({ jeResenje: true, godina: 2026, pib: null, stavke: sveStavke(PRAZNA_STAVKA) }),
    );
    const slika = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    await procitajResenje(slika, "image/png");

    const poziv = mockCreate.mock.calls[0][0];
    expect(poziv.messages[0].content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: slika.toString("base64") },
    });
  });

  it("ANTHROPIC_MODEL_RESENJE menja model (čita se lenjo)", async () => {
    process.env.ANTHROPIC_MODEL_RESENJE = "claude-test-model";
    mockCreate.mockResolvedValue(
      odgovor({ jeResenje: true, godina: 2026, pib: null, stavke: sveStavke(PRAZNA_STAVKA) }),
    );
    await procitajResenje(PDF, "application/pdf");
    expect(mockCreate.mock.calls[0][0].model).toBe("claude-test-model");
  });
});
