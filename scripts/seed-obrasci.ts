// Korak "Mejlovi banke 8h" - ručno pokretanje seed-a poznatih obrazaca (FormTemplate) nad TEKUĆOM bazom
// (DATABASE_URL iz .env.local, podrazumevano aik_dev - isti princip kao "npx prisma migrate dev", BEZ
// prebacivanja na test bazu). Idempotentno (upisiSeedPoznatihObrazaca), sme da se pokrene više puta.
import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const { upisiSeedPoznatihObrazaca, POZNATI_OBRASCI_SEED } = await import("../src/lib/obrasci/seed");
  await upisiSeedPoznatihObrazaca();
  console.log(`Seed obrazaca upisan (${POZNATI_OBRASCI_SEED.length} poznatih otisaka).`);
}

main();
