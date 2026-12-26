// AI knjigovođa, Korak 2 od 3 - server strana razgovora: petlja poruka/alata, bez UI-ja. Isti obrazac kao
// uvoz-podataka/parsiranje-ai.ts i resenje-citanje.ts (Anthropic SDK, noviKlijent() po pozivu, ANTHROPIC_*
// env promenljiva za model sa fallbackom, FAKE_* zaključan van produkcije) - vidi IZVESTAJ-KORAK-2.md za
// zašto se OVDE (za razliku od tih fajlova) koristi sirovi stream (stream:true + ručno čitanje
// RawMessageStreamEvent) umesto output_config/.stream() helpera: zadatak traži pravo strimovanje teksta
// klijentu, a sirovi event tok je najlakše testirati mock klijentom (obična async iteracija, bez
// EventEmitter semantike).
import Anthropic, { APIError } from "@anthropic-ai/sdk";
import { getBusinessForUser } from "./business";
import {
  dodajPoruku,
  citajRazgovor,
  kreirajRazgovor,
  preimenujRazgovor,
  ucitajIstorijuPoruka,
  type AiPoruka,
} from "./ai-razgovori-db";
import { proveriOgranicenjePoruka } from "./ai-knjigovodja-ogranicenje";
import { sistemskiPromptAiKnjigovodje } from "./ai-knjigovodja-prompt";
import { DEFINICIJE_ALATA, izvrsiAlat } from "./ai-alati/registar";

const PODRAZUMEVANI_MODEL = "claude-sonnet-5-5";
function modelZaAiKnjigovodju(): string {
  return process.env.ANTHROPIC_MODEL_AI_KNJIGOVODJA || PODRAZUMEVANI_MODEL;
}

function noviKlijent(): Anthropic {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

// Isti princip zaključavanja kao E2E_FAKE_REZIM (mail.ts)/trebaIgnorisatiMock (kursevi/mock.ts) - čak i da
// promenljiva greškom ostane postavljena u produkciji, ignoriše se, NIKAD se ne koristi lažan odgovor
// umesto pravog poziva modela.
export function lazanRezimAiKnjigovodjeAktivan(): boolean {
  return process.env.FAKE_AI_KNJIGOVODJA === "1" && process.env.NODE_ENV !== "production";
}

export const MAKS_DUZINA_PORUKE = 2000;
export const MAKS_KRUGOVA_ALATA = 5;
const DUZINA_ISTORIJE = 20;

const PORUKA_GRESKE_API = "AI knjigovođa trenutno nije dostupan, pokušaj ponovo malo kasnije.";
const PORUKA_PREVISE_KRUGOVA =
  "Ovo pitanje zahteva previše koraka da bih mogao direktno da ti odgovorim. Probaj da ga podeliš na jednostavnija pitanja.";

export type DogadjajAiKnjigovodje =
  | { tip: "alat"; naziv: string }
  | { tip: "tekst"; deo: string }
  | { tip: "kraj"; porukaId: string }
  | { tip: "greska"; poruka: string };

type BlokZaCuvanje = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: unknown };

// Razgovori ČIJA se poruka trenutno obrađuje (zadatak tačka 6: "ne primaj poruku dok je prethodni odgovor
// u istom razgovoru u toku") - NAMERNO samo u memoriji ovog procesa, ne u bazi: ispravno štiti od
// dvostrukog slanja u OVOM procesu (dev server, e2e - gde se ovo i testira, pošto još nema UI-ja), ali NE
// štiti ako aplikacija ikad radi na više od jednog servera/procesa istovremeno (horizontalno skaliranje) -
// ispravno rešenje bi bilo polje u AiConversation sa atomskim upisom (i čišćenjem zaglavljenih redova ako
// zahtev padne), što je van obima ovog koraka (zadatak dozvoljava "ako je jednostavno, inače preskoči uz
// napomenu") - videti IZVESTAJ-KORAK-2.md, otvoreno pitanje.
const razgovoriUObradi = new Set<string>();

export type PripremaPorukeRezultat =
  | { ok: true; razgovorId: string; pokreniTok: (naDogadjaj: (d: DogadjajAiKnjigovodje) => void) => Promise<void> }
  | { ok: false; status: number; poruka: string };

