// Pokreće Next.js server za E2E testove (Playwright webServer), na posebnom portu, nad test bazom
// (aik_test) - NIKAD nad aik_dev. Bezbednosna provera (proveriDaJeTestBaza) se radi OVDE, pre spawn-a, u
// istom duhu kao scripts/pripremi-test-bazu.ts.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { config } from "dotenv";
import { proveriDaJeTestBaza } from "../src/lib/test-db-safety";

config({ path: ".env.local" });
proveriDaJeTestBaza(process.env.DATABASE_URL_TEST);

// Korak 9h: izvor kursa je FIKSAN za ceo proces (src/lib/kursevi/mock.ts) - NIKAD prava mreža u e2e, isti
// razlog kao FAKE_RESENJE_CITANJE/FAKE_MEJL_BANKE_CITANJE ispod ("da se ne troši novac i ne zavisi od
// interneta", a ovde i da e2e ne postane zavisan od toga šta NBS stvarno objavi za "danas"). FAJL (ne env
// promenljiva) - potvrđeno u praksi da Next.js dev server tokom DUGOG procesa (pun e2e paket) ume da
// izgubi ili ponovo primeni environment, pa čak i promenljiva postavljena ovde ispod u `env` nije uvek
// vidljiva kodu koji je čita kasnije u životu procesa; fajl na disku je čita se sveže pri svakom pozivu.
// GBP je JEDINA valuta u mapi - rezervisana isključivo za e2e/kursevi-9h.spec.ts (nijedan drugi e2e fajl je
// ne koristi) - EUR/USD ostaju bez kursa (kao pre ovog koraka), da se nijedan postojeći test ne promeni.
// CHF je namerno izostavljen (isti spec, test "izvor nema tu valutu").
const MOCK_FAJL = path.join(".playwright", ".kurs-izvor-mock.json");
mkdirSync(path.dirname(MOCK_FAJL), { recursive: true });
writeFileSync(MOCK_FAJL, JSON.stringify({ GBP: 135.5 }));

const port = process.env.E2E_PORT ?? "3100";

// Korak 10e-1: isti princip kao DATABASE_URL ispod - E2E server NIKAD ne piše fajlove u pravi UPLOAD_DIR
// (developerov disk), nego u izolovan folder (UPLOAD_DIR_TEST, podrazumevano van repozitorijuma).
const uploadDirTest = process.env.UPLOAD_DIR_TEST || path.join(tmpdir(), "aik-platforma-uploads-e2e");

const child = spawn("npx", ["next", "dev", "-p", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: process.env.DATABASE_URL_TEST,
    UPLOAD_DIR: uploadDirTest,
    BETTER_AUTH_URL: `http://localhost:${port}`,
    NODE_ENV: "development",
    // Korak 10e-2: E2E server NIKAD ne zove pravi AI servis (zadatak: "da se ne troši novac i ne zavisi
    // od interneta") - resenje-citanje.ts prepoznaje ovu promenljivu i vraća lažan rezultat.
    FAKE_RESENJE_CITANJE: "1",
    // Korak "Mejlovi banke 2": isti princip kao FAKE_RESENJE_CITANJE iznad, za mejl-banke-citanje.ts.
    FAKE_MEJL_BANKE_CITANJE: "1",
    // "Prvi ulaz" deo 2 (uvoz podataka): isti princip kao FAKE_RESENJE_CITANJE iznad, za
    // uvoz-podataka/parsiranje-ai.ts (PDF i xlsx/csv kad determinističko mapiranje ne uspe).
    FAKE_UVOZ_CITANJE: "1",
    // Korak "Mejlovi banke 8h": isti princip, za prepoznavanje/mapiranje PRAVOG obrasca banke
    // (mapa-obrasca.ts) - e2e nikad ne zove pravi AI servis za ovo, koristi laznaMapaObrasca preko
    // OBRASCI_TEST_* markera u sintetičkim fixture-ima (e2e/fixtures/obrasci/).
    FAKE_MAPA_OBRASCA: "1",
    // Korak 8h NASTAVAK 3 (zadatak tačka 3, regresija otkrivena dok su pravljeni testovi za tačku 1/2) -
    // isti princip kao FAKE_MAPA_OBRASCA iznad, za vizuelnu AI proveru POSLE popune (popuni-obrazac.ts,
    // "popravka tačka 3"). Ova promenljiva je OTKAD je ta provera uvedena nedostajala ovde - e2e nijednom
    // ranije nije stvarno prolazio kroz popunu/pregled RAVNOG obrasca (dinarsko obaveštenje ili bilo koji
    // sintetički test PDF bez AcroForm polja uvek pokreće proveru, trebaVizuelnaProvera), pa je ovaj pravi
    // (spor, mrežni) AI poziv ostao neprimećen dok tačka 1/2 ovog zadatka nije prvi put naterala postojeće
    // e2e testove da stvarno pozovu /odobri sa pravim prepoznatim prilogom. Bez ovoga e2e pravi stvaran,
    // spor poziv ka Anthropic API-ju (nekoliko sekundi po pozivu, x2 za oba taba kad je devizni) i zavisi
    // od interneta - isti razlog kao svi ostali FAKE_* flagovi.
    FAKE_VIZUELNA_PROVERA_POPUNE: "1",
    // Korak "Mejlovi banke 3": dozvoljava "?fxProdatoAmount=" upit-parametar na ruti dokument/[vrsta]
    // SAMO ovde (E2E server) - u produkciji ta promenljiva ne postoji, pa upit nikad ne menja stvarni iznos
    // prodaje (zadatak - vidi izveštaj).
    E2E_DOZVOLI_UPIT_PRODAJE: "1",
    // AI knjigovođa, Korak 3 od 3 (zadatak "LAZNI REZIM ZA TESTOVE") - isti princip kao svi FAKE_* flagovi
    // iznad: e2e nikad ne zove pravi Anthropic API, dobija deterministički odgovor iz lazanOdgovor()
    // (src/lib/ai-knjigovodja.ts) - ta provera je već zaključana van produkcije, ovde se samo postavlja.
    FAKE_AI_KNJIGOVODJA: "1",
  },
});

child.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => child.kill("SIGTERM"));
process.on("SIGINT", () => child.kill("SIGINT"));
