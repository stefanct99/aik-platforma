// "Čeka tebe" (Početna, spec 7.2 tačka 3, frejm Poc2/Dash4_*/Po1 - Korak Početna v2): stavke koje traže
// odluku korisnika. Redosled: prvo najhitnije (rokovi - kasne fakture), pa novac (mejlovi banke), pa rok za
// porez (ako je hitan). V1 je NAMERNO isključivao rok za porez odavde (frejmovi Dash4_ima/auto su imali
// identičnu karticu bez njega - već je prikazan u "Nadolazeći rokovi" i u rečenici stanja). Frejm Po1
// (Početna v2) sada EKSPLICITNO prikazuje "Porez i doprinosi" kao treću stavku ovde - frejm pobeđuje, ova
// stavka je DODATA. Redosled u Po1 je "Odobri mejl banke" pa "Faktura kasni" pa "Porez i doprinosi" (novac
// pre roka), ALI to je jedan jedini primer sa po tačno jednom stavkom svake vrste - nedovoljno da pouzdano
// zaključimo da je pravilo OBRNUTO (novac pre roka), pa je zadržano postojeće, namerno (hitnost pre svega:
// kasna faktura je objektivno hitnija od čekanja na odobrenje mejla) - neslaganje prijavljeno u izveštaju.
import { formatDatumSrpski } from "./datum";
import { formatNovacPuno, formatNovacPunoKod, formatNovacKompaktno } from "./money";

// "Erste Bank" -> "Erste" (frejm Po1: "Erste · 1.250,00 EUR", ne pun pravni naziv banke) - skida samo
// završnu reč "bank"/"banka" (bez obzira na veličinu slova), ostatak naziva ostaje nepromenjen.
function skratiNazivBanke(senderName: string): string {
  return senderName.replace(/\s+(bank|banka)$/i, "").trim() || senderName;
}

export type VrstaStavkeCekaTebe = "rok" | "novac" | "porez";
// Boja značke (pilule) desno, frejm Po1 (Početna v2): "Odobri" je ćilibar/amber, "Kasni" je crvena, "27
// dana" (rok za porez) je neutralna/siva. Ikonica je UVEK neutralna siva u v2 (razlika od v1 - tamo je
// ikonica nosila boju) - boja sada nosi SAMO značka, po "ton" polju ispod. V1 je imao i "limeta" (odvojenu
// od "cilibar") za dve vrste "novac" stavki - frejm Po1 ima primer samo za JEDNU (mejl za pregled,
// ćilibar); druga ("Uplata od X") nema primer u dostupnom frejmu, pa je zadržana u istoj porodici boja
// (cilibar) - "limeta" više nema upotrebu, razumna pretpostavka navedena u izveštaju.
export type TonStavkeCekaTebe = "cilibar" | "crvena" | "neutralna";

export type StavkaCekaTebe = {
  kljuc: string;
  vrsta: VrstaStavkeCekaTebe;
  ton: TonStavkeCekaTebe;
  naslov: string;
  opis: string;
  cta: string;
  ruta: string;
  // "Prihod na čekanju" (zadatak) - SAMO za stavke "Da li je stigla uplata?": ceo red u CekaTebeKartica.tsx
  // tad NIJE Link ka ruti (ruta ovde je samo bezopasan placeholder, nikad prikazan), nego dugme koje
  // otvara deljeni dijalog "Stigla je uplata?" (isti obrazac kao Zvonce.tsx/ObavestenjeZaPanel).
  incomeId?: string;
};

export type KasnaFakturaUlaz = { id: string; number: string; clientName: string };
// senderName/amount/currency (Korak Početna v2, frejmovi Po1/Pn1/Pz1): opis stavke sada pokazuje KOJA
// banka i koliki iznos ("Erste · 1.250,00 EUR"), ne generički tekst kao ranije (videti izveštaj,
// neslaganje - stari tekst "Obrazac za banku"/"Spreman, pregledaj pa pošalji." je zamenjen frejmovim).
export type MejlZaPregledUlaz = { id: string; senderName: string; amount: number; currency: string };
// predlogBroja: broj fakture najboljeg predloga (src/lib/povezivanje-priliva.ts
// rasporediFaktureZaPovezivanje, prvi element sortirane liste) - null kad nijedna otvorena faktura ne
// postoji da se predloži (prototip nema ovaj slučaj u frejmu, tekst je ipak uzet iz
// referenca/prototip/js/selectors.js kao jedini postojeći izvor za ovu granu).
export type MejlZaPovezivanjeUlaz = {
  id: string;
  naziv: string;
  iznos: number;
  valuta: string;
  predlogBroja: string | null;
};

// "Prihod na čekanju" (zadatak, frejm PnP1): prihod "na čekanju" čijoj fakturi je rok stigao (danas ili
// prošao) - isti skup redova kao zvonce (azurirajUplataPodsetnike, obavestenja-db.ts), ovde bez
// podsetnika/baze (čista funkcija). klijentIme "Nije poznat" nikad ne nastupa ovde (pending prihod UVEK
// ima fakturu, zato uvek i klijenta preko nje - za razliku od ručnih prihoda bez fakture).
export type UplataNaCekanjuUlaz = { incomeId: string; klijentIme: string; iznos: number; valuta: string };

// Rok za porez i doprinose (Korak Početna v2, frejm Po1) - DODATO u v2 (v1 ga je namerno isključivao,
// videti komentar iznad). Prosleđuje se SAMO kad je hitan (isti uslov "jeRokHitan" kao rečenica stanja,
// pocetna-status.ts) - page.tsx računa danaDoRoka istom logikom kao NadolazeciRokoviKartica.
export type PorezRokUlaz = { rok: Date; danaDoRoka: number } | null;

