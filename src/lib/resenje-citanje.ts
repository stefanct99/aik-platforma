// AI čitanje učitanog rešenja Poreske uprave (Korak 10e-2) - poziv ide ISKLJUČIVO sa servera. Čiste
// funkcije bez baze (DB upis radi tax-document-upload-db.ts) - isti razlog odvajanja kao svuda u
// projektu. NE upisuje u TaxDecision/TaxObligation i NE poredi PIB sa firmom (to su koraci 10e-3/10e-4) -
// ovde se SAMO čita i validira kroz POSTOJEĆE funkcije (racun-primaoca.ts, porez-resenje.ts), isto kao
// ručni unos. NIKAD ne logovati/čuvati sirov sadržaj rešenja ni sirov odgovor modela (zadatak).
import Anthropic, { APIConnectionTimeoutError } from "@anthropic-ai/sdk";
import { validirajPozivNaBroj, validirajRacunPrimaoca } from "./racun-primaoca";
import { parsirajIznosRucnogUnosa, STAVKE_RESENJA, type VrstaStavke } from "./porez-resenje";

// Podrazumevani model (zamenjivo promenljivom ANTHROPIC_MODEL_RESENJE, zadatak) - LENJO čitanje (ne na
// importu), isti princip kao UPLOAD_DIR (file-storage.ts), da testovi mogu da ga zamene mock klijentom
// bez obzira na redosled importa.
const PODRAZUMEVANI_MODEL = "claude-sonnet-5-5";
function modelZaCitanje(): string {
  return process.env.ANTHROPIC_MODEL_RESENJE || PODRAZUMEVANI_MODEL;
}

// Ograničenje trajanja JEDNOG ČITANJA (zadatak: "npr. 60 sekundi") - UKUPNO, ne po pozivu. Popravka
// pouzdanosti (ovaj korak): ako posle prvog poziva neko polje ostane prazno/obeleženo, radi se JOŠ JEDAN
// poziv, ali u preostalom vremenu do ovog istog roka (videti procitajResenje) - korisnik nikad ne čeka
// duže od ROK_CITANJA_MS ukupno, bez obzira na broj pokušaja.
export const ROK_CITANJA_MS = 60_000;
// Ako je od prvog poziva ostalo manje od ovoga, drugi poziv se NE pokreće (nema realne šanse da završi
// na vreme) - ostaje se na rezultatu prvog pokušaja.
const NAJMANJE_PREOSTALO_ZA_PONOVNI_MS = 5_000;

// Anthropic API ograničenje za SLIKE je 10 MB BASE64-kodiranih podataka (build-with-claude/vision) - PDF
// nema ovaj problem (limit zahteva je 128 MB, mnogo veći od našeg opšteg limita od 20 MB po fajlu).
// U projektu NEMA biblioteke za smanjivanje slika (provereno package.json) - zato se slika koja prelazi
// ovaj limit ODBIJA jasnom porukom PRE poziva API-ja, ne pokušava se da se smanji (izveštaj 10e-2).
// Dimenzije (8000x8000 max) se NE proveravaju ovde - server po podrazumevanom ponašanju sam bezbedno
// umanji preveliku sliku (ImageTransformationsParam.oversized_image, podrazumevano "downsize").
export const NAJVECA_VELICINA_SLIKE_BASE64 = 10 * 1024 * 1024;

export type StavkaCitanja = {
  mesecniIznosPara: number | null;
  racunPrimaoca: string | null;
  pozivNaBroj: string | null;
  trebaRucnuProveru: boolean;
};

// Korak 10e-7b: Poreska uprava šalje DVA ODVOJENA rešenja - "porez" (samo stavka porez) i "doprinosi"
// (pio/zdravstveno/nezaposlenost). Korak 10e-7b (ispravka): stariji format može imati OBA u istom
// dokumentu - to je "oba" (NE "porez", prvobitna odluka je bila pogrešna: gubila je proveru kompletnosti
// za doprinose, videti STAVKE_ZA_VRSTU_DOKUMENTA ispod). "drugo" (npr. Izveštaj o načinu utvrđivanja
// paušalnog prihoda) NIKAD ne stiže do ProcitanoResenje - jedanPokusajCitanja ga odbija kao grešku, isto
// kao jeResenje:false.
export type VrstaDokumentaCitanja = "porez" | "doprinosi" | "oba" | "drugo";
const VRSTE_DOKUMENTA_CITANJA: readonly VrstaDokumentaCitanja[] = ["porez", "doprinosi", "oba", "drugo"];

