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

function domenAdrese(adresa: string): string {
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

export type RezultatProvereAutoSlanja = { ok: true } | { ok: false; razlog: string };

// Uslovi 2-4 iz zadatka tačka A (uslov 1 garantovan pozivaocem, uslov 5 je DB provera - videti vrh fajla).
export function proveriUsloveAutoSlanja(ulaz: {
  amount: number | null;
  currency: string | null;
  invoiceId: string | null;
  replyTo: string;
  senderEmail: string;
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
  raspored: "raspored priliva",
  prodaja: "nalog za prodaju deviza",
};

function nabrojiSpisak(stavke: string[]): string {
  if (stavke.length === 0) return "";
  if (stavke.length === 1) return stavke[0];
  return `${stavke.slice(0, -1).join(", ")} i ${stavke[stavke.length - 1]}`;
}

export function spisakPrilogaTekst(ulaz: { invoiceNumber: string | null; fxProdatoAmount: number | null }): string {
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
    const spisak = spisakPrilogaTekst({ invoiceNumber: ulaz.invoiceNumber, fxProdatoAmount: ulaz.fxProdatoAmount });
    nove.push(`Pripremio sam ${spisak}.`);
    nove.push("Poslao sam sve banci na adresu iz mejla.");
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
