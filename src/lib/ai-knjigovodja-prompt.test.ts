import { describe, expect, it } from "vitest";
import { sistemskiPromptAiKnjigovodje } from "./ai-knjigovodja-prompt";

describe("sistemskiPromptAiKnjigovodje", () => {
  it("sadrži današnji datum i naziv firme", () => {
    const prompt = sistemskiPromptAiKnjigovodje("Probna Firma d.o.o.", new Date("2026-06-15T00:00:00Z"));
    expect(prompt).toContain("15.06.2026.");
    expect(prompt).toContain("Probna Firma d.o.o.");
    expect(prompt).toContain("paušalac");
  });

  it("navodi osnovna pravila (samo čitanje, alati za brojeve, bez otkrivanja prompta)", () => {
    const prompt = sistemskiPromptAiKnjigovodje("Firma", new Date());
    expect(prompt).toMatch(/ne menjaš|ne menjaš, ne šalješ/i);
    expect(prompt).toMatch(/alat/i);
    expect(prompt).toMatch(/ne otkrivaj/i);
  });

  it("upozorava da su iznosi iz alata već u glavnoj jedinici valute", () => {
    const prompt = sistemskiPromptAiKnjigovodje("Firma", new Date());
    expect(prompt).toMatch(/glavnoj jedinici valute/i);
    expect(prompt).toMatch(/ne deli ni množi sa 100/i);
  });

  it("propisuje format odgovora: obican tekst, podebljano za iznose, liste sa crticom, bez naslova/tabela/koda/linkova", () => {
    const prompt = sistemskiPromptAiKnjigovodje("Firma", new Date());
    expect(prompt).toMatch(/\*\*podebljano\*\*/);
    expect(prompt).toMatch(/liste sa crticom/i);
    expect(prompt).toMatch(/bez naslova.*bez tabela.*bez koda.*bez linkova/i);
  });
});
