// Izolovana funkcija za slanje mejlova (Korak 5): ISTA funkcija za sve mejlove (magic link, potvrda
// e-maila, reset lozinke). TODO: zameniti pravim servisom za transakcione mejlove sa verifikovanim
// domenom (Plan prelaska, odeljak 2). Dok taj servis ne postoji, link se samo ispisuje ovde.
//
// Mejlovi banke, Korak 6c (dopuna, e2e/mejlovi-banke-auto-slanje.spec.ts, scenariji "i"/"j"): FAKE_MEJL_BANKE_CITANJE
// je ISTA zastavica koju scripts/e2e-server.ts već postavlja ISKLJUČIVO za e2e (mejl-banke-citanje.ts) -
// ovde se ponovo koristi (ne nova, posebna) da e2e test može da simulira neuspelo slanje/obaveštenje bez
// mreže. Marker ide u NASLOV (jedino polje koje e2e test direktno kontroliše za oba poziva - subjekat
// originalnog mejla za posaljiMejlBanci, naziv klijenta/posiljaoca za posaljiRazvojniMejl), nikad u samu
// logiku odlučivanja - van e2e ($FAKE_MEJL_BANKE_CITANJE nije "1") ovaj marker ne menja ništa.
const E2E_FAKE_REZIM = process.env.FAKE_MEJL_BANKE_CITANJE === "1" && process.env.NODE_ENV !== "production";

export async function posaljiRazvojniMejl(to: string, naslov: string, url: string): Promise<void> {
  if (E2E_FAKE_REZIM && naslov.includes("E2E_MB_OBAVESTENJE_GRESKA")) {
    throw new Error("E2E: simulirana greška slanja obaveštenja.");
  }
  console.log(`\n[RAZVOJNI REŽIM] ${naslov} za ${to}:\n${url}\n`);
}

// Mejlovi banke (Korak "Mejlovi banke 4", "Odobri i pošalji banci") - ISTA razvojna konvencija kao
// posaljiRazvojniMejl iznad (samo ispis u konzolu, NIKAD stvarno slanje), drugačiji oblik parametara jer
// ovde nema jednog "linka" nego naslov/poruku/imena priloga i opcionu kopiju vlasniku.
export async function posaljiMejlBanci(ulaz: {
  to: string;
  cc: string | null;
  naslov: string;
  poruka: string;
  prilozi: string[];
}): Promise<void> {
  if (E2E_FAKE_REZIM && ulaz.naslov.includes("E2E_MB_SLANJE_GRESKA")) {
    throw new Error("E2E: simulirana greška slanja banci.");
  }
  const kopija = ulaz.cc ? `\nKopija: ${ulaz.cc}` : "";
  console.log(
    `\n[RAZVOJNI REŽIM] Mejl banci na ${ulaz.to}${kopija}\nNaslov: ${ulaz.naslov}\n\n${ulaz.poruka}\n\nPrilozi: ${ulaz.prilozi.join(", ")}\n`,
  );
}
