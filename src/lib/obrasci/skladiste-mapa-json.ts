// Korak "Mejlovi banke 8c" - RAZVOJNA implementacija SkladisteMapaObrasca (zadatak tačka 2: "za sada
// implementiraj samo razvojnu varijantu u JSON fajlu u test-mejlovi/, bez baze, bez migracije"). Trajno
// skladište u bazi se odlučuje kasnije (Korak 8g) - ovaj fajl postoji SAMO za lokalni razvoj/testove, folder
// test-mejlovi/ je u .gitignore.
import fs from "node:fs/promises";
import path from "node:path";
import type { MapaObrasca, SkladisteMapaObrasca } from "./mapa-obrasca";

export const PODRAZUMEVANA_PUTANJA_SKLADISTA = path.join(process.cwd(), "test-mejlovi", "mape-obrazaca.json");

type SadrzajFajla = Record<string, MapaObrasca>;

async function ucitajCeoFajl(putanja: string): Promise<SadrzajFajla> {
  try {
    const sirovo = await fs.readFile(putanja, "utf8");
    const razjasnjeno = JSON.parse(sirovo);
    if (typeof razjasnjeno === "object" && razjasnjeno !== null) return razjasnjeno as SadrzajFajla;
    return {};
  } catch {
    return {};
  }
}

export class JsonSkladisteMapaObrasca implements SkladisteMapaObrasca {
  constructor(private readonly putanja: string = PODRAZUMEVANA_PUTANJA_SKLADISTA) {}

  async ucitaj(otisak: string): Promise<MapaObrasca | null> {
    const sadrzaj = await ucitajCeoFajl(this.putanja);
    return sadrzaj[otisak] ?? null;
  }

  async sacuvaj(otisak: string, mapa: MapaObrasca): Promise<void> {
    const sadrzaj = await ucitajCeoFajl(this.putanja);
    sadrzaj[otisak] = mapa;
    await fs.mkdir(path.dirname(this.putanja), { recursive: true });
    await fs.writeFile(this.putanja, JSON.stringify(sadrzaj, null, 2), "utf8");
  }
}
