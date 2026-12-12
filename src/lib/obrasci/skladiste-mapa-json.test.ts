// Korak "Mejlovi banke 8c" - testovi za razvojnu JSON implementaciju SkladisteMapaObrasca.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { JsonSkladisteMapaObrasca } from "./skladiste-mapa-json";
import type { MapaObrasca } from "./mapa-obrasca";

const PRIVREMENE_PUTANJE: string[] = [];
afterEach(async () => {
  for (const p of PRIVREMENE_PUTANJE.splice(0)) {
    await fs.rm(p, { force: true });
    await fs.rm(path.dirname(p), { recursive: true, force: true }).catch(() => {});
  }
});

async function novaPrivremenaPutanja(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "obrasci-skladiste-"));
  const putanja = path.join(dir, "mape-obrazaca.json");
  PRIVREMENE_PUTANJE.push(putanja);
  return putanja;
}

const PRIMER_MAPE: MapaObrasca = {
  vrsta: "zahtev_prodaja_deviza",
  vrstaPredlogAi: "zahtev_prodaja_deviza",
  uloge: { naziv: { cilj: { tip: "polje", ime: "Naziv" }, pouzdanost: 0.95, obrazlozenje: "test" } },
};

describe("JsonSkladisteMapaObrasca", () => {
  it("ucitaj vraća null kad fajl ne postoji", async () => {
    const skladiste = new JsonSkladisteMapaObrasca(await novaPrivremenaPutanja());
    expect(await skladiste.ucitaj("nepostojeci-otisak")).toBeNull();
  });

  it("sacuvaj pa ucitaj - vraća ISTU mapu", async () => {
    const skladiste = new JsonSkladisteMapaObrasca(await novaPrivremenaPutanja());
    await skladiste.sacuvaj("otisak-1", PRIMER_MAPE);
    expect(await skladiste.ucitaj("otisak-1")).toEqual(PRIMER_MAPE);
  });

  it("više otisaka u istom fajlu ne pregazi jedan drugi", async () => {
    const skladiste = new JsonSkladisteMapaObrasca(await novaPrivremenaPutanja());
    await skladiste.sacuvaj("otisak-1", PRIMER_MAPE);
    await skladiste.sacuvaj("otisak-2", { vrsta: "obavestenje_dinarsko", vrstaPredlogAi: "obavestenje_dinarsko", uloge: {} });

    expect((await skladiste.ucitaj("otisak-1"))?.vrsta).toBe("zahtev_prodaja_deviza");
    expect((await skladiste.ucitaj("otisak-2"))?.vrsta).toBe("obavestenje_dinarsko");
  });
});