// Sva validacija/autorizacija/ograničenje PRE otvaranja SSE toka (zadatak: "404 bez detalja" i "bez poziva
// API-ja" su obična HTTP greška, ne SSE događaj - "greska" SSE događaj je samo za greške POSLE otvaranja
// toka, kad HTTP status već ne može da se promeni). Ruta (route.ts) zove OVO prvo; SSE tok se otvara SAMO
// kad ovo vrati ok:true.
export async function pripremiObraduPoruke(userId: string, sirovoTelo: unknown): Promise<PripremaPorukeRezultat> {
  if (typeof sirovoTelo !== "object" || sirovoTelo === null) {
    return { ok: false, status: 400, poruka: "Zahtev nema očekivan oblik." };
  }
  const telo = sirovoTelo as Record<string, unknown>;

  if (typeof telo.poruka !== "string" || telo.poruka.trim().length === 0) {
    return { ok: false, status: 400, poruka: "Poruka ne sme biti prazna." };
  }
  if (telo.poruka.length > MAKS_DUZINA_PORUKE) {
    return { ok: false, status: 400, poruka: `Poruka je predugačka (najviše ${MAKS_DUZINA_PORUKE} karaktera).` };
  }
  if (telo.razgovorId !== undefined && (typeof telo.razgovorId !== "string" || telo.razgovorId.trim().length === 0)) {
    return { ok: false, status: 400, poruka: "Zahtev nema očekivan oblik." };
  }
  const poruka = telo.poruka;
  const razgovorIdUlaz = telo.razgovorId as string | undefined;

  const ogranicenje = await proveriOgranicenjePoruka(userId);
  if (!ogranicenje.ok) return { ok: false, status: 429, poruka: ogranicenje.poruka };

  let razgovorId: string;
  if (razgovorIdUlaz !== undefined) {
    const postojeci = await citajRazgovor(userId, razgovorIdUlaz);
    if (!postojeci) return { ok: false, status: 404, poruka: "Razgovor nije pronađen." };
    razgovorId = postojeci.id;
  } else {
    const novi = await kreirajRazgovor(userId);
    if (!novi) return { ok: false, status: 404, poruka: "Firma nije pronađena." };
    razgovorId = novi.id;
    await preimenujRazgovor(userId, razgovorId, poruka.slice(0, 60).trim() || poruka.slice(0, 60));
  }

  if (razgovoriUObradi.has(razgovorId)) {
    return { ok: false, status: 409, poruka: "Prethodna poruka u ovom razgovoru se još obrađuje, sačekaj da se završi." };
  }
  razgovoriUObradi.add(razgovorId);

  return {
    ok: true,
    razgovorId,
    pokreniTok: async (naDogadjaj) => {
      try {
        await obradiPoruku(userId, razgovorId, poruka, naDogadjaj);
      } finally {
        razgovoriUObradi.delete(razgovorId);
      }
    },
  };
}

function uBlokZaModel(poruka: AiPoruka): Anthropic.MessageParam {
  if (poruka.role === "user") {
    return { role: "user", content: poruka.content as Anthropic.MessageParam["content"] };
  }
  const tekstovi = (Array.isArray(poruka.content) ? poruka.content : [])
    .filter((b): b is { type: "text"; text: string } => isObjekat(b) && b.type === "text" && typeof b.text === "string" && b.text.length > 0)
    .map((b) => b.text);
  // Istorija koja ide NAZAD modelu nikad ne sadrži tool_use blokove iz prošlih poruka (bez uparenih
  // tool_result bi API odbio zahtev) - za kontekst je dovoljan tekst koji je model tad stvarno rekao.
  return { role: "assistant", content: [{ type: "text", text: tekstovi.length > 0 ? tekstovi.join("\n") : "(nema teksta)" }] };
}

