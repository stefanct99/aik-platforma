import { describe, expect, it } from "vitest";
import { parsirajInlinePodebljano, parsirajOdgovorAsistenta } from "./ai-odgovor-markdown";

describe("parsirajOdgovorAsistenta", () => {
  it("prazan red razdvaja pasuse", () => {
    const blokovi = parsirajOdgovorAsistenta("Prvi pasus.\n\nDrugi pasus.");
    expect(blokovi).toEqual([
      { vrsta: "pasus", linije: ["Prvi pasus."] },
      { vrsta: "pasus", linije: ["Drugi pasus."] },
    ]);
  });

  it("novi red unutar pasusa ostaje u istom bloku", () => {
    const blokovi = parsirajOdgovorAsistenta("Prvi red.\nDrugi red.");
    expect(blokovi).toEqual([{ vrsta: "pasus", linije: ["Prvi red.", "Drugi red."] }]);
  });

  it("prepoznaje nabrajanje sa '- '", () => {
    const blokovi = parsirajOdgovorAsistenta("- Prva stavka\n- Druga stavka");
    expect(blokovi).toEqual([{ vrsta: "lista", stavke: ["Prva stavka", "Druga stavka"] }]);
  });

  it("prepoznaje nabrajanje sa '* '", () => {
    const blokovi = parsirajOdgovorAsistenta("* Prva stavka\n* Druga stavka");
    expect(blokovi).toEqual([{ vrsta: "lista", stavke: ["Prva stavka", "Druga stavka"] }]);
  });

  it("prepoznaje numerisanu listu", () => {
    const blokovi = parsirajOdgovorAsistenta("1. Prva\n2. Druga\n3. Treća");
    expect(blokovi).toEqual([{ vrsta: "numerisanaLista", stavke: ["Prva", "Druga", "Treća"] }]);
  });

  it("razdvaja pasus i listu bez praznog reda između", () => {
    const blokovi = parsirajOdgovorAsistenta("Uvod:\n- Stavka");
    expect(blokovi).toEqual([
      { vrsta: "pasus", linije: ["Uvod:"] },
      { vrsta: "lista", stavke: ["Stavka"] },
    ]);
  });
});

describe("parsirajInlinePodebljano", () => {
  it("prepoznaje podebljan deo teksta", () => {
    expect(parsirajInlinePodebljano("Ostalo ti je **1.225.700 din** do limita.")).toEqual([
      { tekst: "Ostalo ti je " },
      { podebljano: "1.225.700 din" },
      { tekst: " do limita." },
    ]);
  });

  it("više podebljanih delova u istom tekstu", () => {
    expect(parsirajInlinePodebljano("**A** i **B**")).toEqual([
      { podebljano: "A" },
      { tekst: " i " },
      { podebljano: "B" },
    ]);
  });

  it("nezatvoreno '**' tokom streaminga ostaje običan tekst", () => {
    expect(parsirajInlinePodebljano("Ostalo ti je **1.225")).toEqual([{ tekst: "Ostalo ti je **1.225" }]);
  });

  it("HTML u tekstu ostaje običan tekst (ne parsira se kao markup)", () => {
    const ulaz = "<b>podebljano</b> i <script>alert(1)</script>";
    expect(parsirajInlinePodebljano(ulaz)).toEqual([{ tekst: ulaz }]);
  });

  it("link ostaje običan tekst", () => {
    const ulaz = "Pogledaj https://example.com/nesto za detalje.";
    expect(parsirajInlinePodebljano(ulaz)).toEqual([{ tekst: ulaz }]);
  });

  it("tekst bez markdown ostaje nepromenjen", () => {
    expect(parsirajInlinePodebljano("Običan tekst bez formatiranja.")).toEqual([
      { tekst: "Običan tekst bez formatiranja." },
    ]);
  });
});
