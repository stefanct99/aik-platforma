// Mejlovi banke, Korak "Mejlovi banke 5" ("Treba mi tvoja pomoć" - Mb6/Mb7/PhMb6/PhMb7) - čista logika
// (bez baze, bez React-a), isti princip kao mejl-banke-odobri.ts (Korak 4). Testirano u
// mejl-banke-pomoc.test.ts.
import { formatNovacPunoKod } from "./money";
import type { PrepoznatTipFajla } from "./file-type";

// "Napravi fakturu za ovaj priliv", opcija 1 (zadatak tačka A1) - naziv novog klijenta dolazi iz mejla
// (posiljaocNaziv), NEPOUZDAN tekst (banka ga samo prepisuje iz naloga za plaćanje, ne garantuje ništa) -
// skraćuje se na 120 znakova (šema Client.name nema sopstveni limit, ali faktura/dokument ne treba beskonačan
// naziv) i čisti se od kontrolnih znakova i HTML uglastih zagrada (odbrana od slučajnog markupa u prikazu,
// iako se naziv svuda renderuje kao običan React tekst, nikad dangerouslySetInnerHTML).
const MAX_NAZIV_KLIJENTA = 120;

export function ociscenNazivKlijenta(naziv: string): string {
  const ociscen = naziv
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return ociscen.length > MAX_NAZIV_KLIJENTA ? ociscen.slice(0, MAX_NAZIV_KLIJENTA).trim() : ociscen;
}

// Crveno upozorenje "Ne mogu da povežem ovaj priliv" (Mb6/PhMb6, zadatak tačka A) - naslov je tačan tekst
// iz frejma, detalj se pravi od stvarnih podataka mejla.
export const NASLOV_UPOZORENJA_PRILIV = "Ne mogu da povežem ovaj priliv";

export function tekstUpozorenjaPriliv(ulaz: { amount: number; currency: string; posiljalac: string }): string {
  return `Nemam fakturu na ${formatNovacPunoKod(ulaz.amount, ulaz.currency)} za pošiljaoca ${ulaz.posiljalac}. Reci mi šta da radim.`;
}

// Upozorenje kad AI nije prepoznao iznos/valutu priliva (zadatak tačka A, "nepoznat tip") - NEMA frejma za
// ovaj slučaj, oba teksta su predložena ovde (prijavljeno u izveštaju, korisnik može izmeniti).
export const NASLOV_UPOZORENJA_NEPOZNATO = "Ne znam o kakvom je prilivu reč";
export const DETALJ_UPOZORENJA_NEPOZNATO =
  "Iznos i valuta nisu prepoznati. Pogledaj mejl banke ispod i, ako ti ne treba, ignoriši ga.";

// Upozorenje "Nepoznat tip" za odgovor banke koji LIČI na odgovor na nalog za prodaju deviza ali ne može
// sigurno da se poveže (Korak 7b: nula ili više kandidata, ili domen pošiljaoca se ne poklapa sa adresom
// na koju je nalog poslat) - ISTA kompozicija kao NASLOV_UPOZORENJA_NEPOZNATO (baner + "Ignoriši mejl"),
// samo prilagođen tekst (zadatak: "bez novog frejma").
export const NASLOV_UPOZORENJA_ODGOVOR_BANKE = "Ne mogu sigurno da povežem ovaj odgovor banke";
export const DETALJ_UPOZORENJA_ODGOVOR_BANKE =
  "Ovo liči na odgovor banke na nalog za prodaju deviza, ali ne mogu sigurno da odredim na koji. Pogledaj mejl ispod i, ako ti ne treba, ignoriši ga.";

// Rečenica za detalj REPLY mejla kad je odgovor banke USPEŠNO uparen sa nalogom (Korak 7b) - mejl odgovora
// dobija status "ignorisano" (postojeći obrazac, bez novog statusa), ali ta reč bi inače pogrešno
// sugerisala "nije tvoj priliv" (tekst ispod u DetaljMejlaDesktop/Telefon.tsx) - ovde je tačan tekst za
// SLUČAJ kind="odgovor_na_prodaju" (uparen), razlikuje se od generičkog "ignorisano" teksta.
export const DETALJ_IGNORISANO_ODGOVOR_BANKE_UPAREN =
  "Ovo je odgovor banke na nalog za prodaju deviza - povezan je sa tim nalogom (vidi Istoriju na nalogu).";

// Isti status "ignorisano", ali OVAJ odgovor NIKAD nije bio uparen sa nalogom (korisnik ga je ručno
// ignorisao sa ekrana "Nepoznat tip" - IgnorisiMejlKartica/ignorisiMejl, ista akcija kao za
// treba_pomoc_nepoznato) - razlikuje se od UPAREN teksta iznad (provera u DetaljMejlaDesktop/Telefon.tsx:
// staSamUradio sadrži recenicaUparen() SAMO kad je stvarno uparen pri prijemu).
export const DETALJ_IGNORISANO_ODGOVOR_BANKE_NEUPAREN =
  "Ignorisano je. Nije sigurno povezan sa nijednim nalogom za prodaju deviza.";

