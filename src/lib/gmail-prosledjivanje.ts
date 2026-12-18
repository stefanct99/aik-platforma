// Mejlovi banke, Korak 9j ("Automatsko prosleđivanje", Mb33/Mb34) - prepoznavanje Gmail-ovog potvrdnog
// mejla za prosleđivanje OBIČNIM pravilima (zadatak tačka 3: "bez AI čitanja"). Taj mejl NIJE mejl banke -
// ne sme da uđe u BankEmail/AI tok (mejl-banke-obrada-db.ts), ne sme da se prikaže u listi ni da postane
// "Treba pomoć" stavka (prijem-mejla-db.ts ga hvata PRE tog toka, videti obradiPrijemMejla).
//
// Pošiljalac: "forwarding-noreply@google.com" - Workday-ov administratorski vodič (doc.workday.com) traži
// da se BAŠ ova adresa dozvoli kao pošiljalac Gmail potvrda prosleđivanja. Arhivirana kopija stvarnog
// mejla (lkml.rescloud.iu.edu/2101.2/01750.html, 2021) potvrđuje oblik: natpis "Gmail Forwarding
// Confirmation - Receive Mail from <adresa>", prikazano ime pošiljaoca "Gmail Team", telo sa redom
// "Confirmation code: <cifre>" (8 cifara u tom primeru). Google nema javnu stranicu sa sirovim
// zaglavljima/telom - zato se kod čita TOLERANTNO (bilo koja razumna dužina cifara, ne tačno 8) umesto da
// se oslanjamo na tačan oblik, isti princip koji zadatak traži ("nekoliko cifara u nizu posle reči
// code/kod").
//
// OTVORENO PITANJE (zadatak tačka 3, SPF/DKIM): prijem mejlova (prijem-mejla-db.ts, CEO modul) nema proveru
// SPF/DKIM pošiljaoca - ko god zna adresu firme za prijem može da pošalje mejl sa lažnim
// "From: forwarding-noreply@google.com" zaglavljem i ubaci izmišljen kod. Posledica je NISKA: kod se
// NIKAD ne koristi da izvrši bilo šta u aplikaciji - samo se prikazuje korisniku koji je već prijavljen u
// SVOJ nalog, koji ga ručno prepisuje u SVOJ Gmail (Gmail, ne mi, proverava da li je kod ispravan). Lažan
// kod u najgorem slučaju navede korisnika da unese pogrešan broj u Gmail (Gmail ga odbija) - ne otvara
// pristup ni ovoj aplikaciji ni tuđem Gmail nalogu. Isto ograničenje već postoji za ceo prijem mejlova
// (oslanja se na domen iz "From" zaglavlja) - nije novo, samo ponovo prijavljeno jer ovaj korak njime
// stvarno nešto upisuje u bazu.
import { izvuciMejlAdresu } from "./inbound-mail";

export const GMAIL_PROSLEDJIVANJE_POSILJALAC = "forwarding-noreply@google.com";

function normalizuj(adresa: string): string {
  return adresa.trim().toLowerCase();
}

// Zadatak tačka 3: "pošiljalac mora da je iz Googleovog domena za prosleđivanje" - proverava se SAMO
// pošiljalac (ne i da li je kod uspešno pročitan) - mejl bez prepoznatljivog koda od OVOG pošiljaoca i
// dalje NE sme da uđe u mejlove banke/AI tok (samo se tiho odbacuje, videti gmail-prosledjivanje-db.ts).
export function jeGmailProsledjivanjeMejl(telo: { from: string }): boolean {
  return normalizuj(izvuciMejlAdresu(telo.from)) === GMAIL_PROSLEDJIVANJE_POSILJALAC;
}

// Tolerantno: "code"/"kod" (bilo koja velika/mala slova), pa do 20 znakova koji NISU cifra (razmaci,
// dvotačka, itd.), pa niz od 4 do 10 cifara - dovoljno za 6-cifreni frejm (Mb34, "481592") i 8-cifreni
// stvaran arhiviran primer ("99427480"). Prvi pogodak u tekstu (ponavljanje istog koda kasnije u mejlu,
// kao u arhiviranom primeru, ne menja ishod).
const OBRAZAC_KODA = /\b(?:code|kod)\b[^\d]{0,20}(\d{4,10})/i;

export function izvuciGmailPotvrdniKod(tekstMejla: string | undefined): string | null {
  if (!tekstMejla) return null;
  const poklapanje = tekstMejla.match(OBRAZAC_KODA);
  return poklapanje ? poklapanje[1] : null;
}

export const GMAIL_POTVRDNI_KOD_ROK_SATI = 48;

export function jeIstekaoGmailKod(primljenoAt: Date, sada: Date): boolean {
  const satiProsli = (sada.getTime() - primljenoAt.getTime()) / (1000 * 60 * 60);
  return satiProsli >= GMAIL_POTVRDNI_KOD_ROK_SATI;
}
