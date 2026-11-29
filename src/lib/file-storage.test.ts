// Storage sloj (Korak 10e-1) - testira SE SAMA lokalnu implementaciju direktno (ne preko interfejsa),
// pošto je to jedina implementacija koja danas postoji. UPLOAD_DIR je već postavljen na izolovan,
// jedinstven folder u vitest.setup.ts (ne dira pravi UPLOAD_DIR niti developerov disk van testova).
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { fileStorage } from "./file-storage";

describe("fileStorage (lokalna implementacija)", () => {
  const sacuvaniKljucevi: string[] = [];

  afterAll(async () => {
    for (const kljuc of sacuvaniKljucevi) {
      await fileStorage.delete(kljuc);
    }
  });

  it("save vraća ključ koji završava na datu ekstenziju, read vraća IDENTIČAN sadržaj", async () => {
    const sadrzaj = Buffer.from("probni sadržaj fajla, Korak 10e-1");
    const kljuc = await fileStorage.save(sadrzaj, ".pdf");
    sacuvaniKljucevi.push(kljuc);

    expect(kljuc.endsWith(".pdf")).toBe(true);
    const procitano = await fileStorage.read(kljuc);
    expect(procitano.equals(sadrzaj)).toBe(true);
  });

  it("svaki poziv save vraća RAZLIČIT ključ, čak i za isti sadržaj", async () => {
    const sadrzaj = Buffer.from("isti sadržaj");
    const prvi = await fileStorage.save(sadrzaj, ".png");
    const drugi = await fileStorage.save(sadrzaj, ".png");
    sacuvaniKljucevi.push(prvi, drugi);
    expect(prvi).not.toBe(drugi);
  });

  it("ključ NIKAD ne sadrži originalno ime fajla (samo generisan UUID + ekstenzija)", async () => {
    const kljuc = await fileStorage.save(Buffer.from("x"), ".jpg");
    sacuvaniKljucevi.push(kljuc);
    expect(kljuc).not.toMatch(/resenje|poreska|original/i);
    expect(kljuc).toMatch(/^[0-9a-f-]{36}\.jpg$/i);
  });

  it("delete uklanja fajl sa diska (čitanje posle brisanja baca grešku)", async () => {
    const kljuc = await fileStorage.save(Buffer.from("obrisi me"), ".pdf");
    await fileStorage.delete(kljuc);
    await expect(fileStorage.read(kljuc)).rejects.toThrow();
  });

  it("delete nepostojećeg ključa tiho uspeva (force, ne baca grešku)", async () => {
    await expect(fileStorage.delete(`${randomUUID()}.pdf`)).resolves.toBeUndefined();
  });

  it("read/delete odbijaju ključ koji ne prati očekivan oblik (odbrana, ne izlazi iz UPLOAD_DIR)", async () => {
    await expect(fileStorage.read("../../etc/passwd")).rejects.toThrow(/Neispravan ključ/);
    await expect(fileStorage.delete("../../etc/passwd")).rejects.toThrow(/Neispravan ključ/);
  });

  it("fajl stvarno postoji na disku u UPLOAD_DIR (ne samo u memoriji)", async () => {
    const sadrzaj = Buffer.from("provera stvarnog diska");
    const kljuc = await fileStorage.save(sadrzaj, ".png");
    sacuvaniKljucevi.push(kljuc);
    const saDiska = await readFile(path.join(process.env.UPLOAD_DIR!, kljuc));
    expect(saDiska.equals(sadrzaj)).toBe(true);
  });
});
