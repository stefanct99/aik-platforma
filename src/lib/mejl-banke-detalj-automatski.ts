// Mejlovi banke, Korak 6d ("detalj mejla u statusu 'Poslato automatski'", Mb10/Mb11/PhMb10/PhMb11) - čista
// logika (bez baze, bez React-a) za KOMPOZICIJU prikaza kad je mejl poslat AUTOMATSKI: koje kartice/dugme
// se prikazuju (zavisi od UZROKA slanja i da li je naložena prodaja deviza) i stanje kartice "Prodaja
// deviza"/Istorije dok kurs još nije poznat. Zamenjuje privremeni prikaz iz Koraka 6c (deljen sa ručnim
// odobravanjem, poslato_banci - taj ostaje nepromenjen). Testirano u mejl-banke-detalj-automatski.test.ts.
import { odrediUzrokAutoSlanja, type KlijentAutoSendMode, type UzrokAutoSlanja } from "./mejl-banke-podesavanja";
import type { IstorijaStavka } from "./mejl-banke-odobri";

export type UzrokPrikaza = {
  uzrok: UzrokAutoSlanja;
  // true kad uzrok NIJE zabeležen na samom mejlu (stariji red, poslat pre Koraka 6d) i zato je IZVEDEN iz
  // trenutnog stanja klijenta - zadatak tačka 1, "za starije redove ... napiši mi to u izveštaju".
  izveden: boolean;
};

// Uzrok automatskog slanja ZA PRIKAZ - prvo traži zabeleženu vrednost na stavci Istorije ("Poslato
// automatski", videti izgradiIstorijuAutomatski), pada na TRENUTNO stanje klijenta kad nije zabeležena.
// Kasnija promena podešavanja klijenta NAMERNO ne menja zabeleženu vrednost (zadatak: "promena podešavanja
// posle slanja NE menja prikaz uzroka starog slanja").
export function odrediUzrokPrikaza(
  istorija: IstorijaStavka[] | null,
  trenutniKlijentMode: KlijentAutoSendMode,
): UzrokPrikaza {
  const zabelezen = istorija?.find((s) => s.uzrok != null)?.uzrok;
  if (zabelezen) return { uzrok: zabelezen, izveden: false };
  return { uzrok: odrediUzrokAutoSlanja(trenutniKlijentMode), izveden: true };
}

export type KompozicijaAutomatskogSlanja = {
  uzrok: UzrokAutoSlanja;
  uzrokIzveden: boolean;
  // Kartica "Slanje" (gore dugme je odvojeno - uvek postoji, samo menja tekst/href) - SAMO za opšte
  // podešavanje (zadatak tačka 1).
  prikaziSlanjeKarticu: boolean;
  // Kartica "Prodaja deviza" + stavka "Devize prodate" u Istoriji - SAMO kad je prodaja naložena (tačka 2).
  imaFxProdaju: boolean;
  // Relevantno SAMO kad imaFxProdaju - da li su fxKurs/fxDobijenoRsd već upisani (STANJE kartice ispod).
  kursPoznat: boolean;
};

export function odrediKompozicijuAutomatskogSlanja(
  mejl: {
    istorija: IstorijaStavka[] | null;
    fxProdatoAmount: number | null;
    fxKurs: number | null;
    fxDobijenoRsd: number | null;
  },
  trenutniKlijentMode: KlijentAutoSendMode,
): KompozicijaAutomatskogSlanja {
  const { uzrok, izveden } = odrediUzrokPrikaza(mejl.istorija, trenutniKlijentMode);
  return {
    uzrok,
    uzrokIzveden: izveden,
    prikaziSlanjeKarticu: uzrok === "opste",
    imaFxProdaju: mejl.fxProdatoAmount != null,
    kursPoznat: mejl.fxKurs != null && mejl.fxDobijenoRsd != null,
  };
}

export type IstorijaProdajeDevizaStavka = {
  label: string;
  at: string | null; // null = bez vremena (kurs još nepoznat, "Čekam kurs od banke")
  popunjeno: boolean; // false = prazan (neispunjen) kružić
};

// Istorija kartice "Prodaja deviza" (Korak 6d) - POSEBNA od generičke IstorijaKartica/mejl.istorija
// (ta ostaje nepromenjena za ručno odobravanje, gde je kurs već poznat u trenutku slanja) - ovde se
// RAČUNA pri svakom prikazu iz trenutnog stanja (fxKurs/fxDobijenoRsd), ne iz zamrznutog zapisa, pošto se
// kurs saznaje NAKNADNO (van ovog koraka). "Devize prodate" koristi kursZabelezenAt (BankEmail.updatedAt -
// najbliža stvarna oznaka vremena bez nove migracije, videti izveštaj) kad je kurs poznat.
export function istorijaProdajeDeviza(ulaz: {
  sentAt: Date;
  kursPoznat: boolean;
  kursZabelezenAt: Date;
}): IstorijaProdajeDevizaStavka[] {
  return [
    { label: "Poslato banci", at: ulaz.sentAt.toISOString(), popunjeno: true },
    ulaz.kursPoznat
      ? { label: "Devize prodate", at: ulaz.kursZabelezenAt.toISOString(), popunjeno: true }
      : { label: "Čekam kurs od banke", at: null, popunjeno: false },
  ];
}