function isObjekat(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

async function obradiPoruku(
  userId: string,
  razgovorId: string,
  poruka: string,
  naDogadjaj: (d: DogadjajAiKnjigovodje) => void,
): Promise<void> {
  await dodajPoruku(userId, razgovorId, { role: "user", content: [{ type: "text", text: poruka }] });

  if (lazanRezimAiKnjigovodjeAktivan()) {
    const { tekst, alati } = await lazanOdgovor(poruka, { userId });
    for (const naziv of alati) naDogadjaj({ tip: "alat", naziv });
    naDogadjaj({ tip: "tekst", deo: tekst });
    const sacuvano = await dodajPoruku(userId, razgovorId, {
      role: "assistant",
      content: [{ type: "text", text: tekst }],
      toolsUsed: alati,
    });
    if (sacuvano.ok) naDogadjaj({ tip: "kraj", porukaId: sacuvano.poruka.id });
    return;
  }

  const istorija = await ucitajIstorijuPoruka(userId, razgovorId, DUZINA_ISTORIJE);
  const biznis = await getBusinessForUser(userId);
  const system = sistemskiPromptAiKnjigovodje(biznis?.name ?? "", new Date());
  const poruke: Anthropic.MessageParam[] = (istorija ?? []).map(uBlokZaModel);

  const sadrzajZaCuvanje: BlokZaCuvanje[] = [];
  const koriscenaAlati: string[] = [];

  try {
    let krugoviIzvrseni = 0;
    for (;;) {
      const odgovor = await pozoviModel(poruke, system, naDogadjaj);

      for (const blok of odgovor.contentBlocks) {
        if (blok.type === "text" && blok.text.length > 0) sadrzajZaCuvanje.push({ type: "text", text: blok.text });
      }

      if (odgovor.stopReason !== "tool_use") break;

      if (krugoviIzvrseni >= MAKS_KRUGOVA_ALATA) {
        sadrzajZaCuvanje.push({ type: "text", text: PORUKA_PREVISE_KRUGOVA });
        naDogadjaj({ tip: "tekst", deo: PORUKA_PREVISE_KRUGOVA });
        break;
      }
      krugoviIzvrseni++;

      const toolUseBlokovi = odgovor.contentBlocks.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      const toolResultBlokovi: Anthropic.ToolResultBlockParam[] = [];
      for (const blok of toolUseBlokovi) {
        naDogadjaj({ tip: "alat", naziv: blok.name });
        if (!koriscenaAlati.includes(blok.name)) koriscenaAlati.push(blok.name);
        sadrzajZaCuvanje.push({ type: "tool_use", id: blok.id, name: blok.name, input: blok.input });

        const rezultat = await izvrsiAlat(blok.name, blok.input, { userId });
        toolResultBlokovi.push({
          type: "tool_result",
          tool_use_id: blok.id,
          content: JSON.stringify(rezultat.ok ? rezultat.podaci : { greska: rezultat.poruka }),
        });
      }
      // Anthropic API odbija prazne "text" blokove u poslatim porukama (dozvoljeni su SAMO u stream
      // događajima dok se grade) - model ume da pošalje prazan tekst blok neposredno pre tool_use (npr.
      // kad u istom krugu poziva više alata zaredom, bez teksta između). Ne diraju se tool_use blokovi.
      const contentBlokoviZaSlanje = odgovor.contentBlocks.filter((b) => b.type !== "text" || b.text.length > 0);
      poruke.push({ role: "assistant", content: contentBlokoviZaSlanje });
      poruke.push({ role: "user", content: toolResultBlokovi });
    }
  } catch (greska) {
    // Greška SDK-ja (mreža/servis) sadrži samo tip i status, nikad sadržaj poruka ni ključ (zadatak) - isti
    // princip kao resenje-citanje.ts/parsiranje-ai.ts (tamo se greška uopšte ne ispisuje, ovde samo
    // tip+status radi dijagnostike, i dalje nikad sadržaj razgovora).
    if (greska instanceof APIError) {
      console.error(`AI knjigovođa: Anthropic API greška (${greska.constructor.name}, status ${greska.status ?? "?"}).`);
    } else {
      console.error("AI knjigovođa: neočekivana greška pri pozivu modela.");
    }
    naDogadjaj({ tip: "greska", poruka: PORUKA_GRESKE_API });
    // Korisnikova poruka je VEĆ sačuvana iznad - namerno se NE čuva poruka asistenta (nema šta, poziv je
    // pukao), sledeći put će istorija samo sadržati korisnikovo pitanje bez odgovora.
    return;
  }

  const sacuvano = await dodajPoruku(userId, razgovorId, {
    role: "assistant",
    content: sadrzajZaCuvanje,
    toolsUsed: koriscenaAlati,
  });
  if (sacuvano.ok) naDogadjaj({ tip: "kraj", porukaId: sacuvano.poruka.id });
}

type RezultatRunde = { contentBlocks: Anthropic.ContentBlockParam[]; stopReason: string };

// JEDNA runda: šalje poruke modelu sa stream:true i ručno čita sirov tok događaja (RawMessageStreamEvent) -
// NE koristi .stream() helper SDK-ja (vidi komentar na vrhu fajla). "tekst" SSE događaj se emituje ODMAH
// kako delovi teksta stižu (pravo strimovanje, zadatak tačka 1); delovi tool_use ulaza (input_json_delta)
// se SAMO sakupljaju (ulaz alata je mali - status/datum/klijent - nema potrebe za eager streaming, vidi
// IZVESTAJ-KORAK-2.md) i parsiraju tek kad blok završi.
async function pozoviModel(
  poruke: Anthropic.MessageParam[],
  system: string,
  naDogadjaj: (d: DogadjajAiKnjigovodje) => void,
): Promise<RezultatRunde> {
  const stream = await noviKlijent().messages.create({
    model: modelZaAiKnjigovodju(),
    max_tokens: 1024,
    system,
    tools: DEFINICIJE_ALATA,
    messages: poruke,
    stream: true,
  });

  type BlokUIzgradnji =
    | { type: "text"; text: string }
    | { type: "tool_use"; id: string; name: string; ulazJson: string };
  const blokovi = new Map<number, BlokUIzgradnji>();
  let stopReason: string | null = null;

  for await (const dogadjaj of stream) {
    if (dogadjaj.type === "content_block_start") {
      const blok = dogadjaj.content_block;
      blokovi.set(
        dogadjaj.index,
        blok.type === "tool_use" ? { type: "tool_use", id: blok.id, name: blok.name, ulazJson: "" } : { type: "text", text: "" },
      );
    } else if (dogadjaj.type === "content_block_delta") {
      const blok = blokovi.get(dogadjaj.index);
      if (!blok) continue;
      if (dogadjaj.delta.type === "text_delta" && blok.type === "text") {
        blok.text += dogadjaj.delta.text;
        if (dogadjaj.delta.text.length > 0) naDogadjaj({ tip: "tekst", deo: dogadjaj.delta.text });
      } else if (dogadjaj.delta.type === "input_json_delta" && blok.type === "tool_use") {
        blok.ulazJson += dogadjaj.delta.partial_json;
      }
    } else if (dogadjaj.type === "message_delta") {
      stopReason = dogadjaj.delta.stop_reason ?? stopReason;
    }
  }

  const contentBlocks: Anthropic.ContentBlockParam[] = [...blokovi.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, blok]) => {
      if (blok.type === "text") return { type: "text", text: blok.text };
      let ulaz: unknown = {};
      try {
        ulaz = blok.ulazJson ? JSON.parse(blok.ulazJson) : {};
      } catch {
        ulaz = {};
      }
      return { type: "tool_use", id: blok.id, name: blok.name, input: ulaz };
    });

  return { contentBlocks, stopReason: stopReason ?? "end_turn" };
}

