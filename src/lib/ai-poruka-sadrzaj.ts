// AI knjigovođa, Korak 3 od 3 - izvlači prikazan tekst iz sačuvanog AiMessage.content (zadatak tačka 5:
// "samo tekst poruka i oznake alata iz sačuvanog content-a, bez rezultata alata"). Oznake alata za istoriju
// NE dolaze odavde - koristi se već postojeće AiPoruka.toolsUsed (Korak 1, popunjeno u ai-knjigovodja.ts
// iz istih tool_use blokova, već deduplicirano) - ovde se čita SAMO tekst, jer su tool_use/tool_result
// blokovi namenjeni modelu, ne korisniku. Content je `unknown` (Prisma Json kolona) - ulaz se ne veruje.
function isObjekat(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

export function izvuciTekstIzSadrzaja(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .filter((blok): blok is { type: "text"; text: string } => isObjekat(blok) && blok.type === "text" && typeof blok.text === "string")
    .map((blok) => blok.text)
    .join("\n");
}