// Koje stavke PRIPADAJU kojoj vrsti dokumenta - koristi imaNepotpunoPolje da ne traži (i ne pokreće
// ponovni pokušaj za) stavke koje dati dokument i ne treba da sadrži. "oba" traži SVE 4 - isto ponašanje
// kao pre Koraka 10e-7b, kad se jedan dokument sa obe grupe nije razlikovao od običnog slučaja.
// IZVEZENO (Korak 10e-7c) - resenje-potvrda-db.ts koristi ISTU mapu da odredi koji upload "pokriva" koju
// stavku pri spajanju dva dokumenta, da se ne duplira ista logika na dva mesta.
export const STAVKE_ZA_VRSTU_DOKUMENTA: Record<"porez" | "doprinosi" | "oba", readonly VrstaStavke[]> = {
  porez: ["porez"],
  doprinosi: ["pio", "zdravstveno", "nezaposlenost"],
  oba: STAVKE_RESENJA.map((s) => s.vrsta),
};

export type ProcitanoResenje = {
  godina: number | null;
  pib: string | null;
  vrstaDokumenta: "porez" | "doprinosi" | "oba";
  stavke: Record<VrstaStavke, StavkaCitanja>;
};

export type RezultatCitanja = { ok: true; rezultat: ProcitanoResenje } | { ok: false; razlog: string };

// JSON šema modela (output_config.format, structured outputs) - svaki objekat ima additionalProperties
// false i required sa SVIM poljima (zahtev dokumentacije za strogo strukturiran izlaz). Tekst iznosa je
// string (ne broj) da bi prošao kroz ISTU funkciju parsiranja kao ručni unos (parsirajIznosRucnogUnosa).
const STAVKA_SEMA = {
  type: "object",
  additionalProperties: false,
  required: ["mesecniIznosTekst", "racunPrimaoca", "model", "pozivNaBroj"],
  properties: {
    mesecniIznosTekst: {
      type: ["string", "null"],
      description:
        'Mesečni iznos u dinarima, TAČNO kako je napisan u rešenju (npr. "4.950,00"). null ako se ne može sigurno pročitati.',
    },
    racunPrimaoca: {
      type: ["string", "null"],
      description:
        "Broj računa primaoca za ovu uplatu, tačno kako je napisan (cifre, crtice, razmaci). null ako nije naveden ili se ne može sigurno pročitati.",
    },
    // NIJE nullable (zadatak, "Schemas contains too many parameters with union types" - API ograničava
    // broj nullable/union polja u šemi na 16; sa 4 stavke x 4 nullable polja + godina/pib bilo bi 18).
    // Prazna niska "" (ne null) znači "nema posebnog polja za model" - "" je i inače FALSY u JS-u, isti
    // tretman kao null u spojiModelIPoziv ispod.
    // Korak 10e-7b: vrstaDokumenta (gore) je string enum, NE ["string","null"] - isti princip, ne računa
    // se u ovaj limit. Ukupan broj union/nullable polja u celoj šemi ostaje 14 od 16 (godina, pib, i po
    // 3 nullable polja za svaku od 4 stavke) - provereno, ima mesta za 2 dodatna da bude potrebno kasnije.
    model: {
      type: "string",
      description:
        'Model poziva na broj - dvocifreni broj (npr. "97") koji je NEKAD napisan u SVOJOJ ZASEBNOJ kućici/polju, odvojeno od ostatka poziva na broj (uobičajeno na uplatnicama). Prazna niska "" ako NEMA posebnog polja za model (tada je ceo tekst, uključujući eventualni model, u pozivNaBroj).',
    },
    pozivNaBroj: {
      type: ["string", "null"],
      description:
        "Poziv na broj za ovu uplatu, tačno kako je napisan. Ako postoji ZASEBNO polje za model (vidi 'model'), ovde ide SAMO deo BEZ modela. Ako nema zasebnog polja za model, ovde ide CEO tekst poziva (model, ako postoji, je deo ovog teksta). null ako nije naveden ili se ne može sigurno pročitati.",
    },
  },
};