// Lažan režim (FAKE_AI_KNJIGOVODJA=1, van produkcije - zadatak tačka 5): BEZ mrežnog poziva. Pitanja koja
// sadrže "limit" (bez obzira na veličinu slova) zovu PRAVI alat limit_pausalca (stvarni brojevi, prava
// baza) - ostalo dobija kratak fiksan odgovor. Ovo postoji da e2e/testovi (Korak 3) mogu da provežbaju
// celu petlju bez trošenja API-ja.
async function lazanOdgovor(poruka: string, kontekst: { userId: string }): Promise<{ tekst: string; alati: string[] }> {
  // Korak 3 od 3 (ekran) - e2e/ai-knjigovodja.spec.ts: test "409 zauzet razgovor" treba pouzdan vremenski
  // prozor da iz DRUGOG taba stigne druga poruka u ISTI razgovor dok je prva još u obradi (lažan režim je
  // inače skoro trenutan, nema stvaran mrežni poziv da se to prirodno desi). Ključna reč "sporo" postoji
  // SAMO u lažnom režimu (ova funkcija se nikad ne zove van njega - uslov je već zaključan u
  // lazanRezimAiKnjigovodjeAktivan() iznad), bez efekta u produkciji.
  if (poruka.toLowerCase().includes("sporo")) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  // e2e/ai-knjigovodja.spec.ts: test da se markdown (**podebljano**, liste) prikazuje formatirano,
  // ne kao sirove zvezdice/crtice - ključna reč "formatiranje" postoji SAMO u lažnom režimu.
  if (poruka.toLowerCase().includes("formatiranje")) {
    return {
      tekst: "Ovo je **podebljano** i lista:\n- Prva stavka\n- Druga stavka",
      alati: [],
    };
  }
  if (poruka.toLowerCase().includes("limit")) {
    const rezultat = await izvrsiAlat("limit_pausalca", {}, kontekst);
    if (!rezultat.ok) return { tekst: rezultat.poruka, alati: ["limit_pausalca"] };
    const p = rezultat.podaci as { ukupnoPrihod: number; limit: number; procenat: number; preostalo: number; valuta: string };
    return {
      tekst: `Do sada si ostvario ${p.ukupnoPrihod} ${p.valuta} prihoda u poslednjih 365 dana, od ukupnog limita od ${p.limit} ${p.valuta} (${p.procenat}%). Preostalo ti je ${p.preostalo} ${p.valuta}. [lažan režim]`,
      alati: ["limit_pausalca"],
    };
  }
  return { tekst: "Ovo je odgovor iz lažnog režima AI knjigovođe (FAKE_AI_KNJIGOVODJA=1), bez pravog poziva modela.", alati: [] };
}
