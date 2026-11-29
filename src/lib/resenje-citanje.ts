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

// Ograničenje trajanja jednog čitanja (zadatak: "npr. 60 sekundi").
export const ROK_CITANJA_MS = 60_000;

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

export type ProcitanoResenje = {
  godina: number | null;
  pib: string | null;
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
  required: ["jeResenje", "godina", "pib", "stavke"],
  properties: {
    jeResenje: {
      type: "boolean",
      description:
        "true ako je ovo rešenje Poreske uprave Republike Srbije o visini akontacije poreza na prihod od samostalne delatnosti i doprinosa za obavezno socijalno osiguranje; false za bilo koji drugi dokument.",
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

const PROMPT_TEKST = `Ovo je dokument koji može biti rešenje Poreske uprave Republike Srbije o visini akontacije poreza na prihod od samostalne delatnosti i doprinosa za obavezno socijalno osiguranje, ili neki drugi dokument. Pažljivo pročitaj sadržaj i popuni TAČNO sledeća polja, ništa više:

- jeResenje: da li je ovo zaista takvo rešenje.
- godina: godina za koju je rešenje izdato.
- pib: PIB naveden u rešenju.
- stavke.porez / stavke.pio / stavke.zdravstveno / stavke.nezaposlenost: za SVAKU od ove četiri stavke (porez na prihod, PIO, zdravstveno osiguranje, osiguranje za slučaj nezaposlenosti) - mesečni iznos (mesecniIznosTekst), broj računa primaoca (racunPrimaoca), model poziva na broj (model) i poziv na broj (pozivNaBroj), tačno kako su napisani u rešenju.

VAŽNO za poziv na broj: na nekim dokumentima (naročito uplatnicama) model (dvocifreni broj, npr. "97") je napisan u SVOJOJ ZASEBNOJ kućici/polju, odvojeno od ostatka poziva na broj - pažljivo proveri da li postoji takvo zasebno polje. Ako postoji, upiši ga u "model", a u "pozivNaBroj" upiši SAMO ostatak (bez modela). Ako NE postoji zasebno polje za model (ceo poziv na broj je napisan kao JEDAN tekst), upiši praznu nisku "" u "model" i upiši CEO tekst (uključujući eventualni model, ako je deo istog teksta) u "pozivNaBroj".

NE izvlači JMBG, adresu, ime vlasnika, naziv firme ni bilo šta drugo osim navedenih polja.
Ako neko polje ne možeš da pročitaš SIGURNO (nejasno, nedostaje, nerazumljivo), vrati null za to polje - NIKAD ne nagađaj i ne izmišljaj vrednost.
Ako dokument NIJE rešenje Poreske uprave o akontaciji poreza i doprinosa, postavi jeResenje na false i ostavi ostala polja na null.`;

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

// Pročitana vrednost prolazi POSTOJEĆU validaciju (ista kao ručni unos) - ako ne prođe, polje ostaje
// prazno i dobija oznaku "treba ručna provera" (zadatak, odluka potvrđena). Model NIKAD se ne ispravlja.
// Praznu nisku ("") od modela tretiramo isto kao null (nema vrednosti) - NIJE greška koja traži proveru,
// šema traži null za "ne znam", ali odbrambeno pokrivamo i ovaj slučaj.
function obradiStavku(sirova: SirovStavka): StavkaCitanja {
  let trebaRucnuProveru = false;

  let mesecniIznosPara: number | null = null;
  if (sirova.mesecniIznosTekst) {
    const rezultat = parsirajIznosRucnogUnosa(sirova.mesecniIznosTekst);
    if (rezultat.ok) mesecniIznosPara = rezultat.iznosPara;
    else trebaRucnuProveru = true;
  }

  let racunPrimaoca: string | null = null;
  if (sirova.racunPrimaoca) {
    const rezultat = validirajRacunPrimaoca(sirova.racunPrimaoca);
    if (rezultat.ok && rezultat.cifre !== "") racunPrimaoca = rezultat.cifre;
    else trebaRucnuProveru = true;
  }

  let pozivNaBroj: string | null = null;
  const pozivCeo = spojiModelIPoziv(sirova.model, sirova.pozivNaBroj);
  if (pozivCeo) {
    const rezultat = validirajPozivNaBroj(pozivCeo);
    if (rezultat.ok && rezultat.vrednost !== "") pozivNaBroj = rezultat.vrednost;
    else trebaRucnuProveru = true;
  }

  return { mesecniIznosPara, racunPrimaoca, pozivNaBroj, trebaRucnuProveru };
}

function noviKlijent(): Anthropic {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

// Čita sadržaj učitanog fajla preko AI modela. mimeType dolazi iz TaxDocumentUpload (već utvrđen iz
// STVARNOG sadržaja fajla pri otpremanju, Korak 10e-1 - ne provera se ponovo ovde).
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

  let poruka: Anthropic.Message;
  try {
    poruka = await noviKlijent().messages.create(
      {
        model: modelZaCitanje(),
        max_tokens: 2048,
        messages: [{ role: "user", content: [sadrzajBlok, { type: "text", text: PROMPT_TEKST }] }],
        output_config: { format: { type: "json_schema", schema: SEMA_ODGOVORA } },
      },
      { timeout: ROK_CITANJA_MS },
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

  const stavke = Object.fromEntries(
    STAVKE_RESENJA.map((s) => [s.vrsta, obradiStavku(sirovo.stavke[s.vrsta])]),
  ) as Record<VrstaStavke, StavkaCitanja>;

  return { ok: true, rezultat: { godina: sirovo.godina, pib: sirovo.pib, stavke } };
}

const PRAZNA_STAVKA_CITANJA: StavkaCitanja = {
  mesecniIznosPara: null,
  racunPrimaoca: null,
  pozivNaBroj: null,
  trebaRucnuProveru: false,
};

// Isti oblik rezultata kao pravi poziv, ali BEZ mreže - određen markerima u sadržaju fajla (čisti tekst
// u testnim fajlovima, e2e/porez-dodaj-resenje.spec.ts), da E2E testovi mogu da biraju ishod čitanja.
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
  return {
    ok: true,
    rezultat: {
      godina: 2026,
      pib: "999999999",
      stavke: {
        porez: { ...PRAZNA_STAVKA_CITANJA, mesecniIznosPara: 495000 },
        pio: PRAZNA_STAVKA_CITANJA,
        zdravstveno: PRAZNA_STAVKA_CITANJA,
        nezaposlenost: PRAZNA_STAVKA_CITANJA,
      },
    },
  };
}
