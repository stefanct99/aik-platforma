// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8/PhMb8) - čista logika (bez baze, bez React-a):
// validacija forme, razrešavanje "nasledi" u efektivno stanje za prekidače po klijentu. Testirano u
// mejl-banke-podesavanja.test.ts.

export type AutoSendMode = "ask" | "auto";
// Isto kao Client.autoSendMode (Korak 8a) - "nasledi" ovde ima smisla SAMO na nivou klijenta (opšti izbor
// firme ne može da nasledi samog sebe, zato Business.autoSendMode iznad koristi uži AutoSendMode).
export type KlijentAutoSendMode = "nasledi" | "ask" | "auto";

export type GreskePodesavanjaSlanja = {
  autoSendMode?: string;
  sifraOsnova?: string;
};

// Validacija forme Mb8 (zadatak tačka 2): autoSendMode mora biti tačno jedna od dozvoljenih vrednosti
// (forma šalje tekst, ne enum - server nikad ne veruje klijentu).
// Korak 9k: fxMode/fxSellPercent su UKLONJENI odavde - izbor "šta radim sa devizama" se od 9i-2 pravi pri
// odobravanju (ili kroz "Prodaj devize"), ovaj ekran više ništa ne odlučuje o tome (videti izveštaj).
export function validirajPodesavanjaSlanja(ulaz: { autoSendMode: string }): GreskePodesavanjaSlanja {
  const greske: GreskePodesavanjaSlanja = {};
  if (ulaz.autoSendMode !== "ask" && ulaz.autoSendMode !== "auto") {
    greske.autoSendMode = "Neispravan izbor.";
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
// istaknutoj kutiji, ŽIVO prati trenutni izbor u prozoru.
// Korak 9k: prozor više NE nudi izbor "šta radim sa devizama" (kartica je uklonjena - taj izbor se od
// 9i-2 pravi pri odobravanju/kroz "Prodaj devize"), zato ova funkcija više ne prima fxMode - "auto" dobija
// JEDAN fiksan tekst (raw HTML Mb9/PhMb9), "ask" zadržava dosadašnji tekst grane koja NIJE zavisila od
// fxMode (grana "ask"+"prodaj_sve" je obrisana zajedno sa izborom koji ju je proizvodio).
export function tekstPregledaOdluke(autoSendMode: AutoSendMode): string {
  if (autoSendMode === "auto") {
    return "Kad banka javi priliv, pročitam mejl, popunim dokumenta i pošaljem ih banci. Dobiješ mejl kad je gotovo. Devize ostaju na deviznom računu dok ih ti ne prodaš.";
  }
  return "Kad banka javi priliv, pripremim dokumenta i sačekam tvoje odobrenje. Devizni priliv ostaje na računu dok ne odlučiš da li i koliko prodaješ.";
}
