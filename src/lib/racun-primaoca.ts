// Račun primaoca i poziv na broj za poresku uplatu (Korak 10c-1, ekran /porez/unos) - čiste funkcije
// (bez baze). QR kod i ekrani plaćanja (Pay1-3) NISU deo ovog koraka - ove funkcije se već sada mogu
// koristiti i tamo kad dođu na red (dopuniRacunNa18Cifara je upravo za to, NBS IPS QR traži tačno 18
// cifara), ali ovde se pozivaju samo iz forme za ručni unos.

export type RezultatRacuna = { ok: true; cifre: string } | { ok: false; greska: string };
export type RezultatPoziva = { ok: true; vrednost: string } | { ok: false; greska: string };

const NAJMANJE_CIFARA_RACUNA = 6; // 3 (banka) + bar 1 (broj računa) + 2 (kontrolne)
const NAJVISE_CIFARA_RACUNA = 18; // 3 + do 13 + 2 (NBS šema dinarskog računa)
const NAJVECA_DUZINA_POZIVA = 30;

// Samo cifre - briše crtice, razmake i sve ostalo što korisnik ukuca (npr. "840-711122843-47" ili
// "840 711122843 47" -> "84071112284347").
export function normalizujRacunPrimaoca(sirovo: string): string {
  return sirovo.replace(/\D/g, "");
}

// NBS uputstvo (primer): račun je UVEK 3 (banka) + 13 (broj računa, dopunjen NULAMA SA LEVE STRANE ako je
// kraći) + 2 (kontrolne cifre) = 18 cifara. "Sredina" (broj računa) se dopunjava, banka i kontrolne cifre
// ostaju kakve jesu. Primeri iz uputstva, oba tačna sa ovom funkcijom:
//   165-55-74           (3+2+2=7 cifara)   -> 165000000000005574
//   310-1234567891211-86 (3+13+2=18, već puno) -> 310123456789121186
// Potrebno za NBS IPS QR (kasniji korak - QR ekrani nisu deo ovog zadatka), i interno za kontrolni broj
// ispod (mod 97 se računa nad DOPUNJENIH prvih 16 cifara, ne nad sirovim unosom).
export function dopuniRacunNa18Cifara(cifre: string): string {
  if (cifre.length < 5) return cifre; // nema dovoljno ni za banku+kontrolne, ne diraj
  const banka = cifre.slice(0, 3);
  const kontrolne = cifre.slice(-2);
  const brojRacuna = cifre.slice(3, -2);
  return banka + brojRacuna.padStart(13, "0") + kontrolne;
}

// Kontrolne cifre (ISO 7064 MOD 97-10, isti postupak kao IBAN) - ispravnost potvrđena RUČNIM testom na
// primeru iz NBS uputstva, 310-1234567891211-86 (prvih16="3101234567891211" + "00" -> mod 97 -> 98-ostatak
// = 86, tačno kao u uputstvu). BigInt je nužan: 18-cifreni broj premašuje Number.MAX_SAFE_INTEGER.
function izracunajKontrolneCifre(prvih16Cifara: string): string {
  const broj = BigInt(prvih16Cifara + "00");
  const ostatak = broj % BigInt(97);
  const kontrola = BigInt(98) - ostatak;
  return kontrola.toString().padStart(2, "0");
}

// Prazno polje je VAŽEĆE (opciono) - vraća prazne cifre, pozivalac to čuva kao null.
export function validirajRacunPrimaoca(sirovo: string): RezultatRacuna {
  const trimovano = sirovo.trim();
  if (trimovano === "") return { ok: true, cifre: "" };

  const cifre = normalizujRacunPrimaoca(trimovano);
  if (cifre.length < NAJMANJE_CIFARA_RACUNA || cifre.length > NAJVISE_CIFARA_RACUNA) {
    return {
      ok: false,
      greska: "Račun primaoca mora imati 3 cifre banke, broj računa i 2 kontrolne cifre (najviše 18 cifara ukupno).",
    };
  }

  const dopunjeno = dopuniRacunNa18Cifara(cifre);
  const prvih16 = dopunjeno.slice(0, 16);
  const unetaKontrola = dopunjeno.slice(16);
  if (izracunajKontrolneCifre(prvih16) !== unetaKontrola) {
    return { ok: false, greska: "Kontrolni broj računa nije ispravan. Proveri broj računa." };
  }
  return { ok: true, cifre };
}

// Prikaz sačuvanog računa u formatu banka-račun-kontrolne (grupisanje prati STVARNU dužinu onoga što je
// sačuvano, ne dopunjenih 18 cifara - "3-13-2 gde je moguće", zadatak).
export function formatirajRacunPrimaoca(cifre: string): string {
  if (cifre.length < NAJMANJE_CIFARA_RACUNA) return cifre;
  const banka = cifre.slice(0, 3);
  const kontrolne = cifre.slice(-2);
  const brojRacuna = cifre.slice(3, -2);
  return `${banka}-${brojRacuna}-${kontrolne}`;
}

// Poziv na broj - čuva se TAČNO kako je ukucano (cifre, crtice, razmeci), samo trimovano na krajevima
// (zadatak: "bez razmaka na krajevima", ne i iznutra). Prazno polje je važeće (opciono).
export function validirajPozivNaBroj(sirovo: string): RezultatPoziva {
  const trimovano = sirovo.trim();
  if (trimovano === "") return { ok: true, vrednost: "" };
  if (trimovano.length > NAJVECA_DUZINA_POZIVA) {
    return { ok: false, greska: `Poziv na broj može imati najviše ${NAJVECA_DUZINA_POZIVA} karaktera.` };
  }
  if (!/^[0-9 -]+$/.test(trimovano)) {
    return { ok: false, greska: "Poziv na broj može sadržati samo cifre, crtice i razmake." };
  }
  return { ok: true, vrednost: trimovano };
}
