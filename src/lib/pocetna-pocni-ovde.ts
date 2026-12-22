// "Počni ovde" (Početna, spec 7.2 tačka 1, frejm Poc1/PhPoc1): 5 koraka posle onboardinga koje
// aplikacija ne forsira sama. Koraci "Nalog napravljen" i "Podaci o firmi sačuvani" su UVEK završeni za
// svakog korisnika koji uopšte stigne do ove stranice - AppLayout (src/app/(app)/layout.tsx) već
// preusmerava na /onboarding dok onboardingCompletedAt nije postavljen, a onboarding upravo pokriva
// nalog+firmu (spec 6.1) - zato nema potrebe za dodatnom proverom baze za ta dva koraka (isto kao
// referenca/prototip/js/selectors.js setupChecklist, koje ih piše kao "done:true" bez uslova).
export type KljucKoraka = "nalog" | "firma" | "resenje" | "mejlovi" | "faktura";

export type StanjeKoraka = "zavrseno" | "sledece" | "naredno";

export type KorakPocniOvde = {
  kljuc: KljucKoraka;
  naslov: string;
  opis: string;
  stanje: StanjeKoraka;
  // Dugme postoji samo za koraka koji nije završen (frejm: završeni koraci nemaju dugme, imaju kvačicu).
  cta: string | null;
  ruta: string | null;
  // Samo korak "resenje" ima dodatan link "Kako do rešenja" pored dugmeta (frejm Poc1).
  link: string | null;
};

export type UlazPocniOvde = {
  imaResenje: boolean;
  imaMejlBanke: boolean;
  imaFakturu: boolean;
  // "Prvi ulaz" deo 2 (zadatak, kartica "Počni ovde"): true kad je korisnik u Prvom ulazu IZRIČITO
  // preskočio taj korak (rešenje/mejlovi banke) - jedini način da se to razlikuje od "još nije stigao do
  // njega" je Business.prviUlazCompletedAt (postavljen, a koraka i dalje nema - videti istraživanje u
  // izveštaju). Preskočen korak se ne prikazuje OVDE UOPŠTE (filtrira se iz liste), ostaje samo tihi
  // podsetnik u "Čeka tebe" (pocetna-ceka-tebe.ts).
  resenjePreskoceno?: boolean;
  mejloviPreskoceni?: boolean;
};

const OPIS_KORAKA: Record<KljucKoraka, { naslov: string; opis: string; cta: string; ruta: string; link?: string }> = {
  nalog: { naslov: "Nalog napravljen", opis: "Dobro došao.", cta: "", ruta: "" },
  firma: { naslov: "Podaci o firmi sačuvani", opis: "Koristim ih za fakture.", cta: "", ruta: "" },
  resenje: {
    naslov: "Dodaj rešenje Poreske uprave",
    opis: "Iz njega čitam porez i doprinose.",
    cta: "Dodaj rešenje",
    ruta: "/porez",
    link: "Kako do rešenja",
  },
  mejlovi: {
    naslov: "Poveži mejlove banke",
    opis: "Da sama vidim uplate iz inostranstva.",
    cta: "Poveži",
    ruta: "/mejlovi-banke",
  },
  faktura: {
    naslov: "Napravi prvu fakturu",
    opis: "Zadnji korak, traje par minuta.",
    cta: "Nova faktura",
    ruta: "/fakture/nova",
  },
};

// Redosled je fiksan (frejm Poc1) - nalog, firma, rešenje, mejlovi, faktura. "sledece" je PRVI koji nije
// završen (jedini sa istaknutom pozadinom i primarnim dugmetom u frejmu) - svi posle njega su "naredno"
// (obično dugme), bez obzira da li bi po bazi već mogli da budu završeni van redosleda.
export function sastaviPocniOvde(ulaz: UlazPocniOvde): KorakPocniOvde[] {
  const zavrseno: Record<KljucKoraka, boolean> = {
    nalog: true,
    firma: true,
    resenje: ulaz.imaResenje,
    mejlovi: ulaz.imaMejlBanke,
    faktura: ulaz.imaFakturu,
  };
  const svaKoraci: KljucKoraka[] = ["nalog", "firma", "resenje", "mejlovi", "faktura"];
  const redosled: KljucKoraka[] = svaKoraci.filter(
    (kljuc) => !((kljuc === "resenje" && ulaz.resenjePreskoceno) || (kljuc === "mejlovi" && ulaz.mejloviPreskoceni)),
  );
  let sledeceNadjeno = false;

  return redosled.map((kljuc) => {
    const opis = OPIS_KORAKA[kljuc];
    let stanje: StanjeKoraka;
    if (zavrseno[kljuc]) {
      stanje = "zavrseno";
    } else if (!sledeceNadjeno) {
      stanje = "sledece";
      sledeceNadjeno = true;
    } else {
      stanje = "naredno";
    }
    return {
      kljuc,
      naslov: opis.naslov,
      opis: opis.opis,
      stanje,
      cta: stanje === "zavrseno" ? null : opis.cta,
      ruta: stanje === "zavrseno" ? null : opis.ruta,
      link: stanje === "zavrseno" ? null : (opis.link ?? null),
    };
  });
}

export function brojZavrsenihKoraka(koraci: KorakPocniOvde[]): number {
  return koraci.filter((k) => k.stanje === "zavrseno").length;
}

export function jeOnboardingChecklistGotov(koraci: KorakPocniOvde[]): boolean {
  return koraci.every((k) => k.stanje === "zavrseno");
}

// "Još samo rešenje Poreske uprave i sve je spremno." (rečenica stanja, spec 7.2) - VAŽI samo kad je
// "resenje" JEDINI nezavršen korak (frejmovi Dash4_norez/Dash4_press, van ovog koraka, su allDone=true pa
// se ovo ne primenjuje tamo - ovo je isključivo za !allDone slučaj, frejm Poc1 ne pokazuje ovu rečenicu
// jer tu nedostaju i mejlovi i faktura, ne samo rešenje).
export function nedostajeSamoResenje(koraci: KorakPocniOvde[]): boolean {
  const nezavrseni = koraci.filter((k) => k.stanje !== "zavrseno");
  return nezavrseni.length === 1 && nezavrseni[0].kljuc === "resenje";
}