export function sastaviCekaTebe(ulaz: {
  kasneFakture: KasnaFakturaUlaz[];
  uplateNaCekanju?: UplataNaCekanjuUlaz[];
  mejloviZaPregled: MejlZaPregledUlaz[];
  mejloviZaPovezivanje: MejlZaPovezivanjeUlaz[];
  porezRok?: PorezRokUlaz;
  // "Prvi ulaz" (onboarding deo 1/2, zadatak tačka 2) - dok rešenje ne postoji, aplikacija ne računa
  // akontacije ni rokove, pa ni "porezRok" iznad nikad nije postavljen.
  imaResenje?: boolean;
  // "Prvi ulaz" deo 2 (zadatak, kartica "Počni ovde"): simetričan tihi podsetnik za mejlove banke, istog
  // oblika kao "porez-nema-resenje" iznad - rešenje je imalo ovaj podsetnik od ranije, mejlovi banke nisu
  // (istraživanje u izveštaju), pa je dodat ovde da preskočen korak iz Prvog ulaza i dalje negde postoji.
  imaMejlBanke?: boolean;
}): StavkaCekaTebe[] {
  const rokovi: StavkaCekaTebe[] = ulaz.kasneFakture.map((f) => ({
    kljuc: `faktura-${f.id}`,
    vrsta: "rok",
    ton: "crvena",
    naslov: `Faktura ${f.number} kasni`,
    opis: `${f.clientName}, pošalji podsetnik.`,
    cta: "Pošalji podsetnik",
    ruta: `/fakture/${f.id}`,
  }));

  const novac: StavkaCekaTebe[] = [
    // "Prihod na čekanju" (zadatak, frejm PnP1): PRVO u "novac" - jedini dostupan primer frejma pokazuje
    // je ispred "Odobri mejl banke" (pretpostavka zasnovana na JEDNOM primeru, navedeno u izveštaju).
    ...(ulaz.uplateNaCekanju ?? []).map((u) => ({
      kljuc: `uplata-${u.incomeId}`,
      vrsta: "novac" as const,
      ton: "cilibar" as const,
      naslov: "Da li je stigla uplata?",
      opis: `${u.klijentIme} · ${formatNovacKompaktno(u.iznos, u.valuta)}`,
      cta: "Potvrdi",
      ruta: "#",
      incomeId: u.incomeId,
    })),
    ...ulaz.mejloviZaPregled.map((m) => ({
      kljuc: `pregled-${m.id}`,
      vrsta: "novac" as const,
      ton: "cilibar" as const,
      naslov: "Odobri mejl banke",
      // formatNovacPunoKod (kod valute, ne simbol) - isti princip kao svaki drugi tekst "mejlovi banke"
      // (money.ts, formatNovacPunoKod) - frejm Po1 potvrđuje "Erste · 1.250,00 EUR".
      opis: `${skratiNazivBanke(m.senderName)} · ${formatNovacPunoKod(m.amount, m.currency)}`,
      cta: "Odobri",
      ruta: `/mejlovi-banke/${m.id}`,
    })),
    ...ulaz.mejloviZaPovezivanje.map((m) =>
      m.predlogBroja
        ? {
            kljuc: `povezivanje-${m.id}`,
            vrsta: "novac" as const,
            ton: "cilibar" as const,
            naslov: `Uplata od ${m.naziv}`,
            opis: `Za fakturu ${m.predlogBroja}?`,
            cta: "Potvrdi",
            ruta: `/mejlovi-banke/${m.id}`,
          }
        : {
            kljuc: `povezivanje-${m.id}`,
            vrsta: "novac" as const,
            ton: "cilibar" as const,
            naslov: `Uplata od ${m.naziv}`,
            opis: `Nemam fakturu za ${formatNovacPuno(m.iznos, m.valuta)}.`,
            cta: "Poveži",
            ruta: `/mejlovi-banke/${m.id}`,
          },
    ),
  ];

  const porez: StavkaCekaTebe[] = ulaz.porezRok
    ? [
        {
          kljuc: "porez-rok",
          vrsta: "porez" as const,
          ton: "neutralna" as const,
          naslov: "Porez i doprinosi",
          opis: `Rok ${formatDatumSrpski(ulaz.porezRok.rok)}`,
          cta: ulaz.porezRok.danaDoRoka === 1 ? "1 dan" : `${ulaz.porezRok.danaDoRoka} dana`,
          ruta: "/porez",
        },
      ]
    : ulaz.imaResenje === false
      ? [
          {
            kljuc: "porez-nema-resenje",
            vrsta: "porez" as const,
            ton: "neutralna" as const,
            naslov: "Dodaj rešenje da vidiš rokove",
            opis: "Bez njega ne računam akontacije i rokove.",
            cta: "Dodaj",
            ruta: "/porez/dodaj-resenje",
          },
        ]
      : [];

  // Simetrično sa "porez-nema-resenje" iznad (Prvi ulaz deo 2) - prikazuje se samo kad mejlovi banke
  // nikad nisu povezani, bez obzira da li je to iz neodgovorenog ili eksplicitno preskočenog koraka u
  // Prvom ulazu (ista odluka kao za rešenje - podsetnik ne razlikuje ta dva slučaja).
  const mejloviPodsetnik: StavkaCekaTebe[] =
    ulaz.imaMejlBanke === false
      ? [
          {
            kljuc: "mejlovi-nije-povezano",
            vrsta: "novac" as const,
            ton: "neutralna" as const,
            naslov: "Poveži mejlove banke",
            opis: "Da sama vidim uplate iz inostranstva.",
            cta: "Poveži",
            ruta: "/mejlovi-banke",
          },
        ]
      : [];

  return [...rokovi, ...novac, ...porez, ...mejloviPodsetnik];
}
