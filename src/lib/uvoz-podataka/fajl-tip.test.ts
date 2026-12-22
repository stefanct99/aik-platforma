import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { prepoznajTipUvoznogFajla } from "./fajl-tip";

describe("prepoznajTipUvoznogFajla", () => {
  it("prepoznaje PDF po magičnim bajtovima", () => {
    const rez = prepoznajTipUvoznogFajla(Buffer.from("%PDF-1.4\n%ovaj sadrzaj nije bitan za ovaj test"));
    expect(rez).toEqual({ ok: true, tip: "pdf" });
  });

  it("prepoznaje XLSX po ZIP potpisu, bez obzira na ime/produžetak fajla", () => {
    const list = XLSX.utils.aoa_to_sheet([["a", "b"]]);
    const knjiga = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(knjiga, list, "List1");
    const bajtovi = XLSX.write(knjiga, { type: "buffer", bookType: "xlsx" }) as Buffer;
    expect(prepoznajTipUvoznogFajla(bajtovi)).toEqual({ ok: true, tip: "xlsx" });
  });

  it("prepoznaje CSV sa zarezom ili tačka-zapetom kao razdvajačem", () => {
    expect(prepoznajTipUvoznogFajla(Buffer.from("Klijent,Iznos\nAcme,100\n"))).toEqual({ ok: true, tip: "csv" });
    expect(prepoznajTipUvoznogFajla(Buffer.from("Klijent;Iznos\nAcme;100\n"))).toEqual({ ok: true, tip: "csv" });
  });

  it("lažan tip fajla - preimenovana slika (PNG magični bajtovi) se odbija, ne pogađa ni jedan podržan tip", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const rez = prepoznajTipUvoznogFajla(png);
    expect(rez.ok).toBe(false);
  });

  it("prazan fajl se odbija jasnom porukom", () => {
    const rez = prepoznajTipUvoznogFajla(Buffer.alloc(0));
    expect(rez).toEqual({ ok: false, razlog: "Fajl mora biti Excel (.xlsx), CSV ili PDF." });
  });

  it("tekst bez razdvajača kolona (nije tabela) se odbija", () => {
    const rez = prepoznajTipUvoznogFajla(Buffer.from("Ovo je obican tekst bez kolona."));
    expect(rez.ok).toBe(false);
  });
});