const SEMA_ODGOVORA = {
  type: "object",
  additionalProperties: false,
  required: ["jeResenje", "vrstaDokumenta", "godina", "pib", "stavke"],
  properties: {
    jeResenje: {
      type: "boolean",
      description:
        "true ako je ovo rešenje Poreske uprave Republike Srbije o akontaciji poreza na dohodak od samostalne delatnosti, ili rešenje o akontaciji doprinosa za obavezno socijalno osiguranje, ili dokument koji sadrži OBA (stariji format) - true čak i kad dokument sadrži SAMO jednu od te dve vrste. false za bilo koji drugi dokument (npr. Izveštaj o načinu utvrđivanja paušalnog prihoda, uplatnica, nešto treće).",
    },
    // NIJE nullable (isti razlog kao "model" ispod - string enum ne računa se u limit od 16 union
    // parametara, jer nije tipa ["string","null"]).
    vrstaDokumenta: {
      type: "string",
      enum: ["porez", "doprinosi", "oba", "drugo"],
      description:
        "Vrsta dokumenta: 'porez' ako sadrži SAMO rešenje o porezu na dohodak (stavka porez), bez doprinosa; 'doprinosi' ako sadrži SAMO rešenje o doprinosima (pio/zdravstveno/nezaposlenost), bez poreza; 'oba' ako isti dokument sadrži i porez i BAR JEDNU od stavki doprinosa (stariji format, oba rešenja u jednom dokumentu); 'drugo' ako jeResenje je false.",
    },
    godina: {
      type: ["integer", "null"],
      description: "Godina za koju je rešenje izdato (npr. 2026). null ako se ne može sigurno pročitati, ili jeResenje je false.",
    },
    pib: {
      type: ["string", "null"],
      description:
        "PIB (poreski identifikacioni broj) naveden u rešenju, tačno kako je napisan. null ako se ne može sigurno pročitati, ili jeResenje je false.",
    },
    stavke: {
      type: "object",
      additionalProperties: false,
      required: STAVKE_RESENJA.map((s) => s.vrsta),
      properties: Object.fromEntries(STAVKE_RESENJA.map((s) => [s.vrsta, STAVKA_SEMA])),
    },
  },
};

const PROMPT_TEKST = `Ovo je dokument koji može biti rešenje Poreske uprave Republike Srbije o akontaciji poreza na dohodak od samostalne delatnosti, rešenje o akontaciji doprinosa za obavezno socijalno osiguranje, ili neki drugi dokument. Poreska uprava ova dva rešenja šalje kao DVA ODVOJENA dokumenta - dokument obično sadrži SAMO jednu od te dve vrste, ali stariji format može sadržati obe zajedno u istom dokumentu. Pažljivo pročitaj sadržaj i popuni TAČNO sledeća polja, ništa više:

- jeResenje: true za rešenje poreza, rešenje doprinosa, ili dokument koji sadrži oba - false za bilo koji drugi dokument.
- vrstaDokumenta: "porez" ako dokument sadrži SAMO rešenje o porezu (stavka porez), bez doprinosa; "doprinosi" ako sadrži SAMO rešenje o doprinosima (pio/zdravstveno/nezaposlenost), bez poreza; "oba" ako isti dokument sadrži i porez i BAR JEDNU od stavki doprinosa (stariji format, oba rešenja zajedno); "drugo" ako jeResenje je false.
- godina: godina za koju je rešenje izdato.
- pib: PIB naveden u rešenju.
- stavke.porez / stavke.pio / stavke.zdravstveno / stavke.nezaposlenost: za SVAKU od ove četiri stavke koja je STVARNO NAVEDENA u dokumentu - mesečni iznos (mesecniIznosTekst), broj računa primaoca (racunPrimaoca), model poziva na broj (model) i poziv na broj (pozivNaBroj), tačno kako su napisani u rešenju. Ako dokument NE sadrži neku od ove četiri stavke (npr. rešenje o doprinosima ne sadrži porez), upiši null za SVA njena polja - ne izmišljaj i ne nagađaj vrednost koja nije u dokumentu.

VAŽNO za poziv na broj: na nekim dokumentima (naročito uplatnicama) model (dvocifreni broj, npr. "97") je napisan u SVOJOJ ZASEBNOJ kućici/polju, odvojeno od ostatka poziva na broj - pažljivo proveri da li postoji takvo zasebno polje. Ako postoji, upiši ga u "model", a u "pozivNaBroj" upiši SAMO ostatak (bez modela). Ako NE postoji zasebno polje za model (ceo poziv na broj je napisan kao JEDAN tekst), upiši praznu nisku "" u "model" i upiši CEO tekst (uključujući eventualni model, ako je deo istog teksta) u "pozivNaBroj".

NE izvlači JMBG, adresu, ime vlasnika, naziv firme ni bilo šta drugo osim navedenih polja.
Ako neko polje ne možeš da pročitaš SIGURNO (nejasno, nedostaje, nerazumljivo), vrati null za to polje - NIKAD ne nagađaj i ne izmišljaj vrednost.
Ako dokument NIJE rešenje Poreske uprave o akontaciji poreza i/ili doprinosa, postavi jeResenje na false, vrstaDokumenta na "drugo" i ostavi ostala polja na null.`;

