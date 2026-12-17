// Korak "Mejlovi banke 8h" - trajno (bazno) skladište SkladisteMapaObrasca (zadatak tačka 1/2), zamenjuje
// JsonSkladisteMapaObrasca (skladiste-mapa-json.ts, ostaje samo kao IZVOR SEED podataka - videti seed.ts).
// GLOBALNA tabela (FormTemplate, nije po firmi) - isti princip kao PrismaAdapter za ExchangeRate (Korak 9h):
// fizički obrazac je isti za sve firme koje šalju istoj banci, otisak je ključ, ne businessId.
import { prisma } from "../prisma";
import type { MapaObrasca, SkladisteMapaObrasca } from "./mapa-obrasca";

export class PrismaSkladisteMapaObrasca implements SkladisteMapaObrasca {
  async ucitaj(otisak: string): Promise<MapaObrasca | null> {
    const red = await prisma.formTemplate.findUnique({ where: { fingerprint: otisak }, select: { mapa: true } });
    return (red?.mapa as MapaObrasca | undefined) ?? null;
  }

  async sacuvaj(otisak: string, mapa: MapaObrasca): Promise<void> {
    await prisma.formTemplate.upsert({
      where: { fingerprint: otisak },
      create: { fingerprint: otisak, tip: mapa.vrsta, mapa: mapa as object, izvor: "ai" },
      update: { tip: mapa.vrsta, mapa: mapa as object, izvor: "ai" },
    });
  }
}
