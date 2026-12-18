// Mejlovi banke, Korak 6c ("automatska obrada (srž)") - čista logika (bez baze, bez React-a) za uslove
// pod kojima se mejl banke šalje BEZ ljudskog klika. Testirano u mejl-banke-auto-slanje.test.ts.
//
// Uslov "mejl je kind priliv i status ceka_odobrenje" (zadatak tačka A, stavka 1) NIJE ovde - garantovan je
// JEDINIM mestom pozivanja (mejl-banke-obrada-db.ts, obradiMejlBanke, odmah pošto status postane
// ceka_odobrenje), zato se ne ponovo proverava. Uslov "limit 10/sat" (stavka 5) zahteva bazu - u
// mejl-banke-auto-slanje-db.ts.
import { izracunajProdajuDeviza } from "./mejl-banke-dokumenti";
import type { FxMode, UzrokAutoSlanja } from "./mejl-banke-podesavanja";
import { izracunajPrilozi, type IstorijaStavka, type NazivPriloga } from "./mejl-banke-odobri";

export const NAJVISE_AUTOMATSKIH_SLANJA_NA_SAT = 10;

// Tačno JEDAN email-token u tekstu (zadatak tačka A4: "ne prihvataj višestruke adrese"). Traži se u CELOM
// tekstu (ne samo unutar "<...>") - ime koje LAŽIRA drugu adresu (npr. "prava@banka.rs <lazna@zlo.rs>")
// samim tim postaje DRUGO poklapanje, pa se i taj slučaj odbija bez posebne grane za to.
const EMAIL_TOKEN = /[^\s<>,;"]+@[^\s<>,;"]+/g;

export function jedinstvenaAdresaIzTeksta(tekst: string): string | null {
  const poklapanja = tekst.match(EMAIL_TOKEN);
  if (!poklapanja || poklapanja.length !== 1) return null;
  return poklapanja[0];
}

// Izvezeno (Korak 8g verifikacija, zadatak tačka 3a) - bank-emails-odobri-db.ts koristi ISTU funkciju da
// zapamti domen banke pri ručnom slanju (Business.confirmedBankDomains), da "potvrđen domen" znači TAČNO
// isto ovde i tamo.
export function domenAdrese(adresa: string): string {
  return adresa.trim().toLowerCase().split("@").pop() ?? "";
}

// Striktno poređenje domena (zadatak tačka A4), BEZ "sadrži" - odbacuje subdomen-trikove
// (erstebank.rs.evil.com), ubačen crtica (erste-bank.rs) i punycode/IDN lažnjake, sve kroz istu proveru
// (string različitog zapisa je prosto različit string), bez posebne logike za svaki slučaj.
export function adreseSePoklapaju(replyTo: string, senderEmail: string): boolean {
  const adresa = jedinstvenaAdresaIzTeksta(replyTo);
  if (!adresa) return false;
  const domenSendera = domenAdrese(senderEmail);
  return domenSendera !== "" && domenAdrese(adresa) === domenSendera;
}

// Korak 9i-1 (ZAMENJUJE izvediAdresuZaObrazac iz Koraka 8g): adresa primaoca obrasca se VIŠE NIKAD ne
// pogađa lepljenjem izmišljenog lokalnog dela ("devizniprilivi@"/"nbnerezidni@") na domen - to je radilo
// za Erste (slučajno se poklopilo), ali generalizuje JEDNU banku na sve, a "nbnerezidni@" nije bilo
// potvrđeno nijednim stvarnim bankinim tekstom (videti izveštaj Koraka 9i). Adresa se sad ČITA, ovim
// TAČNIM redosledom, bez ikakvog pogađanja lokalnog dela:
//   (a) adresa za TRAŽENU ulogu (devizni/dinarski/prodaja) koju je AI pročitao iz tela mejla ili PDF-a;
//   (b) Reply-To zaglavlje mejla, ako postoji;
//   (c) ništa od toga - {ok:false}, mejl ide u "Treba pomoć" (pozivalac SME da pokaže pošiljaočevu adresu
//       kao NEPOTVRĐEN predlog za ručni unos na ekranu odobravanja, ali to nikad ne menja ovaj rezultat
//       niti dozvoljava automatsko slanje - videti mejl-banke-obrada-db.ts).
// Bezbednosna provera (zadatak tačka 3): KANDIDAT (a ili b, koji god je prvi naveden) se prihvata SAMO
// ako mu je domen ISTI kao domen pošiljaoca ILI je taj domen već ranije ručno potvrđen za tu banku
// (Business.confirmedBankDomains) - u suprotnom {ok:false} ODMAH (bez pokušaja sledećeg izvora u nizu),
// nikad tiho slanje na nepoznat domen. Ovo namerno NE "preskače" na sledeći izvor kad prvi navedeni
// kandidat postoji ali ne prođe proveru domena - tekst mejla koji EKSPLICITNO traži slanje na sumnjivu
// adresu je sam po sebi razlog za ljudski pregled (pokušaj podmetanja), ne razlog da se tiho proba druga
// adresa (dokazano testom u mejl-banke-obrada-db.test.ts/mejl-banke-auto-slanje.test.ts).
export type RezultatIzboraAdreseZaSlanje = { ok: true; adresa: string } | { ok: false };

