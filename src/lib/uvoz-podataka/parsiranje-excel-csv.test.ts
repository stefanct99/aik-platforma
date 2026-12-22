import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { procitajExcelIliCsv } from "./parsiranje-excel-csv";

// Izmišljeni test podaci (zadatak: "Fajlovi za testove su izmišljeni, generisani u kodu") - nijedan
// stvaran klijent/iznos, sve je sintetičko.
function napraviXlsx(redovi: unknown[][], imeLista = "List1"): Buffer {
  const list = XLSX.utils.aoa_to_sheet(redovi);
  const knjiga = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(knjiga, list, imeLista);
  return XLSX.write(knjiga, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("procitajExcelIliCsv - xlsx", () => {
  it("čita fakture sa srpskim nazivima kolona i srpskim zapisom iznosa", () => {
    const bajtovi = napraviXlsx([
      ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
      ["26/1-1", "Acme Inc.", "14.01.2026", "1.200,50", "EUR"],
      ["26/2-1", "Northwind Ltd.", "02.02.2026", "96000", "RSD"],
    ]);
    const rez = procitajExcelIliCsv(bajtovi, "xlsx");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.fakture).toHaveLength(2);
    expect(rez.tabele.fakture[0]).toMatchObject({
      invoiceNumber: "26/1-1",
      clientName: "Acme Inc.",
      amount: 120050,
      currency: "EUR",
      parseError: null,
    });
    expect(rez.tabele.fakture[0].issueDate?.toISOString().slice(0, 10)).toBe("2026-01-14");
    expect(rez.tabele.fakture[1].amount).toBe(9600000);
  });

  it("čita engleske nazive kolona za uplate (bank statement stil)", () => {
    const bajtovi = napraviXlsx([
      ["Customer", "Payment Date", "Amount", "Currency"],
      ["Bluebird GmbH", "2026-02-21", "2400.00", "EUR"],
    ]);
    const rez = procitajExcelIliCsv(bajtovi, "xlsx");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.uplate).toHaveLength(1);
    expect(rez.tabele.uplate[0]).toMatchObject({ clientName: "Bluebird GmbH", amount: 240000, currency: "EUR" });
  });

  it("red sa nedostajućim poljem dobija parseError umesto da se tiho odbaci", () => {
    const bajtovi = napraviXlsx([
      ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
      ["26/3-1", "", "14.01.2026", "500", "EUR"],
    ]);
    const rez = procitajExcelIliCsv(bajtovi, "xlsx");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.fakture).toHaveLength(1);
    expect(rez.tabele.fakture[0].parseError).toBe("Nedostaje klijent.");
  });

  it("nepodržana valuta dobija parseError", () => {
    const bajtovi = napraviXlsx([
      ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
      ["26/4-1", "Acme Inc.", "14.01.2026", "500", "JPY"],
    ]);
    const rez = procitajExcelIliCsv(bajtovi, "xlsx");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.fakture[0].parseError).toBe('Valuta "JPY" nije podržana.');
  });

  it("prazan fajl (bez zaglavlja) vraća ok sa praznim nizovima, nije greška", () => {
    const bajtovi = napraviXlsx([[]]);
    const rez = procitajExcelIliCsv(bajtovi, "xlsx");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.fakture).toHaveLength(0);
    expect(rez.tabele.uplate).toHaveLength(0);
  });

  it("ogroman broj redova se čita bez greške (samo provera da ne puca)", () => {
    const redovi: unknown[][] = [["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"]];
    for (let i = 0; i < 5000; i++) redovi.push([`26/${i}-1`, `Klijent ${i}`, "14.01.2026", "100", "RSD"]);
    const bajtovi = napraviXlsx(redovi);
    const rez = procitajExcelIliCsv(bajtovi, "xlsx");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.fakture).toHaveLength(5000);
  });
});

describe("procitajExcelIliCsv - csv", () => {
  it("čita CSV sa zarezom kao razdvajačem", () => {
    const csv = "Broj fakture,Klijent,Datum izdavanja,Iznos,Valuta\n26/5-1,Acme Inc.,14.01.2026,1200,EUR\n";
    const rez = procitajExcelIliCsv(Buffer.from(csv, "utf-8"), "csv");
    expect(rez.ok).toBe(true);
    if (!rez.ok) return;
    expect(rez.tabele.fakture).toHaveLength(1);
    expect(rez.tabele.fakture[0].amount).toBe(120000);
  });
});