// Sirov (neprovalidiran) oblik odgovora modela - PRIVATNO, nikad se ne izlaže van ove datoteke (zadatak:
// "parsira se i validira pre bilo čega drugog").
type SirovStavka = {
  mesecniIznosTekst: string | null;
  racunPrimaoca: string | null;
  model: string | null;
  pozivNaBroj: string | null;
};
type SirovOdgovor = {
  jeResenje: boolean;
  vrstaDokumenta: VrstaDokumentaCitanja;
  godina: number | null;
  pib: string | null;
  stavke: Record<VrstaStavke, SirovStavka>;
};

function jeSirovaStavka(x: unknown): x is SirovStavka {
  if (typeof x !== "object" || x === null) return false;
  const s = x as Record<string, unknown>;
  const jePoljeOk = (v: unknown) => v === null || typeof v === "string";
  return (
    jePoljeOk(s.mesecniIznosTekst) && jePoljeOk(s.racunPrimaoca) && jePoljeOk(s.model) && jePoljeOk(s.pozivNaBroj)
  );
}

// Runtime provera oblika - NE veruje se strukturiranom izlazu "na reč" (zadatak: "parsira se i validira
// pre bilo čega drugog"), iako je output_config.format već zahtevao šemu.
function jeSirovOdgovor(x: unknown): x is SirovOdgovor {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  if (typeof o.jeResenje !== "boolean") return false;
  if (typeof o.vrstaDokumenta !== "string" || !VRSTE_DOKUMENTA_CITANJA.includes(o.vrstaDokumenta as VrstaDokumentaCitanja))
    return false;
  if (o.godina !== null && typeof o.godina !== "number") return false;
  if (o.pib !== null && typeof o.pib !== "string") return false;
  if (typeof o.stavke !== "object" || o.stavke === null) return false;
  const stavke = o.stavke as Record<string, unknown>;
  return STAVKE_RESENJA.every((s) => jeSirovaStavka(stavke[s.vrsta]));
}

// Spaja model (ako postoji kao zasebno pročitano polje, npr. "97") i poziv na broj u ISTI oblik u kom
// ih čuva ručna forma /porez/unos (TaxObligation.referenceNumber) - "<model> <poziv>" (npr.
// "97 2322690000007108682"), jer validirajPozivNaBroj i napraviIpsQrPayload (porez-ips-qr.ts) očekuju
// model i poziv ZAJEDNO u jednom tekstu. Odbrambeno: ako je model slučajno VEĆ deo pozivNaBroj (model
// duplirao vrednost u oba polja), ne spaja se ponovo (izbegava npr. "97 97...").
function spojiModelIPoziv(model: string | null, poziv: string | null): string | null {
  if (!poziv) return null; // model bez ostatka poziva se ne čuva - nema šta da se validira/koristi.
  if (!model) return poziv;
  const modelCifre = model.replace(/\D/g, "");
  const pozivCifre = poziv.replace(/\D/g, "");
  if (modelCifre && pozivCifre.startsWith(modelCifre)) return poziv;
  return `${model} ${poziv}`;
}

// Pouzdanost čitanja (ovaj korak): svako polje se čita iz JEDNOG ili DVA pokušaja (procitajResenje
// ponavlja čitanje kad nešto nedostaje - videti ispod). "Ishod" opisuje šta je JEDAN pokušaj dao za JEDNO
// polje, PRE spajanja sa eventualnim drugim pokušajem:
// - "nepoznato": model nije dao vrednost (null) - NIJE greška, samo "ne znam".
// - "nevazece": model je dao vrednost, ali ona NE PROLAZI našu validaciju (mod 97, format iznosa...).
// - "vazece": model je dao vrednost koja prolazi validaciju - vrednost je već NORMALIZOVANA (ista
//   funkcija kao ručni unos).
type IshodPolja<T> = { stanje: "nepoznato" } | { stanje: "nevazece" } | { stanje: "vazece"; vrednost: T };

function ishodIznosa(sirovoTekst: string | null): IshodPolja<number> {
  if (!sirovoTekst) return { stanje: "nepoznato" };
  const rezultat = parsirajIznosRucnogUnosa(sirovoTekst);
  return rezultat.ok ? { stanje: "vazece", vrednost: rezultat.iznosPara } : { stanje: "nevazece" };
}