export function izaberiAdresuZaSlanje(ulaz: {
  adresaIzTeksta: string | null;
  replyToZaglavlje: string | null;
  senderEmail: string;
  confirmedBankDomains: string[];
}): RezultatIzboraAdreseZaSlanje {
  const domenPosiljaoca = domenAdrese(ulaz.senderEmail);
  const potvrdjeniDomeni = ulaz.confirmedBankDomains.map((d) => d.toLowerCase());

  for (const sirovKandidat of [ulaz.adresaIzTeksta, ulaz.replyToZaglavlje]) {
    if (!sirovKandidat || !sirovKandidat.trim()) continue;
    const kandidat = jedinstvenaAdresaIzTeksta(sirovKandidat);
    // Navedeno, ali NIJE tačno jedna adresa (prazno/više tokena) - ne pogađa se, ne proba se sledeći izvor.
    if (!kandidat) return { ok: false };
    const domenKandidata = domenAdrese(kandidat);
    if (domenKandidata && (domenKandidata === domenPosiljaoca || potvrdjeniDomeni.includes(domenKandidata))) {
      return { ok: true, adresa: kandidat };
    }
    // Adresa navedena, ali domen nepoznat/nepotvrđen - STANI ovde (ne proba se sledeći izvor u nizu).
    return { ok: false };
  }
  // Ni tekst ni Reply-To zaglavlje nisu naveli nijednu adresu.
  return { ok: false };
}

export type RezultatProvereAutoSlanja = { ok: true } | { ok: false; razlog: string };

