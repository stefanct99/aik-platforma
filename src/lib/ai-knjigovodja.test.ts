import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveOnboardingStep1 } from "./business";
import { prisma } from "./prisma";
import * as registar from "./ai-alati/registar";
import { citajRazgovor } from "./ai-razgovori-db";

const { mockCreate } = vi.hoisted(() => ({ mockCreate: vi.fn() }));

vi.mock("@anthropic-ai/sdk", () => {
  class MockAPIError extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      this.status = status;
    }
  }
  // Mora biti function (NE strelica) - noviKlijent() poziva "new Anthropic(...)", a streličaste funkcije
  // ne mogu da se koriste sa `new`. Eksplicitan return objekta iz konstruktora je taj objekat rezultat
  // `new` izraza (JS specifikacija) - najjednostavniji način da se mockuje klasa bez pravljenja klase.
  function MockAnthropic() {
    return { messages: { create: mockCreate } };
  }
  return { default: MockAnthropic, APIError: MockAPIError };
});

const { APIError: MockAPIError } = (await import("@anthropic-ai/sdk")) as unknown as {
  APIError: new (message: string, status?: number) => Error & { status?: number };
};

// pripremiObraduPoruke/obradiPoruku se uvoze NAKON mock-a iznad (vi.mock je hoistovan, ali uvoz mora biti
// posle da modul koji se testira stvarno dobije mockovanu verziju SDK-ja).
const { pripremiObraduPoruke, lazanRezimAiKnjigovodjeAktivan, MAKS_KRUGOVA_ALATA } = await import("./ai-knjigovodja");

async function* streamTeksta(tekst: string) {
  yield { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } };
  yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: tekst } };
  yield { type: "content_block_stop", index: 0 };
  yield { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: {} };
  yield { type: "message_stop" };
}

async function* streamAlata(id: string, naziv: string, ulaz: unknown) {
  yield { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name: naziv, input: {} } };
  yield { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(ulaz) } };
  yield { type: "content_block_stop", index: 0 };
  yield { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: {} };
  yield { type: "message_stop" };
}

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviKorisnikaSaFirmom(naziv = "AI Knjigovodja Test Firma") {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: naziv,
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  return korisnik;
}

