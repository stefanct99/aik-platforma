// Pokreće Next.js server za E2E testove (Playwright webServer), na posebnom portu, nad test bazom
// (aik_test) - NIKAD nad aik_dev. Bezbednosna provera (proveriDaJeTestBaza) se radi OVDE, pre spawn-a, u
// istom duhu kao scripts/pripremi-test-bazu.ts.
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { config } from "dotenv";
import { proveriDaJeTestBaza } from "../src/lib/test-db-safety";

config({ path: ".env.local" });
proveriDaJeTestBaza(process.env.DATABASE_URL_TEST);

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
    // Korak "Mejlovi banke 3": dozvoljava "?fxProdatoAmount=" upit-parametar na ruti dokument/[vrsta]
    // SAMO ovde (E2E server) - u produkciji ta promenljiva ne postoji, pa upit nikad ne menja stvarni iznos
    // prodaje (zadatak - vidi izveštaj).
    E2E_DOZVOLI_UPIT_PRODAJE: "1",
  },
});

child.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => child.kill("SIGTERM"));
process.on("SIGINT", () => child.kill("SIGINT"));
