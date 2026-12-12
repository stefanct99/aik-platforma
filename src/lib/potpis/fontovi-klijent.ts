// Mejlovi banke, Korak 8d ("Ukucaj ime", Mb17/PhMb17) - next/font/local, ISTI fajlovi kao generisi-potpis.ts
// (samo lokalno, iz ovog repoa - zadatak: "ne učitavaj ih sa Google Fonts u radu aplikacije"). next/font/
// local traži STATIČNU putanju po pozivu (ne petlju) - zato 4 odvojena poziva, ne mapa/petlja.
import localFont from "next/font/local";
import type { StilPotpisa } from "./stilovi";

export const fontDancingScript = localFont({ src: "./fonts/DancingScript-Medium.ttf" });
export const fontCaveat = localFont({ src: "./fonts/Caveat-Medium.ttf" });
export const fontSacramento = localFont({ src: "./fonts/Sacramento-Regular.ttf" });
export const fontAllura = localFont({ src: "./fonts/Allura-Regular.ttf" });

export const KLASA_FONTA_PO_STILU: Record<StilPotpisa, string> = {
  "dancing-script": fontDancingScript.className,
  caveat: fontCaveat.className,
  sacramento: fontSacramento.className,
  allura: fontAllura.className,
};
