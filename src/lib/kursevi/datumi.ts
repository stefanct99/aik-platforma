// Korak 9h - datumske pomoćne funkcije SAMO za modul kursevi/. Namerno odvojeno od src/lib/datum.ts
// (ostatak aplikacije kalendarski dan računa iz UTC komponenti - "ponoć UTC = taj dan", videti
// pocetakDanaUtc) - ovde je eksplicitno traženo poređenje "danas" po Europe/Belgrade (zadatak tačka 2:
// "Ne keširaj i ne traži za datume u budućnosti (datum posle danas po Europe/Belgrade)"), jer kurs mora
// da poštuje STVARAN kalendarski dan u Srbiji (trenutak blizu ponoći UTC je već "sutra" u Beogradu).

const FORMAT_DAN = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Belgrade",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// "YYYY-MM-DD" kalendarski dan u Europe/Belgrade zoni za dati trenutak (en-CA locale daje taj format
// direktno - isti trik kao svuda gde je ISO-stabilan string potreban bez ručnog spajanja komponenti).
export function beogradskiDan(trenutak: Date): string {
  return FORMAT_DAN.format(trenutak);
}

// Kalendarski dan (Beograd) kao Date u ponoć UTC - isti oblik čuvanja kao ostatak aplikacije (datum.ts),
// da ExchangeRate.rateDate ostane uporediv sa drugim "kalendarski dan" poljima (npr. Income.date je
// stvaran trenutak, ne dan - zato se OVDE prvo svodi na dan pre upisa/pretrage keša).
export function beogradskiDanKaoUtcDate(trenutak: Date): Date {
  return new Date(`${beogradskiDan(trenutak)}T00:00:00.000Z`);
}

// true ako je trazeniDan (Beograd) POSLE danasnjeg dana (Beograd) - string poređenje "YYYY-MM-DD" je
// hronološki tačno bez ikakve dodatne parsiranja.
export function jeUBuducnosti(trazeniDan: Date, sada: Date = new Date()): boolean {
  return beogradskiDan(trazeniDan) > beogradskiDan(sada);
}

// DD.MM.YYYY. - format koji NBS webapp traži u query parametru "Date" (videti Korak 9h Faza 1,
// IndexByDate?Date=11.12.2026.).
export function datumZaNbsUpit(dan: Date): string {
  const [godina, mesec, dnevni] = beogradskiDan(dan).split("-");
  return `${dnevni}.${mesec}.${godina}.`;
}

// YYYY-MM-DD - format koji agregator kurs.resenje.org traži u putanji (/api/v1/rates/{datum}).
export function datumZaResenjeUpit(dan: Date): string {
  return beogradskiDan(dan);
}