// Uslovi 2-4 iz zadatka tačka A (uslov 1 garantovan pozivaocem, uslov 5 je DB provera - videti vrh fajla).
//
// Korak 8g, zadatak tačka 4 (dopunjeni uslovi za automatsko slanje OBRASCA, isti prekidač "Šaljem
// automatski" - Mb16/19 - koji ovu funkciju već poziva preko pokusajAutomatskoSlanje, NEMA novog
// prekidača): "svi obavezni podaci popunjeni" -> šifra osnova neprazna; "dinarski ima partiju knjiženja"
// -> partija se unosi SAMO ručno na ekranu odobravanja (nema drugog izvora, videti
// mejl-banke-odobri.ts/OdobriDesktop.tsx), pa dinarski priliv NIKAD ne može da ispuni ovaj uslov
// automatski - zato se ovde direktno odbija, bez pokušaja da se partija pogodi/izmisli. "domen banke
// utvrđen" nije poseban uslov OVDE - garantovan je pozivaocem (mejl-banke-obrada-db.ts), isto kao uslov 1
// u komentaru iznad (status postaje ceka_odobrenje samo kad je domen već uspešno izveden).
export function proveriUsloveAutoSlanja(ulaz: {
  amount: number | null;
  currency: string | null;
  invoiceId: string | null;
  replyTo: string;
  senderEmail: string;
  sifraOsnova: string;
  confirmedBankDomains: string[];
}): RezultatProvereAutoSlanja {
  if (ulaz.amount == null || !ulaz.currency) {
    return { ok: false, razlog: "Nisam poslao automatski: iznos ili valuta priliva nisu prepoznati." };
  }
  if (!ulaz.invoiceId) {
    return { ok: false, razlog: "Nisam poslao automatski: priliv nije povezan sa fakturom." };
  }
  if (!adreseSePoklapaju(ulaz.replyTo, ulaz.senderEmail)) {
    return { ok: false, razlog: "Nisam poslao automatski: adresa za odgovor se razlikuje od adrese pošiljaoca." };
  }
  // Korak 8g verifikacija (zadatak tačka 3a) - domen banke mora biti VEĆ ručno potvrđen (bar jednom ranije
  // odobreno slanje sa tog domena), nikad na domen viđen prvi put, čak i kad su sve ostale provere prošle.
  // Posle adreseSePoklapaju iznad, domen pošiljaoca == domen adrese za odgovor - svejedno koji se proverava.
  const domen = domenAdrese(ulaz.senderEmail);
  if (!ulaz.confirmedBankDomains.map((d) => d.toLowerCase()).includes(domen)) {
    return {
      ok: false,
      razlog: `Nisam poslao automatski: domen banke (${domen}) još nije ručno potvrđen - prvi priliv sa ove banke mora ići kroz ručno odobravanje.`,
    };
  }
  if (!ulaz.sifraOsnova.trim()) {
    return { ok: false, razlog: "Nisam poslao automatski: šifra osnova nije popunjena u podešavanjima." };
  }
  if (ulaz.currency === "RSD") {
    return { ok: false, razlog: "Nisam poslao automatski: dinarski priliv zahteva partiju knjiženja, koju ne mogu popuniti bez ručnog unosa." };
  }
  return { ok: true };
}

export const RAZLOG_LIMIT = "Nisam poslao automatski: dostignut je limit od 10 automatskih slanja na sat.";
export const RAZLOG_SLANJE_NIJE_USPELO = "Automatsko slanje nije uspelo.";

// Prodaja deviza (zadatak tačka C): dinarski priliv NIKAD nema prodaju. "proknjizi" = bez prodaje,
// "prodaj_sve" = ceo iznos, "prodaj_deo" = fxSellPercent% (zaokruženo na najmanju jedinicu valute - para/
// centi su celi brojevi, isto kao svuda u projektu za novac).
export function izracunajFxProdajuAutomatski(
  fxMode: FxMode,
  fxSellPercent: number | null,
  amount: number,
  currency: string,
): number | null {
  if (currency === "RSD") return null;
  if (fxMode === "prodaj_sve") return amount;
  if (fxMode === "prodaj_deo" && fxSellPercent != null) return Math.round((amount * fxSellPercent) / 100);
  return null;
}

// Istorija automatskog slanja (zadatak tačka B: "u Istoriji piše 'Poslato automatski'") - 3 stavke umesto
// 4 iz izgradiIstoriju (mejl-banke-odobri.ts): nema ljudskog klika, zato nema "Ti si odobrio slanje", a
// "Poslato na {adresa}" i "Poslato automatski" se spajaju u JEDNU stavku istog imena kao u zadatku.
// Korak 6d, tačka 1: "uzrok" (opšte podešavanje / izuzetak klijenta) se ovde TRAJNO beleži na POSLEDNJOJ
// stavci ("Poslato automatski", trenutak same odluke) - kasnija promena podešavanja klijenta NE menja ovaj
// zapis (zadatak: "promena podešavanja posle slanja NE menja prikaz uzroka starog slanja"). Mb10/Mb11
// detalj (mejl-banke-detalj-automatski.ts) čita OVO polje, sa padom na trenutno stanje klijenta za starije
// redove koji ga nemaju.
export function izgradiIstorijuAutomatski(ulaz: { receivedAt: Date; sada: Date; uzrok: UzrokAutoSlanja }): IstorijaStavka[] {
  return [
    { label: "Mejl banke je stigao", at: ulaz.receivedAt.toISOString() },
    { label: "Pripremio sam dokumenta", at: ulaz.receivedAt.toISOString() },
    { label: "Poslato automatski", at: ulaz.sada.toISOString(), uzrok: ulaz.uzrok },
  ];
}

