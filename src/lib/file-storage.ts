// Skladište za učitane fajlove (Korak 10e-1) - jedan sloj (interfejs) iza kog stoji implementacija,
// danas lokalni disk. Kasnije se menja SAMO implementacija (npr. S3/Vercel Blob), pozivaoci (actions.ts)
// se ne diraju. Folder se zadaje promenljivom okruženja UPLOAD_DIR (van repozitorijuma po
// podrazumevanoj vrednosti - vidi DEFAULT_UPLOAD_DIR), čitano LENJO (ne na importu modula) da testovi
// (vitest.setup.ts, scripts/e2e-server.ts) mogu da je postave na izolovan folder pre prvog poziva.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const DEFAULT_UPLOAD_DIR = path.join(tmpdir(), "aik-platforma-uploads");

function uploadDir(): string {
  return process.env.UPLOAD_DIR || DEFAULT_UPLOAD_DIR;
}

// storageKey je UUID + ekstenzija (npr. "b3f1...-9a2c.pdf") - generiše ga SAMO ova datoteka (nikad
// pozivalac), nikad izvedeno od korisnikovog imena fajla. Provera oblika ispod je odbrambena (čak i da
// neko pozove read/delete sa lošim ključem, ne sme da izađe iz uploadDir()).
const OBLIK_KLJUCA = /^[0-9a-f-]{36}\.[a-z0-9]{1,5}$/i;

function proveriKljuc(storageKey: string): void {
  if (!OBLIK_KLJUCA.test(storageKey)) {
    throw new Error(`Neispravan ključ fajla: "${storageKey}".`);
  }
}

export interface FileStorage {
  save(data: Buffer, ekstenzija: string): Promise<string>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}

class LocalFileStorage implements FileStorage {
  async save(data: Buffer, ekstenzija: string): Promise<string> {
    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    const storageKey = `${randomUUID()}${ekstenzija}`;
    await writeFile(path.join(dir, storageKey), data);
    return storageKey;
  }

  async read(storageKey: string): Promise<Buffer> {
    proveriKljuc(storageKey);
    return readFile(path.join(uploadDir(), storageKey));
  }

  async delete(storageKey: string): Promise<void> {
    proveriKljuc(storageKey);
    await rm(path.join(uploadDir(), storageKey), { force: true });
  }
}

export const fileStorage: FileStorage = new LocalFileStorage();
