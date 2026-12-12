// Mejlovi banke, Korak 8d ("Dodaj potpis" -> "Ukucaj ime", Mb17/PhMb17) - 4 stila rukopisa, TAČNO kao u
// frejmu (redosled 2x2 mreže: Dancing Script, Caveat, Sacramento, Allura - prvi je podrazumevano izabran).
// Fontovi su OFL (vidi fonts/*-OFL.txt), fajlovi su u ovom folderu - NIKAD učitani sa Google Fonts u radu
// aplikacije (zadatak), samo ovde registrovani preko GlobalFonts.registerFromPath (generisi-potpis.ts) i
// preko next/font/local na klijentu (PotpisModal.tsx) za identičan pregled.

export type StilPotpisa = "dancing-script" | "caveat" | "sacramento" | "allura";

export const PODRAZUMEVANI_STIL_POTPISA: StilPotpisa = "dancing-script";

export const STILOVI_POTPISA: readonly StilPotpisa[] = ["dancing-script", "caveat", "sacramento", "allura"];

export function jeStilPotpisa(vrednost: string): vrednost is StilPotpisa {
  return (STILOVI_POTPISA as readonly string[]).includes(vrednost);
}

// "Familija" pod kojom je font registrovan preko GlobalFonts.registerFromPath (generisi-potpis.ts) - ISTO
// ime se koristi u next/font/local className-u za pregled na klijentu, da serverska slika i pregled budu
// vizuelno identični.
export const FONT_FAJL_PO_STILU: Record<StilPotpisa, string> = {
  "dancing-script": "DancingScript-Medium.ttf",
  caveat: "Caveat-Medium.ttf",
  sacramento: "Sacramento-Regular.ttf",
  allura: "Allura-Regular.ttf",
};

export const NAZIV_FONTA_PO_STILU: Record<StilPotpisa, string> = {
  "dancing-script": "Dancing Script",
  caveat: "Caveat",
  sacramento: "Sacramento",
  allura: "Allura",
};