afterAll(async () => {
  await prisma.aiConversation.deleteMany({ where: { userId: { in: napravljeniKorisnici } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

beforeEach(() => {
  mockCreate.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.FAKE_AI_KNJIGOVODJA;
});

async function pokupiDogadjaje(userId: string, telo: unknown) {
  const priprema = await pripremiObraduPoruke(userId, telo);
  if (!priprema.ok) return { priprema, dogadjaji: [] as unknown[] };
  const dogadjaji: unknown[] = [];
  await priprema.pokreniTok((d) => dogadjaji.push(d));
  return { priprema, dogadjaji };
}

describe("obradiPoruku - petlja alata", () => {
  it("jedan krug alata pa tekst", async () => {
    mockCreate
      .mockImplementationOnce(() => streamAlata("t1", "limit_pausalca", {}))
      .mockImplementationOnce(() => streamTeksta("Evo odgovora."));

    const korisnik = await napraviKorisnikaSaFirmom();
    const { priprema, dogadjaji } = await pokupiDogadjaje(korisnik.id, { poruka: "Koliko mi je ostalo do limita?" });

    expect(priprema.ok).toBe(true);
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(dogadjaji).toEqual([
      { tip: "alat", naziv: "limit_pausalca" },
      { tip: "tekst", deo: "Evo odgovora." },
      { tip: "kraj", porukaId: expect.any(String) },
    ]);

    if (!priprema.ok) return;
    const razgovor = await citajRazgovor(korisnik.id, priprema.razgovorId);
    const poslednja = razgovor?.poruke.at(-1);
    expect(poslednja?.toolsUsed).toEqual(["limit_pausalca"]);
    expect(poslednja?.content).toEqual([
      { type: "tool_use", id: "t1", name: "limit_pausalca", input: {} },
      { type: "text", text: "Evo odgovora." },
    ]);
  });

  it("dva kruga alata (različiti alati) pa tekst", async () => {
    mockCreate
      .mockImplementationOnce(() => streamAlata("t1", "limit_pausalca", {}))
      .mockImplementationOnce(() => streamAlata("t2", "kursevi", { valuta: "EUR" }))
      .mockImplementationOnce(() => streamTeksta("Готово."));

    const korisnik = await napraviKorisnikaSaFirmom();
    const { dogadjaji } = await pokupiDogadjaje(korisnik.id, { poruka: "Pitanje koje treba dva alata." });

    expect(mockCreate).toHaveBeenCalledTimes(3);
    expect(dogadjaji.filter((d) => (d as { tip: string }).tip === "alat")).toEqual([
      { tip: "alat", naziv: "limit_pausalca" },
      { tip: "alat", naziv: "kursevi" },
    ]);
  });

  it("prazan 'text' blok pre tool_use u istom krugu se ne šalje nazad modelu (API ga odbija)", async () => {
    // Pravi Anthropic API ume da pošalje prazan content_block_start/stop tipa "text" neposredno pre
    // tool_use (npr. kad u istom krugu poziva dva alata zaredom bez teksta između) - otkriveno pravim
    // pozivom (Korak 2 izveštaj, Posao 2). API ODBIJA takav prazan tekst blok kad se vrati nazad kao deo
    // "messages" (400 "text content blocks must be non-empty"), iako ga je sam poslao u stream-u.
    async function* dvaAlataSaPraznimTekstom() {
      yield { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } };
      yield { type: "content_block_stop", index: 0 };
      yield { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "t1", name: "limit_pausalca", input: {} } };
      yield { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "{}" } };
      yield { type: "content_block_stop", index: 1 };
      yield { type: "content_block_start", index: 2, content_block: { type: "tool_use", id: "t2", name: "kursevi", input: {} } };
      yield { type: "content_block_delta", index: 2, delta: { type: "input_json_delta", partial_json: JSON.stringify({ valuta: "EUR" }) } };
      yield { type: "content_block_stop", index: 2 };
      yield { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: {} };
      yield { type: "message_stop" };
    }
    mockCreate.mockImplementationOnce(dvaAlataSaPraznimTekstom).mockImplementationOnce(() => streamTeksta("Готово."));

    const korisnik = await napraviKorisnikaSaFirmom();
    const { dogadjaji } = await pokupiDogadjaje(korisnik.id, { poruka: "Pitanje koje treba dva alata odjednom." });

    expect(dogadjaji.some((d) => (d as { tip: string }).tip === "greska")).toBe(false);
    expect(mockCreate).toHaveBeenCalledTimes(2);
    const drugiPoziv = mockCreate.mock.calls[1][0] as { messages: { role: string; content: unknown[] }[] };
    const poslatiAsistentBlok = drugiPoziv.messages.at(-2) as { role: string; content: { type: string }[] };
    expect(poslatiAsistentBlok.content.some((b) => b.type === "text")).toBe(false);
    expect(poslatiAsistentBlok.content.map((b) => b.type)).toEqual(["tool_use", "tool_use"]);
  });

  it("tool_result se tačno vraća modelu (sadržaj = pravi izlaz alata)", async () => {
    mockCreate
      .mockImplementationOnce(() => streamAlata("t1", "kursevi", { valuta: "EUR" }))
      .mockImplementationOnce(() => streamTeksta("Ok."));

    const korisnik = await napraviKorisnikaSaFirmom();
    await pokupiDogadjaje(korisnik.id, { poruka: "Koji je kurs evra?" });

    const ocekivano = await registar.izvrsiAlat("kursevi", { valuta: "EUR" }, { userId: korisnik.id });
    expect(ocekivano.ok).toBe(true);

    const drugiPoziv = mockCreate.mock.calls[1][0] as { messages: { role: string; content: unknown }[] };
    const poslednjeDve = drugiPoziv.messages.slice(-2);
    expect(poslednjeDve[0]).toEqual({ role: "assistant", content: [{ type: "tool_use", id: "t1", name: "kursevi", input: { valuta: "EUR" } }] });
    expect(poslednjeDve[1]).toEqual({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "t1", content: JSON.stringify(ocekivano.ok ? ocekivano.podaci : null) }],
    });
  });

  it("zaustavlja se posle 5 izvršenih krugova alata, bez 6. poziva alata", async () => {
    mockCreate.mockImplementation(() => streamAlata(randomUUID(), "limit_pausalca", {}));

    const korisnik = await napraviKorisnikaSaFirmom();
    const { dogadjaji } = await pokupiDogadjaje(korisnik.id, { poruka: "Pitanje koje nikad ne staje." });

    const pozivaAlata = dogadjaji.filter((d) => (d as { tip: string }).tip === "alat");
    expect(pozivaAlata).toHaveLength(MAKS_KRUGOVA_ALATA);
    expect(mockCreate).toHaveBeenCalledTimes(MAKS_KRUGOVA_ALATA + 1);
    const poslednjiTekst = dogadjaji.find((d) => (d as { tip: string }).tip === "tekst") as { deo: string } | undefined;
    expect(poslednjiTekst?.deo).toMatch(/previše koraka/i);
  });

  it("toolsUsed je bez duplikata kad se isti alat pozove dva puta", async () => {
    mockCreate
      .mockImplementationOnce(() => streamAlata("t1", "limit_pausalca", {}))
      .mockImplementationOnce(() => streamAlata("t2", "limit_pausalca", {}))
      .mockImplementationOnce(() => streamTeksta("Ok."));

    const korisnik = await napraviKorisnikaSaFirmom();
    const { priprema } = await pokupiDogadjaje(korisnik.id, { poruka: "Pitaj isti alat dvaput." });
    if (!priprema.ok) return;

    const razgovor = await citajRazgovor(korisnik.id, priprema.razgovorId);
    expect(razgovor?.poruke.at(-1)?.toolsUsed).toEqual(["limit_pausalca"]);
  });
});

