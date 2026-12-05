// Mapiranje DogadjajTip -> naziv/ikona, deljeno između legende, ćelija mreže, kartice "Sledeći rokovi" i
// redova Liste (ispravka 10f-1) - da se ne piše 4-5 puta ista tabela. Boje idu preko CSS klasa (vidi
// *.module.css, klase ".tip_<tip>") koje referenciraju tokene iz theme.css (--color-kalendar-<tip>-*).
import type { ReactElement } from "react";
import { IkonaFajl, IkonaSat, IkonaSparkle, IkonaUpozorenje, type IkonicaProps } from "@/components/ui/icons";
import type { DogadjajTip } from "@/lib/kalendar";

export const NAZIV_TIPA: Record<DogadjajTip, string> = {
  drzava: "Država",
  dospeva: "Dospeva",
  kasni: "Kasni",
  ponavljajuca: "Ponavljajuća",
  moj: "Moj događaj",
};

// Ikona za kvadrat/krug (Sledeći rokovi, Lista redovi) - "Kasni" uvek ikona upozorenja (eksplicitno u
// zadatku), ostali tipovi dokument/sat/iskra (dosledno kroz ceo ekran, zadatak ih eksplicitno navodi
// samo za "Sledeći rokovi", ovde isto za Listu radi vizuelne doslednosti).
export const IKONA_TIPA: Record<DogadjajTip, (props: IkonicaProps) => ReactElement> = {
  drzava: IkonaFajl,
  dospeva: IkonaSat,
  kasni: IkonaUpozorenje,
  ponavljajuca: IkonaSparkle,
  // "Moj događaj" (Korak 10f-6, zadatak D): "ikona dokumenta" - ISTA ikona kao "drzava" (IkonaFajl), koja
  // je već dokument/fajl ikonica - nije prijavljeno u projektu nijedna druga, odvojena "dokument" ikona.
  moj: IkonaFajl,
};