// Upozorenje "Ovo nije standardan obrazac" (Mb7/PhMb7, zadatak tačka B) - naslov je tačan tekst iz frejma.
// Frejm prikazuje PRIMER detalja sa izdvojenim rokom/dokumentom, ali šema BankEmail (Korak 1) ne čuva
// takva izdvojena polja (samo subject/body) - zato je detalj ovde SAMO opšti deo, tačno kao što zadatak
// dozvoljava ("ako AI nije izdvojio rok ili traženi dokument, upozorenje ima samo opšti deo") - prijavljeno
// kao otvoreno pitanje u izveštaju.
export const NASLOV_UPOZORENJA_DODATNI_DOKUMENT = "Ovo nije standardan obrazac";
export const DETALJ_UPOZORENJA_DODATNI_DOKUMENT =
  "Ovo ne mogu da popunim sam. Pogledaj mejl ispod i odgovori banci.";

// Podrazumevani tekst polja "Odgovor banci" (Mb7/PhMb7) - kratak, generički (ista odluka kao iznad - bez
// izdvojenih polja iz mejla), korisnik ga uređuje pre slanja.
export function podrazumevaniOdgovorBanci(ownerName: string): string {
  return `Poštovani,\n\nu prilogu dostavljam traženu dokumentaciju.\n\nSrdačan pozdrav,\n${ownerName}`;
}

const MAX_ZNAKOVA_ODGOVORA = 5000;

// Validacija teksta odgovora (zadatak tačka B): nije prazan (posle trim-a), najviše 5000 znakova.
export function validirajOdgovorBanci(tekst: string): string | null {
  if (!tekst.trim()) return "Odgovor ne sme biti prazan.";
  if (tekst.length > MAX_ZNAKOVA_ODGOVORA) return "Odgovor je previše dugačak (najviše 5000 znakova).";
  return null;
}

export const NAJVECI_BROJ_PRILOGA = 3;
export const NAJVECA_VELICINA_PRILOGA = 10 * 1024 * 1024; // 10 MB po fajlu (zadatak tačka B)
export const DOZVOLJENI_TIPOVI_PRILOGA: PrepoznatTipFajla[] = ["pdf", "jpg", "png"];

// Validacija SVAKOG priloga pojedinačno (veličina + stvarni tip sadržaja, zadatak tačka B) - broj priloga
// (najviše 3) se provera odvojeno, pre nego što se uopšte stigne do sadržaja (validirajBrojPriloga ispod).
export function validirajPrilogOdgovora(ulaz: {
  naziv: string;
  velicina: number;
  prepoznatTip: PrepoznatTipFajla | null;
}): string | null {
  if (ulaz.velicina > NAJVECA_VELICINA_PRILOGA) {
    return `"${ulaz.naziv}" je preko 10 MB, nije dodat.`;
  }
  if (!ulaz.prepoznatTip || !DOZVOLJENI_TIPOVI_PRILOGA.includes(ulaz.prepoznatTip)) {
    return `"${ulaz.naziv}" mora biti PDF, JPG ili PNG.`;
  }
  return null;
}

export function validirajBrojPriloga(brojNovih: number): string | null {
  return brojNovih > NAJVECI_BROJ_PRILOGA ? `Najviše ${NAJVECI_BROJ_PRILOGA} priloga po odgovoru.` : null;
}

// Čišćenje imena priloženog fajla pre upisa u bazu (samo naziv/veličina se čuvaju, zadatak tačka B) -
// kontrolni znakovi i putanje se uklanjaju (ime se NIKAD ne koristi kao putanja na disku - bajtovi se i ne
// čuvaju - ali je i kao obična tekstualna vrednost u bazi/prikazu bolje bez njih), dužina ograničena.
const MAX_DUZINA_NAZIVA_FAJLA = 200;

export function ocistiNazivFajla(naziv: string): string {
  const samoIme = naziv.split(/[/\\]/).pop() ?? naziv;
  const ociscen = samoIme.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const bezPraznog = ociscen || "prilog";
  return bezPraznog.length > MAX_DUZINA_NAZIVA_FAJLA ? bezPraznog.slice(0, MAX_DUZINA_NAZIVA_FAJLA) : bezPraznog;
}

// Istorija (zadatak tačka B, tačan tekst) - jedan događaj, u trenutku slanja odgovora.
export function dogadjajOdgovoreno(sada: Date): { label: string; at: string } {
  return { label: "Ti si odgovorio banci", at: sada.toISOString() };
}
