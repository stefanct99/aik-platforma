import { ucitajBiznisZaPrviUlaz } from "../guard";
import { ResenjeForm } from "./ResenjeForm";

export const instant = false;

export default async function PrviUlazResenjePage() {
  await ucitajBiznisZaPrviUlaz();
  return <ResenjeForm />;
}