function ishodRacuna(sirovRacun: string | null): IshodPolja<string> {
  if (!sirovRacun) return { stanje: "nepoznato" };
  const rezultat = validirajRacunPrimaoca(sirovRacun);
  if (rezultat.ok && rezultat.cifre !== "") return { stanje: "vazece", vrednost: rezultat.cifre };
  return { stanje: "nevazece" };
}

function ishodPoziva(model: string | null, poziv: string | null): IshodPolja<string> {
  const ceo = spojiModelIPoziv(model, poziv);
  if (!ceo) return { stanje: "nepoznato" };
  const rezultat = validirajPozivNaBroj(ceo);
  if (rezultat.ok && rezultat.vrednost !== "") return { stanje: "vazece", vrednost: rezultat.vrednost };
  return { stanje: "nevazece" };
}

// Spaja ishode SVIH pokušaja (1 ili 2) za JEDNO polje - zadatak: "uzmi vrednost iz bilo kog pokušaja koja
// je prošla... Ako su oba pokušaja dala RAZLIČITE vrednosti koje obe prolaze validaciju, ne biraj ti,
// nego polje obeleži 'treba ručna provera'." Nikad se ne mešaju DELOVI vrednosti - uzima se CELA vrednost
// iz jednog pokušaja ili se odustaje.
function spojiIshode<T>(ishodi: IshodPolja<T>[]): { vrednost: T | null; trebaRucnuProveru: boolean } {
  const vazeci = ishodi.filter((i): i is { stanje: "vazece"; vrednost: T } => i.stanje === "vazece");
  const jedinstvene = [...new Set(vazeci.map((v) => v.vrednost))];
  if (jedinstvene.length === 1) return { vrednost: jedinstvene[0], trebaRucnuProveru: false };
  if (jedinstvene.length > 1) return { vrednost: null, trebaRucnuProveru: true }; // konflikt - ne biramo
  const imaNevazecu = ishodi.some((i) => i.stanje === "nevazece");
  return { vrednost: null, trebaRucnuProveru: imaNevazecu };
}

// Isto spajanje, ali za prosto polje bez sopstvene validacije (godina, pib) - samo "ima vrednost" ili
// "nema". Konflikt (dva pokušaja, dve RAZLIČITE vrednosti) ovde nema sopstvenu oznaku "treba ručna
// provera" (ProcitanoResenje to polje ne nosi) - ostaje null, ista odluka kao za ostala polja (ne biramo
// sami), samo bez vizuelne oznake (navedeno u izveštaju).
function spojiJednostavnoPolje<T>(vrednosti: (T | null)[]): T | null {
  const jedinstvene = [...new Set(vrednosti.filter((v): v is T => v !== null))];
  return jedinstvene.length === 1 ? jedinstvene[0] : null;
}

// Pročitana vrednost prolazi POSTOJEĆU validaciju (ista kao ručni unos) - ako ne prođe/nedostaje nakon
// spajanja svih pokušaja, polje ostaje prazno i dobija oznaku "treba ručna provera" (zadatak, odluka
// potvrđena). Model NIKAD se ne ispravlja - sirove vrednosti se samo PRIHVATAJU ili ODBACUJU u celini.
function obradiStavke(siroveStavke: SirovStavka[]): StavkaCitanja {
  const iznos = spojiIshode(siroveStavke.map((s) => ishodIznosa(s.mesecniIznosTekst)));
  const racun = spojiIshode(siroveStavke.map((s) => ishodRacuna(s.racunPrimaoca)));
  const poziv = spojiIshode(siroveStavke.map((s) => ishodPoziva(s.model, s.pozivNaBroj)));

  return {
    mesecniIznosPara: iznos.vrednost,
    racunPrimaoca: racun.vrednost,
    pozivNaBroj: poziv.vrednost,
    trebaRucnuProveru: iznos.trebaRucnuProveru || racun.trebaRucnuProveru || poziv.trebaRucnuProveru,
  };
}