describe("obradiPoruku - alati dobijaju samo userId iz sesije", () => {
  it("izvrsiAlat se poziva sa kontekstom {userId} bez obzira šta model pošalje u ulazu", async () => {
    const spySa = vi.spyOn(registar, "izvrsiAlat");
    mockCreate
      .mockImplementationOnce(() => streamAlata("t1", "fakture_lista", { businessId: "tudja-firma", status: "kasni" }))
      .mockImplementationOnce(() => streamTeksta("Ok."));

    const korisnik = await napraviKorisnikaSaFirmom();
    await pokupiDogadjaje(korisnik.id, { poruka: "Koje fakture kasne?" });

    expect(spySa).toHaveBeenCalledWith("fakture_lista", { businessId: "tudja-firma", status: "kasni" }, { userId: korisnik.id });
  });
});

describe("pripremiObraduPoruke - validacija i izolacija", () => {
  it("odbija praznu poruku", async () => {
    const korisnik = await napraviKorisnikaSaFirmom();
    const rezultat = await pripremiObraduPoruke(korisnik.id, { poruka: "   " });
    expect(rezultat).toEqual({ ok: false, status: 400, poruka: expect.stringContaining("prazna") });
  });

  it("odbija poruku dužu od 2000 karaktera", async () => {
    const korisnik = await napraviKorisnikaSaFirmom();
    const rezultat = await pripremiObraduPoruke(korisnik.id, { poruka: "a".repeat(2001) });
    expect(rezultat).toEqual({ ok: false, status: 400, poruka: expect.stringContaining("2000") });
  });

  it("tuđi razgovorId daje 404 bez detalja", async () => {
    mockCreate.mockImplementationOnce(() => streamTeksta("Ok."));
    const korisnikA = await napraviKorisnikaSaFirmom();
    const korisnikB = await napraviKorisnikaSaFirmom();
    const { priprema: prvi } = await pokupiDogadjaje(korisnikA.id, { poruka: "Prva poruka korisnika A." });
    if (!prvi.ok) throw new Error("priprema nije uspela");

    const rezultat = await pripremiObraduPoruke(korisnikB.id, { razgovorId: prvi.razgovorId, poruka: "Pokušaj tuđeg razgovora." });
    expect(rezultat).toEqual({ ok: false, status: 404, poruka: "Razgovor nije pronađen." });
  });

  it("naslov novog razgovora je prvih ~60 karaktera prve poruke", async () => {
    mockCreate.mockImplementationOnce(() => streamTeksta("Ok."));
    const korisnik = await napraviKorisnikaSaFirmom();
    const poruka = "Ovo je jedna duža prva poruka koja sigurno ima više od šezdeset karaktera u sebi.";
    const { priprema } = await pokupiDogadjaje(korisnik.id, { poruka });
    if (!priprema.ok) throw new Error("priprema nije uspela");

    const razgovor = await citajRazgovor(korisnik.id, priprema.razgovorId);
    expect(razgovor?.title).toBe(poruka.slice(0, 60).trim());
  });

  it("istorija poslata modelu je ograničena na 20 poruka", async () => {
    mockCreate.mockImplementationOnce(() => streamTeksta("Ok."));
    const korisnik = await napraviKorisnikaSaFirmom();
    const razgovor = await prisma.aiConversation.create({ data: { businessId: (await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } })).id, userId: korisnik.id } });
    await prisma.aiMessage.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({
        conversationId: razgovor.id,
        role: i % 2 === 0 ? "user" : "assistant",
        content: [{ type: "text", text: `stara poruka ${i}` }],
        createdAt: new Date(Date.now() - (25 - i) * 1000),
      })),
    });

    await pokupiDogadjaje(korisnik.id, { razgovorId: razgovor.id, poruka: "Nova poruka." });

    const poziv = mockCreate.mock.calls[0][0] as { messages: unknown[] };
    expect(poziv.messages).toHaveLength(20);
  });
});

