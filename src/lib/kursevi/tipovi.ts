// Korak 9h - deljeni tipovi za modul kursevi/ (servis za srednji kurs NBS). Odvojeno od kursevi-db.ts
// (orkestracija + Prisma) i izvora (nbs.ts/resenje.ts/mock.ts) da svaki izvor ostane nezavisno testiran
// čistom funkcijom parsiranja (fetch odvojen od parsiranja, isti princip kao inbound-mail.ts).

export type IzvorKursa = "nbs" | "resenje" | "rsd" | "mock";

// JEDNA stavka iz liste izvora - "jedinica" je ono što je izvor naveo (1 za većinu valuta, 100 za npr.
// JPY/HUF) PRE deljenja; parsiranje u nbs.ts/resenje.ts već vraća rate PODELJEN jedinicom (kurs za TAČNO
// 1 jedinicu valute), jedinica se ovde nosi samo radi izveštaja/testova ("koje valute imaju jedinicu
// različitu od 1"). listNumber/listDate su PO STAVCI (ne za celu listu) - NBS ih navodi isto za sve
// valute u jednom dokumentu, ali agregator ume da ima STARIJU listu za pojedine, ređe menjane valute
// (npr. BGN), pa je ovo generalniji, tačniji oblik za oba izvora.
export type StavkaListe = {
  currency: string;
  rate: number; // već za 1 jedinicu
  jedinica: number;
  listNumber: number;
  listDate: Date;
};

export type SirovaLista = {
  stavke: StavkaListe[];
};

export type RezultatKursa = {
  rate: number;
  listNumber: number;
  listDate: Date;
  source: IzvorKursa;
};
