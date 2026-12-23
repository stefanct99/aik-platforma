// "Prihod na čekanju" (zadatak tačka 3) - tekst podsetnika u zvoncu za "Da li je stigla uplata?", čista
// funkcija (bez baze), isti obrazac kao porez-podsetnici.ts (naslovPodsetnika/tekstPodsetnika). Frejm
// (OvZ1.dc.html) pokazuje tačno "Bluebird GmbH, 2.400 €. Rok za fakturu 25/26-15 je danas." - varijanta za
// već prošao rok ("kasni N dana") nema primer u frejmu (rok je uvek prikazan kao "danas"), napravljena po
// istom obrascu kao brojDanaKasnjenja (invoice-status.ts) - prijavljeno u izveštaju kao pretpostavka.

// Srpska brojna saglasnost za "dan" (1 dan, 2-4 dana, 5+ dana, 11-14 uvek "dana") - isto pravilo kao
// uplataRec (prihodi.ts), primenjeno na drugu reč.
function danRec(n: number): string {
  const poslednje2 = Math.abs(n) % 100;
  const poslednja = poslednje2 % 10;
  if (poslednje2 >= 11 && poslednje2 <= 14) return "dana";
  if (poslednja === 1) return "dan";
  if (poslednja >= 2 && poslednja <= 4) return "dana";
  return "dana";
}

export function naslovUplataPodsetnika(): string {
  return "Da li je stigla uplata?";
}

export function tekstUplataPodsetnika(
  klijentIme: string,
  iznosFormatiran: string,
  brojFakture: string,
  danaKasnjenja: number,
): string {
  const rokDeo =
    danaKasnjenja <= 0
      ? `Rok za fakturu ${brojFakture} je danas.`
      : `Rok za fakturu ${brojFakture} kasni ${danaKasnjenja} ${danRec(danaKasnjenja)}.`;
  return `${klijentIme}, ${iznosFormatiran}. ${rokDeo}`;
}