// Da li IJEDNO polje (račun, poziv, iznos - ili godina) nedostaje nakon spajanja do sada - zadatak: "ako
// posle prvog čitanja bilo koje polje... ostane prazno ili obeleženo 'treba ručna provera', pokreni
// čitanje JOŠ JEDNOM". U ovom modelu podataka "obeleženo" ⟺ vrednost je null (videti obradiStavke) - zato
// je provera jednostavno "ima li null" (pib NIJE u ovoj proveri, zadatak ga ne navodi - videti izveštaj).
// Korak 10e-7b: provera SAMO stavki koje PRIPADAJU vrstaDokumenta (STAVKE_ZA_VRSTU_DOKUMENTA) - stavke
// koje dokument i ne treba da sadrži (npr. "pio" na dokumentu vrste "porez") se ignorišu, NE okidaju
// ponovni poziv i ne trebaju ručnu proveru, bez obzira na to što ostaju null. "oba" traži SVE 4 stavke -
// isto ponašanje kao pre ovog koraka za dokument koji sadrži oba rešenja zajedno.
function imaNepotpunoPolje(
  godina: number | null,
  vrstaDokumenta: "porez" | "doprinosi" | "oba",
  stavke: Record<VrstaStavke, StavkaCitanja>,
): boolean {
  if (godina === null) return true;
  return STAVKE_ZA_VRSTU_DOKUMENTA[vrstaDokumenta].some((vrsta) => {
    const stavka = stavke[vrsta];
    return stavka.mesecniIznosPara === null || stavka.racunPrimaoca === null || stavka.pozivNaBroj === null;
  });
}