// Spisak priloženih dokumenata u akuzativu ("fakturu", "raspored priliva", "nalog za prodaju deviza") -
// za rečenice "Šta sam uradio" ispod (Korak 6d). Isti redosled/uslovi kao izracunajPrilozi (deljeno sa
// ručnim odobravanjem) - samo drugačiji padež teksta (NAZIV_TABA u mejl-banke-odobri.ts je imenovanje taba
// na ekranu, nominativ: "Faktura"/"Raspored priliva"/"Prodaja deviza").
const NAZIV_AKUZATIV: Record<NazivPriloga, string> = {
  faktura: "fakturu",
  raspored: "obaveštenje o prilivu",
  prodaja: "zahtev za prodaju deviza",
};

function nabrojiSpisak(stavke: string[]): string {
  if (stavke.length === 0) return "";
  if (stavke.length === 1) return stavke[0];
  return `${stavke.slice(0, -1).join(", ")} i ${stavke[stavke.length - 1]}`;
}

export function spisakPrilogaTekst(ulaz: { invoiceNumber: string | null; jeDinarski: boolean }): string {
  return nabrojiSpisak(izracunajPrilozi(ulaz).map((vrsta) => NAZIV_AKUZATIV[vrsta]));
}

// "Šta sam uradio" pri AUTOMATSKOM slanju (Korak 6d, SADRŽAJ zadatka) - POSEBNA funkcija, NE deljena sa
// dopuniStaSamUradio (mejl-banke-odobri.ts, ručno odobravanje) iako su slične: Mb10/Mb11 traže drugačiji i
// BOGATIJI tekst za devizni priliv (dodatna rečenica "Pripremio sam {dokumenta}", i rečenica za prodaju
// deviza koja NIKAD ne tvrdi da je prodaja izvršena niti pokazuje kurs - banka ga javlja kasnije, zadatak
// tačka iznad "STANJE 'Prodaja deviza'"). Deljena dopuniStaSamUradio ostaje NEDIRNUTA (koristi je i dalje
// ručno odobravanje, actions.ts, gde se - za razliku od automatskog slanja - kurs upisuje odmah).
// Dinarski priliv NAMERNO nema "Poslao sam sve banci na adresu iz mejla" rečenicu - ni Mb10 frejm je nema,
// ide direktno na "Prodaja deviza nije potrebna...".
export function dopuniStaSamUradioAutomatski(ulaz: {
  postojece: string[];
  jeDinarski: boolean;
  invoiceNumber: string | null;
  fxProdatoAmount: number | null;
  fxMode: FxMode;
  fxProcenat: number | null;
}): string[] {
  const nove: string[] = [];
  if (ulaz.jeDinarski) {
    nove.push("Prodaja deviza nije potrebna, jer je priliv u dinarima.");
    nove.push("Ceo iznos knjižim u dinarima i označavam fakturu kao plaćenu.");
  } else {
    const spisak = spisakPrilogaTekst({ invoiceNumber: ulaz.invoiceNumber, jeDinarski: ulaz.jeDinarski });
    nove.push(`Pripremio sam ${spisak}.`);
    nove.push("Poslao sam sve banci na adresu izvedenu iz domena banke.");
    if (ulaz.fxProdatoAmount != null) {
      const koliko = ulaz.fxMode === "prodaj_sve" ? "ceo priliv" : `${Math.round(ulaz.fxProcenat ?? 0)}% priliva`;
      nove.push(`Poslao sam banci nalog da proda ${koliko}. Dinare upisujem kad banka javi kurs.`);
    } else {
      nove.push("Priliv ostaje na deviznom računu, prodaju ne radim jer je tako podešeno.");
      nove.push(`Faktura ${ulaz.invoiceNumber} je označena kao plaćena.`);
    }
  }
  return [...ulaz.postojece, ...nove];
}

// Pomoćna f-ja za dopuniStaSamUradio (mejl-banke-odobri.ts) - isti procenat prodaje kao kod ručnog
// odobravanja (izracunajProdajuDeviza), samo izvučen ovde da se ne duplira na pozivnom mestu.
export function procenatProdaje(amount: number, fxProdatoAmount: number | null): number | null {
  return fxProdatoAmount != null ? izracunajProdajuDeviza(amount, fxProdatoAmount).procenat : null;
}
