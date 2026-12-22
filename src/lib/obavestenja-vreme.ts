// Relativno vreme za stavku u zvoncu (Korak 10e-13, zadatak) - čista funkcija, lokalno vreme (stvaran
// trenutak, DateTime), isti princip kao formatVremeSrpski/formatDatumDugiGenitiv (lib/datum.ts), ali
// nije dodato tamo jer "nov" (skraćen nominativ) ne postoji ni u jednom postojećem spisku meseci
// (MESECI_SR je pun naziv, MESECI_SR_GENITIV je genitiv) - nov spisak SAMO za ovaj prikaz.
//
// Tumačenje zadatka (granice nisu bile sasvim jednoznačne, odluka je navedena u izveštaju):
// - ispod 1h: "pre minut"; ispod 2h: "pre 1 h"
// - isti kalendarski dan, do 12h: "pre N h" (N = ceo broj sati)
// - isti kalendarski dan, preko 12h (npr. obaveštenje u 00:30, sad je veče): "jutros"
// - prethodni kalendarski dan: "juče"
// - starije: datum "12. nov" (dan + skraćen mesec)
export const MESECI_SR_KRATKO = [
  "jan",
  "feb",
  "mart",
  "apr",
  "maj",
  "jun",
  "jul",
  "avg",
  "sep",
  "okt",
  "nov",
  "dec",
];

function kljucDana(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatRelativnoVreme(vreme: Date, sada: Date): string {
  const diffMs = sada.getTime() - vreme.getTime();
  const diffSati = diffMs / (60 * 60 * 1000);
  const istiDan = kljucDana(vreme) === kljucDana(sada);

  if (istiDan) {
    if (diffSati < 1) return "pre minut";
    if (diffSati < 2) return "pre 1 h";
    if (diffSati <= 12) return `pre ${Math.floor(diffSati)} h`;
    return "jutros";
  }

  const juce = new Date(sada);
  juce.setDate(juce.getDate() - 1);
  if (kljucDana(vreme) === kljucDana(juce)) return "juče";

  return `${vreme.getDate()}. ${MESECI_SR_KRATKO[vreme.getMonth()]}`;
}