describe("obradiPoruku - greška API-ja", () => {
  it("daje bezbednu poruku bez curenja detalja i ne loguje sadržaj poruke", async () => {
    const spyError = vi.spyOn(console, "error").mockImplementation(() => {});
    mockCreate.mockRejectedValueOnce(new MockAPIError("baza je pukla: tajna lozinka xyz123", 500));

    const korisnik = await napraviKorisnikaSaFirmom();
    const tajnaPorukaKorisnika = "Ovo je tajna poruka koja ne sme da se pojavi u logu xyz123.";
    const { dogadjaji } = await pokupiDogadjaje(korisnik.id, { poruka: tajnaPorukaKorisnika });

    expect(dogadjaji).toEqual([{ tip: "greska", poruka: "AI knjigovođa trenutno nije dostupan, pokušaj ponovo malo kasnije." }]);

    for (const poziv of spyError.mock.calls) {
      const tekst = poziv.map(String).join(" ");
      expect(tekst).not.toContain("tajna lozinka");
      expect(tekst).not.toContain(tajnaPorukaKorisnika);
    }
    expect(spyError).toHaveBeenCalledWith(expect.stringContaining("500"));
  });
});

describe("lazanRezimAiKnjigovodjeAktivan", () => {
  it("van produkcije: aktivan kad je FAKE_AI_KNJIGOVODJA=1", () => {
    process.env.FAKE_AI_KNJIGOVODJA = "1";
    expect(lazanRezimAiKnjigovodjeAktivan()).toBe(true);
  });

  it("zaključan u produkciji čak i kad je FAKE_AI_KNJIGOVODJA=1", () => {
    const prethodniEnv = process.env.NODE_ENV;
    process.env.FAKE_AI_KNJIGOVODJA = "1";
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      expect(lazanRezimAiKnjigovodjeAktivan()).toBe(false);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prethodniEnv;
    }
  });

  it("lažni režim zaista preskače mrežni poziv i poziva pravi alat za 'limit' pitanja", async () => {
    process.env.FAKE_AI_KNJIGOVODJA = "1";
    const korisnik = await napraviKorisnikaSaFirmom();
    const { dogadjaji } = await pokupiDogadjaje(korisnik.id, { poruka: "Koliki mi je limit?" });

    expect(mockCreate).not.toHaveBeenCalled();
    expect(dogadjaji[0]).toEqual({ tip: "alat", naziv: "limit_pausalca" });
  });
});
