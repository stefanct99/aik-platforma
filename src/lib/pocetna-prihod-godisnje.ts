// Veliki prikaz "Prihod i limit" na Početnoj (Korak Početna v2, frejmovi Po1/Po2) - godišnji prihod (YTD,
// "Prihod u <godina>. godini" - NE pun kalendar, ide samo do "danas") + grafikon po mesecima + poređenje sa
// istim periodom prošle godine. Čisto računanje nad već učitanim prihodima (isti princip kao ostali
// pocetna-*.ts fajlovi).
const NAZIVI_MESECI = [
  "jan",
  "feb",
  "mar",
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

export type PrihodUlaz = { datumIso: string; iznosRsd: number | null };

function sumaZaGodinuDoDanas(prihodi: PrihodUlaz[], godina: number, krajniDan: Date | null): number {
  return prihodi.reduce((zbir, p) => {
    if (p.iznosRsd === null) return zbir;
    const datum = new Date(p.datumIso);
    if (datum.getFullYear() !== godina) return zbir;
    if (krajniDan && datum > krajniDan) return zbir;
    return zbir + p.iznosRsd;
  }, 0);
}

export type PrihodGodisnje = {
  iznosRsd: number; // od 1. januara tekuće godine do "danas" (YTD)
  // Poređenje sa ISTIM periodom (1. januar - isti dan/mesec) prošle godine - null kad prošle godine u tom
  // periodu nije bilo ničega (procenat bi bio beskonačan/nedefinisan).
  promenaProcenat: number | null;
  godina: number;
  godinaProsla: number;
};

export function izracunajPrihodGodisnje(prihodi: PrihodUlaz[], danas: Date): PrihodGodisnje {
  const godina = danas.getFullYear();
  const godinaProsla = godina - 1;
  const istiDanProsleGodine = new Date(danas);
  istiDanProsleGodine.setFullYear(godinaProsla);

  const iznosRsd = sumaZaGodinuDoDanas(prihodi, godina, danas);
  const prosloGodisnje = sumaZaGodinuDoDanas(prihodi, godinaProsla, istiDanProsleGodine);
  const promenaProcenat = prosloGodisnje > 0 ? ((iznosRsd - prosloGodisnje) / prosloGodisnje) * 100 : null;

  return { iznosRsd, promenaProcenat, godina, godinaProsla };
}

export type TackaGrafikonaPrihoda = { kljucMeseca: string; nazivMeseca: string; iznosRsd: number };

// "Godina": januar tekuće godine do tekući mesec (YTD, isto polazište kao izracunajPrihodGodisnje).
// "6 meseci": poslednjih 6 kalendarskih meseci (uključujući tekući), može da pređe u prošlu godinu.
export function izracunajGrafikonPrihoda(
  prihodi: PrihodUlaz[],
  danas: Date,
  opseg: "godina" | "sest-meseci",
): TackaGrafikonaPrihoda[] {
  const brojMeseci = opseg === "godina" ? danas.getMonth() + 1 : 6;
  const meseci: { godina: number; mesec: number }[] = [];
  for (let i = brojMeseci - 1; i >= 0; i--) {
    const d = new Date(danas.getFullYear(), danas.getMonth() - i, 1);
    meseci.push({ godina: d.getFullYear(), mesec: d.getMonth() });
  }

  const poMesecu = new Map<string, number>();
  for (const p of prihodi) {
    if (p.iznosRsd === null) continue;
    const datum = new Date(p.datumIso);
    const kljuc = `${datum.getFullYear()}-${datum.getMonth()}`;
    poMesecu.set(kljuc, (poMesecu.get(kljuc) ?? 0) + p.iznosRsd);
  }

  return meseci.map(({ godina, mesec }) => {
    const kljuc = `${godina}-${mesec}`;
    return {
      kljucMeseca: kljuc,
      nazivMeseca: NAZIVI_MESECI[mesec],
      iznosRsd: poMesecu.get(kljuc) ?? 0,
    };
  });
}
