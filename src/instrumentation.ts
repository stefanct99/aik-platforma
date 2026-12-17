// Next.js fajl-konvencija (register() se zove TAČNO JEDNOM kad se pokrene nova instanca servera - dev,
// produkcija, SVAKI deploy - pre nego što server počne da opslužuje zahteve).
//
// Korak "Mejlovi banke 8h", zadatak: seed poznatih otisaka obrazaca banke (FormTemplate) ne sme da zavisi
// od toga da je neko ručno pokrenuo scripts/seed-obrasci.ts nad bazom - mora stizati sam, za SVAKU novu
// bazu/deploy (aik_dev, aik_test preko scripts/e2e-seed.ts, i produkciju preko OVOG fajla). upisiSeedPoznatihObrazaca
// je idempotentan (upsert po otisku, ne prepisuje postojeći red) - bezbedno se zove pri SVAKOM pokretanju.
export async function register() {
  // register() se poziva i za Node.js i za Edge runtime - Prisma radi samo u Node.js (isti princip kao
  // svaki drugi DB pristup u projektu).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { upisiSeedPoznatihObrazaca } = await import("./lib/obrasci/seed");
    await upisiSeedPoznatihObrazaca().catch((greska) => {
      // NIKAD ne sme da obori pokretanje servera (zadatak - isti princip kao svaki AI/mrežni poziv u
      // projektu: neuspeh ovde znači samo da se poznati otisci mapiraju kasnije, uživo, pri prvom mejlu).
      console.error("Seed poznatih obrazaca banke nije uspeo pri pokretanju servera:", greska);
    });
  }
}
