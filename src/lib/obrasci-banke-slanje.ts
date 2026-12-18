// Korak "Mejlovi banke 8h" (zadatak tačka 2) - prikuplja STVARNE podatke firme/naloga/fakture/potpisa i
// poziva popuni-za-bankemail.ts da napravi PRAVE popunjene PDF-ove (Obaveštenje + Zahtev, Zahtev samo za
// devizni priliv) - koristi SAMO server akcija pri slanju (actions.ts). Pregled (.../pregled/route.ts)
// radi SVOJU, nezavisnu pripremu (jedan obrazac po pozivu, partija knjizenja iz upit parametra pre nego
// što je sačuvana) - ali oba mesta zovu ISTE popuni-za-bankemail.ts funkcije, pa pregled i ono što se
// zaista šalje nikad ne mogu da se razlikuju u LOGICI popune, samo u IZVORU partije knjiženja (zadatak:
// "server pri slanju UVEK iznova pravi PDF iz SAČUVANE vrednosti, nikad iz pregledača").
import { getBusinessForUser } from "./business";
import { getAccountsForUser } from "./bank-accounts";
import { getInvoiceForUser } from "./invoices";
import { nadjiPotpisFirme } from "./potpis-db";
import { ucitajPrilogObrascaZaMejl } from "./obrasci-banke-prilog-db";
import { popuniPravoObavestenje, popuniPraviZahtev } from "./obrasci/popuni-za-bankemail";
import { nazivFajlaPriloga } from "./mejl-banke-odobri";

type MejlZaPopunu = {
  id: string;
  currency: string | null;
  amount: number | null;
  invoice: { id: string; number: string } | null;
};

export type PrilogZaSlanje = { naziv: string; bajtovi: Buffer };
export type RezultatPripremePriloga = { ok: true; prilozi: PrilogZaSlanje[] } | { ok: false; razlog: string };

// Korak 8h NASTAVAK 3 (zadatak tačka 2, Odluka): dokument koji aplikacija SAMA pravi se NIKAD ne šalje
// banci - ni kao bajtovi, ni kao ime-samo prilog. Kad za priliv ne postoji sačuvan pravi obrazac banke
// (stariji priliv pre 8h, obrazac nije prepoznat, ili nijedan nije ni priložen), pripremiPravePrilogeZaSlanje
// vraća OVAJ specifičan razlog - pozivalac (odobriISaljiAction) ga prepoznaje i mejl prelazi na "Treba
// pomoć" (postojeći ekran/stil poruke) UMESTO slanja, nikad generičku grešku.
export const RAZLOG_NEMA_OBRASCA = "Banka nije poslala prepoznatljiv obrazac za ovaj priliv.";

// Korak 8h ISPRAVKE (zadatak tačka 1): BEZ sačuvanog potpisa firme se obrazac NIKAD ne šalje banci tiho bez
// potpisa - odobravanje/slanje se blokira, korisnik dobija jasnu poruku gde da ga doda (isti stil kao
// RAZLOG_NEMA_OBRASCA iznad: pozivalac vraća opstaGreska, mejl ostaje ceka_odobrenje).
export const RAZLOG_NEMA_POTPISA =
  "Firma nema sačuvan potpis - dodaj ga u Mejlovi banke → Podešavanja → Obrasci za banku pre slanja.";