function noviKlijent(): Anthropic {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

type RezultatPokusaja = { ok: true; sirovo: SirovOdgovor } | { ok: false; razlog: string };

// JEDAN poziv modelu (bez spajanja/retry logike - to radi procitajResenje ispod). rokMs je PREOSTALO
// vreme do ROK_CITANJA_MS (ne uvek punih 60s - videti procitajResenje za drugi pokušaj).
async function jedanPokusajCitanja(
  sadrzajBlok: Anthropic.DocumentBlockParam | Anthropic.ImageBlockParam,
  rokMs: number,
): Promise<RezultatPokusaja> {
  let poruka: Anthropic.Message;
  try {
    poruka = await noviKlijent().messages.create(
      {
        model: modelZaCitanje(),
        max_tokens: 2048,
        messages: [{ role: "user", content: [sadrzajBlok, { type: "text", text: PROMPT_TEKST }] }],
        output_config: { format: { type: "json_schema", schema: SEMA_ODGOVORA } },
      },
      { timeout: rokMs },
    );
  } catch (greska) {
    if (greska instanceof APIConnectionTimeoutError) {
      return { ok: false, razlog: "Čitanje je trajalo previše dugo. Pokušaj ponovo ili unesi iznose ručno." };
    }
    // Greška SDK-ja (mreža/servis) sadrži samo status/poruku servisa, nikad sadržaj fajla - bezbedno je
    // da se NE ispisuje korisniku niti u log (zadatak), samo opšta poruka.
    return {
      ok: false,
      razlog: "Rešenje nije moglo da se pročita (greška servisa). Pokušaj ponovo ili unesi iznose ručno.",
    };
  }

  if (poruka.stop_reason === "refusal") {
    return { ok: false, razlog: "Rešenje nije moglo da se pročita. Pokušaj ponovo ili unesi iznose ručno." };
  }

  const tekstBlok = poruka.content.find((b): b is Anthropic.TextBlock => b.type === "text");
  if (!tekstBlok) {
    return { ok: false, razlog: "Rešenje nije moglo da se pročita. Pokušaj ponovo ili unesi iznose ručno." };
  }

  let sirovo: unknown;
  try {
    sirovo = JSON.parse(tekstBlok.text);
  } catch {
    return { ok: false, razlog: "Rešenje nije moglo da se pročita. Pokušaj ponovo ili unesi iznose ručno." };
  }

  if (!jeSirovOdgovor(sirovo)) {
    return { ok: false, razlog: "Rešenje nije moglo da se pročita. Pokušaj ponovo ili unesi iznose ručno." };
  }

  if (!sirovo.jeResenje) {
    return {
      ok: false,
      razlog: "Ovo ne izgleda kao rešenje Poreske uprave. Proveri fajl ili unesi iznose ručno.",
    };
  }

  // Odbrambeno (Korak 10e-7b): jeResenje:true PRETPOSTAVLJA vrstaDokumenta "porez" ili "doprinosi" -
  // "drugo" ovde bi bio nekonzistentan odgovor modela (ne treba da se desi, prompt ih vezuje), tretira se
  // isto kao svaki drugi neočekivan oblik odgovora, ne kao "nije rešenje" (ta poruka je za jeResenje:false).
  if (sirovo.vrstaDokumenta === "drugo") {
    return { ok: false, razlog: "Rešenje nije moglo da se pročita. Pokušaj ponovo ili unesi iznose ručno." };
  }

  return { ok: true, sirovo };
}

// "drugo" ovde ne treba da se desi (jedanPokusajCitanja ga već odbija kao grešku kad je jeResenje:true) -
// defanzivno se svodi na "porez" (najkonzervativnije: SAMO porez stavka se provera za kompletnost, ne
// gubi se ništa jer se sve 4 stavke uvek čitaju/čuvaju nezavisno od ovog polja, videti ispod).
function vrstaDokumentaOcena(vrsta: VrstaDokumentaCitanja): "porez" | "doprinosi" | "oba" {
  return vrsta === "drugo" ? "porez" : vrsta;
}

// Uzima se vrstaDokumenta iz PRVOG pokušaja (isti fajl se čita u oba pokušaja, vrsta dokumenta se ne menja
// između njih; eventualno neslaganje drugog pokušaja se ignoriše, isti princip kao kod ostalih polja gde
// se prvi pokušaj ne preispituje bez razloga).
function spojiPokusaje(sirovi: SirovOdgovor[]): ProcitanoResenje {
  const godina = spojiJednostavnoPolje(sirovi.map((s) => s.godina));
  const pib = spojiJednostavnoPolje(sirovi.map((s) => s.pib));
  const vrstaDokumenta = vrstaDokumentaOcena(sirovi[0].vrstaDokumenta);
  const stavke = Object.fromEntries(
    STAVKE_RESENJA.map((s) => [s.vrsta, obradiStavke(sirovi.map((x) => x.stavke[s.vrsta]))]),
  ) as Record<VrstaStavke, StavkaCitanja>;
  return { godina, pib, vrstaDokumenta, stavke };
}

// Čita sadržaj učitanog fajla preko AI modela. mimeType dolazi iz TaxDocumentUpload (već utvrđen iz
// STVARNOG sadržaja fajla pri otpremanju, Korak 10e-1 - ne provera se ponovo ovde).
//
// Pouzdanost čitanja (ovaj korak): ako posle prvog poziva bilo koje polje (račun/poziv/iznos za bilo koju
// stavku, ili godina) ostane prazno ili obeleženo, radi se JOŠ JEDAN poziv (najviše dva ukupno), u
// preostalom vremenu do ROK_CITANJA_MS. Ovaj drugi poziv NE računa se kao novo čitanje u dnevnom limitu
// (resenje-citanje-db.ts broji ČITANJA - jedan upload = jedno čitanje, bez obzira na broj API poziva).
export async function procitajResenje(bajtovi: Buffer, mimeType: string): Promise<RezultatCitanja> {
  // Lažni servis čitanja za E2E testove (zadatak: "da se ne troši novac i ne zavisi od interneta") -
  // postavlja ga ISKLJUČIVO scripts/e2e-server.ts (isti princip kao DATABASE_URL/UPLOAD_DIR), nikad u
  // razvoju/produkciji. Markeri unutar sadržaja fajla biraju ishod - videti e2e/porez-dodaj-resenje.spec.ts.
  if (process.env.FAKE_RESENJE_CITANJE === "1") {
    return lazniRezultatCitanja(bajtovi);
  }

  let sadrzajBlok: Anthropic.DocumentBlockParam | Anthropic.ImageBlockParam;

  if (mimeType === "application/pdf") {
    sadrzajBlok = {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: bajtovi.toString("base64") },
    };
  } else if (mimeType === "image/jpeg" || mimeType === "image/png") {
    const base64 = bajtovi.toString("base64");
    if (base64.length > NAJVECA_VELICINA_SLIKE_BASE64) {
      return {
        ok: false,
        razlog: "Slika je previše velika za AI čitanje. Otpremi rešenje kao PDF ili kao manju sliku.",
      };
    }
    sadrzajBlok = { type: "image", source: { type: "base64", media_type: mimeType, data: base64 } };
  } else {
    return { ok: false, razlog: "Nepodržan tip fajla za čitanje." };
  }

  const pocetak = Date.now();
  const prvi = await jedanPokusajCitanja(sadrzajBlok, ROK_CITANJA_MS);
  if (!prvi.ok) return prvi;

  let rezultat = spojiPokusaje([prvi.sirovo]);

  if (imaNepotpunoPolje(rezultat.godina, rezultat.vrstaDokumenta, rezultat.stavke)) {
    const preostaloMs = ROK_CITANJA_MS - (Date.now() - pocetak);
    if (preostaloMs > NAJMANJE_PREOSTALO_ZA_PONOVNI_MS) {
      const drugi = await jedanPokusajCitanja(sadrzajBlok, preostaloMs);
      // Neuspeo drugi pokušaj (timeout/greška servisa/nije rešenje) se ODBACUJE u celini - ostaje se na
      // rezultatu prvog pokušaja, nikad se ne mešaju delovi iz neuspelog pokušaja (zadatak).
      if (drugi.ok) rezultat = spojiPokusaje([prvi.sirovo, drugi.sirovo]);
    }
  }

  return { ok: true, rezultat };
}

