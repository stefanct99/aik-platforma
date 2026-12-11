// Mejlovi banke, Korak 6d ("detalj mejla u statusu 'Poslato automatski'", Mb10/Mb11/PhMb10/PhMb11) - čista
// logika (bez baze, bez React-a) za KOMPOZICIJU prikaza kad je mejl poslat AUTOMATSKI: koje kartice/dugme
// se prikazuju (zavisi od UZROKA slanja i da li je naložena prodaja deviza) i stanje kartice "Prodaja
// deviza"/Istorije dok kurs još nije poznat. Testirano u mejl-banke-detalj-automatski.test.ts.
//
// Korak 7a: deo "Prodaja deviza" (odrediKompozicijuProdajeDeviza/istorijaProdajeDeviza ispod) VIŠE NIJE
// ekskluzivno automatski - ručno odobravanje (poslato_banci) ga sad koristi isto (videti
// DetaljMejlaDesktop/Telefon.tsx) jer kurs NIKAD nije poznat u trenutku slanja, ni tu ni tamo. "Uzrok"/
// "prikaziSlanjeKarticu" ostaju ISKLJUČIVO automatski koncept (ručno odobravanje nema "uzrok").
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

export type KompozicijaProdajeDeviza = {
  // Kartica "Prodaja deviza" + stavka "Devize prodate" u Istoriji - SAMO kad je prodaja naložena (tačka 2).
  imaFxProdaju: boolean;
  // Relevantno SAMO kad imaFxProdaju - da li su fxKurs/fxDobijenoRsd već upisani (STANJE kartice ispod).
  kursPoznat: boolean;
};

// Deo "Prodaja deviza" kompozicije (Korak 6d) - IZVUČENO zasebno (Korak 7a, zadatak: "koristi iste
// komponente, ne dupliraj") jer VAŽI ISTO za oba puta slanja (automatski i ručno) - za razliku od
// "uzrok"/"prikaziSlanjeKarticu" ispod, koji su koncept ISKLJUČIVO automatskog puta (ručno odobravanje
// nema "uzrok", korisnik ga je sam kliknuo).
export function odrediKompozicijuProdajeDeviza(mejl: {
  fxProdatoAmount: number | null;
  fxKurs: number | null;
  fxDobijenoRsd: number | null;
}): KompozicijaProdajeDeviza {
  return {
    imaFxProdaju: mejl.fxProdatoAmount != null,
    kursPoznat: mejl.fxKurs != null && mejl.fxDobijenoRsd != null,
  };
}

export type KompozicijaAutomatskogSlanja = KompozicijaProdajeDeviza & {
  uzrok: UzrokAutoSlanja;
  uzrokIzveden: boolean;
  // Kartica "Slanje" (gore dugme je odvojeno - uvek postoji, samo menja tekst/href) - SAMO za opšte
  // podešavanje (zadatak tačka 1).
  prikaziSlanjeKarticu: boolean;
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
    ...odrediKompozicijuProdajeDeviza(mejl),
  };
}

export type IstorijaProdajeDevizaStavka = {
  label: string;
  at: string | null; // null = bez vremena (kurs još nepoznat, "Čekam kurs od banke")
  popunjeno: boolean; // false = prazan (neispunjen) kružić
};

// Istorija kartice "Prodaja deviza" (Korak 6d, od Koraka 7a i za ručno odobravanje) - POSEBNA od
// generičke IstorijaKartica/mejl.istorija (ta se i dalje koristi SAMO kad nema prodaje deviza - dinarski
// priliv ili "proknjizi") - ovde se RAČUNA pri svakom prikazu iz trenutnog stanja (fxKurs/fxDobijenoRsd),
// ne iz zamrznutog zapisa, pošto se kurs saznaje NAKNADNO (van ovog koraka, bilo da je slanje bilo ručno
// ili automatsko). "Kurs upisan" koristi kursZabelezenAt (BankEmail.fxKursZabelezenAt - trenutak
// POTVRDE, Korak 7c; za redove upisane PRE te kolone pozivalac prosleđuje updatedAt, videti izveštaj).
//
// Korak 7b/7c: bankaOdgovorilaAt (opciono, pročitano iz mejl.istorija - vidi
// mejl-banke-odgovor-banke.ts/pronadjiBankaOdgovorilaAt) ubacuje treći, srednji korak "Banka odgovorila"
// kad je bankin odgovor uparen sa ovim nalogom. Dok kurs nije upisan, poslednji korak ima JEDAN od TRI
// teksta (zadatak tačka 3): "Čekam kurs od banke" (još nema odgovora), "Čekam tvoju potvrdu kursa"
// (odgovor uparen, AI je pročitao dosledne vrednosti - Mb13), "Čekam tvoj unos kursa" (odgovor uparen, AI
// NIJE pročitao/nije dosledno - Mb15, procitanoUspesno=false).
export function istorijaProdajeDeviza(ulaz: {
  sentAt: Date;
  kursPoznat: boolean;
  kursZabelezenAt: Date;
  bankaOdgovorilaAt?: string | null;
  procitanoUspesno?: boolean;
}): IstorijaProdajeDevizaStavka[] {
  const stavke: IstorijaProdajeDevizaStavka[] = [{ label: "Poslato banci", at: ulaz.sentAt.toISOString(), popunjeno: true }];
  if (ulaz.bankaOdgovorilaAt) {
    stavke.push({ label: "Banka odgovorila", at: ulaz.bankaOdgovorilaAt, popunjeno: true });
  }
  const labelaCekanja =
    ulaz.bankaOdgovorilaAt == null
      ? "Čekam kurs od banke"
      : ulaz.procitanoUspesno
        ? "Čekam tvoju potvrdu kursa"
        : "Čekam tvoj unos kursa";
  stavke.push(
    ulaz.kursPoznat
      ? { label: "Kurs upisan", at: ulaz.kursZabelezenAt.toISOString(), popunjeno: true }
      : { label: labelaCekanja, at: null, popunjeno: false },
  );
  return stavke;
}
