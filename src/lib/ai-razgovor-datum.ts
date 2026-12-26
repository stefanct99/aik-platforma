// AI knjigovođa (Korak 3, ispravka) - datum ispod naslova u listi razgovora (frejm Ai3/PhAi5): "Danas,
// HH:MM" / "Juče" / "22. decembar" (pun naziv meseca, ne skraćen kao formatRelativnoVreme "pre minut").
import { MESECI_SR } from "./porez-rokovi";

function kljucDana(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatDatumRazgovora(datum: Date, sada: Date): string {
  if (kljucDana(datum) === kljucDana(sada)) {
    const sati = String(datum.getHours()).padStart(2, "0");
    const minuti = String(datum.getMinutes()).padStart(2, "0");
    return `Danas, ${sati}:${minuti}`;
  }
  const juce = new Date(sada);
  juce.setDate(juce.getDate() - 1);
  if (kljucDana(datum) === kljucDana(juce)) return "Juče";

  return `${datum.getDate()}. ${MESECI_SR[datum.getMonth()]}`;
}