const PRAZNA_STAVKA_CITANJA: StavkaCitanja = {
  mesecniIznosPara: null,
  racunPrimaoca: null,
  pozivNaBroj: null,
  trebaRucnuProveru: false,
};

// Isti oblik rezultata kao pravi poziv, ali BEZ mreže - određen markerima u sadržaju fajla (čisti tekst
// u testnim fajlovima, e2e/porez-dodaj-resenje.spec.ts), da E2E testovi mogu da biraju ishod čitanja.
// NEMA retry logiku (nema šta da se ponavlja - rezultat je unapred određen markerom).
function lazniRezultatCitanja(bajtovi: Buffer): RezultatCitanja {
  const sadrzaj = bajtovi.toString("latin1");
  if (sadrzaj.includes("E2E_FAKE_NIJE_RESENJE")) {
    return { ok: false, razlog: "Ovo ne izgleda kao rešenje Poreske uprave. Proveri fajl ili unesi iznose ručno." };
  }
  if (sadrzaj.includes("E2E_FAKE_GRESKA_SERVISA")) {
    return {
      ok: false,
      razlog: "Rešenje nije moglo da se pročita (greška servisa). Pokušaj ponovo ili unesi iznose ručno.",
    };
  }
  // Korak 10e-7c: drugi dokument (doprinosi), za E2E spajanje dva zasebna otpremanja - isti PIB kao
  // podrazumevano (ispod), poklapa se sa "E2E Probna Firma".
  if (sadrzaj.includes("E2E_FAKE_SAMO_DOPRINOSI")) {
    return {
      ok: true,
      rezultat: {
        godina: 2026,
        vrstaDokumenta: "doprinosi",
        pib: "123456789",
        stavke: {
          porez: PRAZNA_STAVKA_CITANJA,
          pio: { ...PRAZNA_STAVKA_CITANJA, mesecniIznosPara: 1_231_128 },
          zdravstveno: { ...PRAZNA_STAVKA_CITANJA, mesecniIznosPara: 528_359 },
          nezaposlenost: { ...PRAZNA_STAVKA_CITANJA, mesecniIznosPara: 38_473 },
        },
      },
    };
  }
  return {
    ok: true,
    rezultat: {
      godina: 2026,
      // Korak 10e-7b: ova lažna fiksna vrednost ima SAMO "porez" popunjen - odgovara vrstaDokumenta
      // "porez" (ne menja ponašanje postojećih E2E testova - jePregledPotpun/resenje-potvrda-db.ts ne
      // zavisi od ovog polja, provera kompletnosti za čuvanje je i dalje ista kao do sada). Korak 10e-7c:
      // ovo je i "prvi dokument" za E2E spajanje - vidi E2E_FAKE_SAMO_DOPRINOSI iznad za drugi.
      vrstaDokumenta: "porez",
      // "123456789" - ISTI PIB kao "E2E Probna Firma" (scripts/e2e-seed.ts) - podrazumevano se SLAŽE
      // (Korak 10e-4 poređenje ne menja postojeće E2E testove iz 10e-1/10e-2/10e-3). Marker
      // "E2E_FAKE_POGRESNA_FIRMA" namerno vraća DRUGAČIJI PIB (Rez5); "E2E_FAKE_BEZ_PIBA" vraća null
      // (PIB nije pročitan - NIJE neslaganje, zadatak tačka 2).
      pib: sadrzaj.includes("E2E_FAKE_POGRESNA_FIRMA")
        ? "999999999"
        : sadrzaj.includes("E2E_FAKE_BEZ_PIBA")
          ? null
          : "123456789",
      stavke: {
        porez: { ...PRAZNA_STAVKA_CITANJA, mesecniIznosPara: 495000 },
        pio: PRAZNA_STAVKA_CITANJA,
        zdravstveno: PRAZNA_STAVKA_CITANJA,
        nezaposlenost: PRAZNA_STAVKA_CITANJA,
      },
    },
  };
}
