import { ucitajBiznisZaPrviUlaz } from "../guard";
import { PocetakForm } from "./PocetakForm";

export const instant = false;

export default async function PrviUlazPocetakPage() {
  const biznis = await ucitajBiznisZaPrviUlaz();
  // Dodatak: frejmovi BgB1/PhBgB1 - preporučena opcija ("Da, uvešću ih") je unapred izabrana dok korisnik
  // prvi put ne stigne do ovog koraka (još ništa nije sačuvano - prviUlazUvozPodataka je null). Već
  // sačuvan izbor (uključujući "Ne, krećem od nule") se ne dira - nastavak i dalje čuva izbor kao do sada.
  return <PocetakForm initial={biznis?.prviUlazUvozPodataka ?? true} />;
}
