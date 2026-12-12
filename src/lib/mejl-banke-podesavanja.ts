// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8/PhMb8) - čista logika (bez baze, bez React-a):
// validacija forme, razrešavanje "nasledi" u efektivno stanje za prekidače po klijentu. Testirano u
// mejl-banke-podesavanja.test.ts.

export type AutoSendMode = "ask" | "auto";
export type FxMode = "proknjizi" | "prodaj_deo" | "prodaj_sve";
// Isto kao Client.autoSendMode (Korak 8a) - "nasledi" ovde ima smisla SAMO na nivou klijenta (opšti izbor
// firme ne može da nasledi samog sebe, zato Business.autoSendMode iznad koristi uži AutoSendMode).
export type KlijentAutoSendMode = "nasledi" | "ask" | "auto";

export type GreskePodesavanjaSlanja = {
  autoSendMode?: string;
  fxMode?: string;
  fxSellPercent?: string;
  sifraOsnova?: string;
};

// Validacija forme Mb8 (zadatak tačka 2): autoSendMode/fxMode moraju biti tačno jedna od dozvoljenih
// vrednosti (forma šalje tekst, ne enum - server nikad ne veruje klijentu). fxSellPercent je obavezan i
// ceo broj 1-100 SAMO kad je fxMode "prodaj_deo" - u svakom drugom slučaju se NE proverava (poziva se
// null bez obzira šta je poslato, videti ocisciFxSellPercent ispod).
export function validirajPodesavanjaSlanja(ulaz: {
  autoSendMode: string;
  fxMode: string;
  fxSellPercent: number | null;
}): GreskePodesavanjaSlanja {
  const greske: GreskePodesavanjaSlanja = {};
  if (ulaz.autoSendMode !== "ask" && ulaz.autoSendMode !== "auto") {
    greske.autoSendMode = "Neispravan izbor.";
  }
  if (ulaz.fxMode !== "proknjizi" && ulaz.fxMode !== "prodaj_deo" && ulaz.fxMode !== "prodaj_sve") {
    greske.fxMode = "Neispravan izbor.";
  }
  if (ulaz.fxMode === "prodaj_deo") {
    const p = ulaz.fxSellPercent;
    if (p == null || !Number.isInteger(p) || p < 1 || p > 100) {
      greske.fxSellPercent = "Unesi ceo broj od 1 do 100.";
    }
  }
  return greske;
}

// Šifra osnova (Korak 8f, Mb16/PhMb16) - upisuje se na obaveštenje o prilivu (src/lib/obrasci/), zato mora
// biti tačno 3 cifre (format koji banka očekuje), ništa drugo - isto pravilo za nov unos i za podrazumevanu
// vrednost "302" (Business.sifraOsnova).
export function validirajSifruOsnova(sifraOsnova: string): string | undefined {
  if (!/^\d{3}$/.test(sifraOsnova)) return "Unesi tačno 3 cifre.";
  return undefined;
}

// "Koliko prodajem" ima smisla SAMO uz fxMode="prodaj_deo" (zadatak: "procenat je jedini način delimične
// prodaje") - svaka druga vrednost fxMode čuva ovo polje kao null, čak i ako forma pošalje broj (npr.
// korisnik je prebacio na "Prodaj sve automatski" posle kucanja procenta) - sprečava da zastarela
// vrednost tiho ostane u bazi i izgleda primenjena kad nije.
export function ocisciFxSellPercent(fxMode: FxMode, fxSellPercent: number | null): number | null {
  return fxMode === "prodaj_deo" ? fxSellPercent : null;
}

// Izuzeci po klijentu (Mb8, zadatak - odluka vlasnika): prekidač prikazuje EFEKTIVNO stanje. "nasledi" se
// razrešava preko opšteg izbora firme - opšte "auto" znači uključen, opšte "ask" znači isključen. "ask"/
// "auto" na klijentu su već eksplicitni izuzeci, nezavisni od opšteg izbora.
export function efektivnoAutoSendKlijenta(opsteAutoSendMode: AutoSendMode, klijent: KlijentAutoSendMode): boolean {
  if (klijent === "nasledi") return opsteAutoSendMode === "auto";
  return klijent === "auto";
}

// Uzrok automatskog slanja (Korak 6d, Mb10/Mb11 - "Slanje" kartica/gornje dugme zavise od ovoga): jedini
// način da efektivnoAutoSendKlijenta iznad vrati true je (1) klijent eksplicitno "auto" (izuzetak, bez
// obzira na opšti izbor) ili (2) klijent "nasledi" DOK je opšti izbor firme "auto" (opšte podešavanje) -
// "ask" na klijentu nikad ne vodi do slanja, zato nije razmatran ovde.
export type UzrokAutoSlanja = "opste" | "izuzetak";

export function odrediUzrokAutoSlanja(klijent: KlijentAutoSendMode): UzrokAutoSlanja {
  return klijent === "auto" ? "izuzetak" : "opste";
}

// Podnaslov prekidača (Mb8 raw HTML: "Šaljem automatski" / "Tražim odobrenje") - ISTI tekst, izveden iz
// efektivnog (ne sirovog) stanja, da se podnaslov uvek slaže sa položajem prekidača.
export function tekstEfektivnogStanja(efektivnoUkljuceno: boolean): string {
  return efektivnoUkljuceno ? "Šaljem automatski" : "Tražim odobrenje";
}

// Mejlovi banke, Korak 6b (Mb9/PhMb9, prozor "Kako da obrađujem mejlove banke?") - rečenica pregleda u
// istaknutoj kutiji, ŽIVO prati trenutni izbor u prozoru (frejm crta samo podrazumevanu kombinaciju
// auto+prodaj_sve - ostale 3 kombinacije su ovde napisane u istom tonu, videti izveštaj). Prozor NE nudi
// "prodaj_deo" (zadatak - nema polja za procenat u prozoru), zato uži tip od FxMode.
export function tekstPregledaOdluke(autoSendMode: AutoSendMode, fxMode: Exclude<FxMode, "prodaj_deo">): string {
  if (autoSendMode === "auto" && fxMode === "prodaj_sve") {
    return "Kad banka javi priliv u evrima, pošaljem joj sva dokumenta i prodam ceo iznos. Dinarski račun se popuni odmah, a ti dobiješ mejl.";
  }
  if (autoSendMode === "auto" && fxMode === "proknjizi") {
    return "Kad banka javi priliv, sam pripremim i pošaljem dokumenta banci. Devizni priliv ostaje na računu, a ti dobiješ mejl kad je gotovo.";
  }
  if (autoSendMode === "ask" && fxMode === "prodaj_sve") {
    return "Kad banka javi priliv u evrima, pripremim dokumenta i sačekam tvoje odobrenje. Čim odobriš, prodam ceo iznos i dinarski račun se odmah popuni.";
  }
  return "Kad banka javi priliv, pripremim dokumenta i sačekam tvoje odobrenje. Devizni priliv ostaje na računu dok ne odlučiš da li i koliko prodaješ.";
}
