import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { procitajKursIzOdgovora } from "./mejl-banke-citanje-kursa";

const ULAZ = (body: string) => ({ subject: "Re: Nalog za prodaju deviza", from: "banka@erstebank.rs", body });

describe("procitajKursIzOdgovora (lažni režim, FAKE_MEJL_BANKE_CITANJE=1)", () => {
  const prethodno = process.env.FAKE_MEJL_BANKE_CITANJE;

  beforeEach(() => {
    process.env.FAKE_MEJL_BANKE_CITANJE = "1";
  });
  afterEach(() => {
    process.env.FAKE_MEJL_BANKE_CITANJE = prethodno;
  });

  it("čita kurs i dinare iz E2E_MB_KURS markera", async () => {
    const r = await procitajKursIzOdgovora(ULAZ("Poštovani, E2E_MB_KURS:117,2034:281.280,00 obaveštavamo..."));
    expect(r).toEqual({ ok: true, rezultat: { kursTekst: "117,2034", dinariTekst: "281.280,00" } });
  });

  it("vraća oba null za E2E_MB_KURS_NEPROCITAN", () => {
    return expect(procitajKursIzOdgovora(ULAZ("Tekst E2E_MB_KURS_NEPROCITAN bez brojeva."))).resolves.toEqual({
      ok: true,
      rezultat: { kursTekst: null, dinariTekst: null },
    });
  });

  it("vraća {ok:false} za E2E_MB_KURS_GRESKA_SERVISA (tretira se kao 'nije pročitano', mejl se ne gubi)", async () => {
    const r = await procitajKursIzOdgovora(ULAZ("E2E_MB_KURS_GRESKA_SERVISA"));
    expect(r.ok).toBe(false);
  });

  it("vraća {ok:false} za E2E_MB_KURS_NEVALJAN_ODGOVOR", async () => {
    const r = await procitajKursIzOdgovora(ULAZ("E2E_MB_KURS_NEVALJAN_ODGOVOR"));
    expect(r.ok).toBe(false);
  });

  it("vraća oba null kad nijedan marker nije prisutan (podrazumevano 'nije pročitano')", async () => {
    const r = await procitajKursIzOdgovora(ULAZ("Običan tekst bez ikakvih markera."));
    expect(r).toEqual({ ok: true, rezultat: { kursTekst: null, dinariTekst: null } });
  });
});
