import { ucitajBiznisZaPrviUlaz } from "../guard";
import { MejloviForm } from "./MejloviForm";

export const instant = false;

export default async function PrviUlazMejloviPage() {
  await ucitajBiznisZaPrviUlaz();
  return <MejloviForm />;
}