export async function pripremiPravePrilogeZaSlanje(
  userId: string,
  mejl: MejlZaPopunu,
  partijaKnjizenja: string | null,
  // Korak 9i-2 (zamenjuje raniju odluku "UVEK pun iznos priliva, bez obzira na fxProdatoAmount/fxMode" -
  // Zahtev sad prati IZBOR korisnika na ekranu odobravanja): null = "Samo proknjiži", Zahtev se NE pravi
  // niti prilaže. Non-null = iznos koji korisnik prodaje (ceo priliv ili deo, već validiran kod pozivaoca).
  fxProdatoAmount: number | null,
): Promise<RezultatPripremePriloga> {
  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, razlog: "Firma ne postoji." };

  const jeDinarski = mejl.currency === "RSD";

  // Korak 8h NASTAVAK 3 (zadatak tačka 2, Odluka): BEZ sačuvanog pravog PDF priloga banke (stariji priliv
  // pre 8h, obrazac nije prepoznat, ili nijedan nije ni priložen) nema šta da se popuni - mejl se NE šalje
  // (ni imitiranim dokumentom, ni ime-samo prilogom), nego ide u "Treba pomoć" (pozivalac prepoznaje
  // RAZLOG_NEMA_OBRASCA i radi tu tranziciju). Ingestioni gate (mejl-banke-obrada-db.ts) ovo već sprečava
  // za NOVE prilive - ova provera ostaje kao odbrana za stariju/legacy podatke.
  const bajtoviObavestenja = await ucitajPrilogObrascaZaMejl(userId, mejl.id);
  if (!bajtoviObavestenja) return { ok: false, razlog: RAZLOG_NEMA_OBRASCA };
  if (mejl.amount == null) return { ok: false, razlog: "Iznos priliva nije poznat." };

  // Korak 8h ISPRAVKE (zadatak tačka 1): proveravamo TEK posle obrasca/iznosa - bez priloga/iznosa nema šta
  // da se popuni bez obzira na potpis, pa taj (stariji) razlog ostaje prvi kad oba nedostaju.
  const potpisPng = await nadjiPotpisFirme(userId);
  if (!potpisPng) return { ok: false, razlog: RAZLOG_NEMA_POTPISA };

  let brojFakture: string | null = null;
  let godinaFakture: string | null = null;
  if (mejl.invoice) {
    const faktura = await getInvoiceForUser(userId, mejl.invoice.id);
    if (faktura) {
      brojFakture = faktura.number;
      godinaFakture = String(faktura.issueDate.getFullYear());
    }
  }

  const rezultatObavestenja = await popuniPravoObavestenje({
    bajtovi: bajtoviObavestenja,
    jeDinarski,
    sifraOsnova: biznis.sifraOsnova,
    brojFakture,
    godinaFakture,
    netoIznosPara: mejl.amount,
    partijaKnjizenja: jeDinarski ? partijaKnjizenja : null,
    potpisPng,
  });
  if (!rezultatObavestenja.ok) return { ok: false, razlog: rezultatObavestenja.razlog };
  const nazivRaspored = nazivFajlaPriloga("raspored", mejl.invoice?.number ?? null);

  const prilozi: PrilogZaSlanje[] = [{ naziv: nazivRaspored, bajtovi: rezultatObavestenja.pdf }];

  // Korak 9i-2 (zadatak tačka 1): Zahtev se pravi SAMO kad je korisnik izabrao prodaju ("Prodaj ceo
  // iznos"/"Prodaj deo" - fxProdatoAmount non-null) - "Samo proknjiži" (null) nikad ne prilaže Zahtev.
  if (!jeDinarski && fxProdatoAmount != null) {
    if (!mejl.currency) return { ok: false, razlog: "Valuta priliva nije poznata." };
    // Korak 8h ISPRAVKE (zadatak tačka 5): kontakt telefon na Zahtevu dolazi iz Business.phone - bez njega
    // nema šta da se upiše, pa se devizno slanje blokira (isti stil/mesto kao RAZLOG_NEMA_POTPISA iznad).
    if (!biznis.phone?.trim()) {
      return {
        ok: false,
        razlog: "Firmi nedostaje telefon - unesi ga u Podešavanja → Profil i firma pre slanja deviznog priliva.",
      };
    }
    const racuni = await getAccountsForUser(userId);
    const devizniRacun =
      racuni.find((r) => r.type === "devizni" && r.currency === mejl.currency) ??
      racuni.find((r) => r.type === "devizni" && r.isDefault) ??
      null;
    const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;

    const rezultatZahteva = await popuniPraviZahtev({
      naziv: biznis.name,
      telefon: biznis.phone,
      maticniBroj: biznis.mb,
      iznosPara: fxProdatoAmount,
      valuta: mejl.currency,
      deviznRacun: devizniRacun?.iban ?? null,
      tekuciRacun: rsdRacun?.number ?? null,
      datum: new Date(),
      potpisPng,
    });
    if (!rezultatZahteva.ok) return { ok: false, razlog: rezultatZahteva.razlog };
    prilozi.push({ naziv: nazivFajlaPriloga("prodaja", mejl.invoice?.number ?? null), bajtovi: rezultatZahteva.pdf });
  }

  return { ok: true, prilozi };
}
