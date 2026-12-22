// "Prihod po klijentu" na Početnoj (Korak Početna v2, frejmovi Po1/Po2) - udeo svakog klijenta u prihodu
// OD POČETKA TEKUĆE GODINE (frejm: "Od početka 2026. godine"), najviše brojTopKlijenata klijenata + zbirna
// stavka "Ostali" za preostale. Isti princip kao ostali pocetna-*.ts fajlovi - čisto računanje.
export type StavkaPrihodaPoKlijentu = { naziv: string; procenat: number };

export function izracunajPrihodPoKlijentu(
  prihodi: { klijentIme: string | null; iznosRsd: number | null; datumIso: string }[],
  danas: Date,
  brojTopKlijenata = 4,
): StavkaPrihodaPoKlijentu[] {
  const godina = danas.getFullYear();
  const poKlijentu = new Map<string, number>();
  let ukupno = 0;
  for (const p of prihodi) {
    if (p.iznosRsd === null) continue;
    const datum = new Date(p.datumIso);
    if (datum.getFullYear() !== godina || datum > danas) continue;
    const naziv = p.klijentIme ?? "Bez klijenta";
    poKlijentu.set(naziv, (poKlijentu.get(naziv) ?? 0) + p.iznosRsd);
    ukupno += p.iznosRsd;
  }
  if (ukupno <= 0) return [];

  const sortirano = Array.from(poKlijentu.entries()).sort((a, b) => b[1] - a[1]);
  const top = sortirano.slice(0, brojTopKlijenata);
  const ostaliIznos = sortirano.slice(brojTopKlijenata).reduce((zbir, [, iznos]) => zbir + iznos, 0);

  const stavke: StavkaPrihodaPoKlijentu[] = top.map(([naziv, iznos]) => ({
    naziv,
    procenat: Math.round((iznos / ukupno) * 100),
  }));
  if (ostaliIznos > 0) {
    stavke.push({ naziv: "Ostali", procenat: Math.round((ostaliIznos / ukupno) * 100) });
  }
  return stavke;
}
