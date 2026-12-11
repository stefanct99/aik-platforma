// Čista logika za scripts/simuliraj-mejl-banke.ts i scripts/ocisti-mejl-banke-simulaciju.ts - IZDVOJENO
// u poseban fajl (bez mreže/baze/fs) da bi parser formata fajla i zaštita "samo lokalno" bili testirani
// kao čiste funkcije (zadatak "Napravi DEV alat za simulaciju..." tačka 8) - isti razlog razdvajanja kao
// svuda u projektu (npr. prijem-mejla-db.ts vs. route.ts).

export type ProcitanMejlSimulatora = {
  od: string;
  odgovorNa: string | null;
  naslov: string;
  prilozi: string[]; // putanje kako su napisane u fajlu (relativne, nerazrešene - fs čita pozivalac)
  telo: string;
};

export type RezultatParsiranjaMejla = { ok: true; mejl: ProcitanMejlSimulatora } | { ok: false; greska: string };

const DOZVOLJENA_ZAGLAVLJA = ["Od", "Odgovor-na", "Naslov", "Prilog"] as const;

// Format (zadatak): "Od:", "Odgovor-na:" (opciono), "Naslov:", prazan red, telo kao običan tekst,
// opciono "Prilog:" (putanja do .pdf ili .txt u istom folderu - može se ponoviti za više priloga).
export function parsirajMejlSimulatora(sirov: string): RezultatParsiranjaMejla {
  const normalizovano = sirov.replace(/\r\n/g, "\n");
  const indeksPraznogReda = normalizovano.indexOf("\n\n");
  if (indeksPraznogReda === -1) {
    return { ok: false, greska: "Nedostaje prazan red koji razdvaja zaglavlje od tela mejla." };
  }

  const zaglavljeDeo = normalizovano.slice(0, indeksPraznogReda);
  const telo = normalizovano.slice(indeksPraznogReda + 2).trim();

  let od: string | null = null;
  let odgovorNa: string | null = null;
  let naslov: string | null = null;
  const prilozi: string[] = [];

  for (const sirovaLinija of zaglavljeDeo.split("\n")) {
    const linija = sirovaLinija.trim();
    if (!linija) continue;
    const poklapanje = linija.match(/^([^:]+):\s*(.*)$/);
    if (!poklapanje) {
      return { ok: false, greska: `Neočekivana linija u zaglavlju: "${linija}" (očekivano "Naziv: vrednost").` };
    }
    const [, nazivSirov, vrednost] = poklapanje;
    const naziv = nazivSirov.trim();
    if (!(DOZVOLJENA_ZAGLAVLJA as readonly string[]).includes(naziv)) {
      return {
        ok: false,
        greska: `Nepoznato zaglavlje "${naziv}:" - dozvoljena su: ${DOZVOLJENA_ZAGLAVLJA.join(", ")}.`,
      };
    }
    if (naziv === "Od") {
      if (od !== null) return { ok: false, greska: 'Zaglavlje "Od:" se pojavljuje više puta.' };
      od = vrednost.trim();
    } else if (naziv === "Odgovor-na") {
      if (odgovorNa !== null) return { ok: false, greska: 'Zaglavlje "Odgovor-na:" se pojavljuje više puta.' };
      odgovorNa = vrednost.trim();
    } else if (naziv === "Naslov") {
      if (naslov !== null) return { ok: false, greska: 'Zaglavlje "Naslov:" se pojavljuje više puta.' };
      naslov = vrednost.trim();
    } else if (naziv === "Prilog") {
      if (vrednost.trim()) prilozi.push(vrednost.trim());
    }
  }

  if (!od) return { ok: false, greska: 'Nedostaje obavezno zaglavlje "Od:".' };
  if (!naslov) return { ok: false, greska: 'Nedostaje obavezno zaglavlje "Naslov:".' };
  if (!telo) return { ok: false, greska: "Telo mejla (posle praznog reda) je prazno." };

  return { ok: true, mejl: { od, odgovorNa, naslov, prilozi, telo } };
}

// Zadatak tačka 3 ("Bezbednost"): alat radi SAMO van produkcije i SAMO prema lokalnoj bazi. Host se
// poredi TAČNO posle parsiranja URL-a (new URL(...).hostname) - ne "sadrži localhost" nagađanjem, da npr.
// "localhost.napadac.com" ne bi prošao kao lokalan.
const LOKALNI_HOSTOVI = new Set(["localhost", "127.0.0.1", "::1"]);

export type RezultatProvereLokalnogOkruzenja = { ok: true } | { ok: false; razlog: string };

export function proveriLokalnoOkruzenje(ulaz: {
  nodeEnv: string | undefined;
  databaseUrl: string | undefined;
}): RezultatProvereLokalnogOkruzenja {
  if (ulaz.nodeEnv === "production") {
    return { ok: false, razlog: "NODE_ENV je production - ovaj alat odbija da radi u produkciji." };
  }
  if (!ulaz.databaseUrl) {
    return { ok: false, razlog: "DATABASE_URL nije podešen." };
  }
  let host: string;
  try {
    host = new URL(ulaz.databaseUrl).hostname.toLowerCase();
  } catch {
    return { ok: false, razlog: "DATABASE_URL nije ispravan URL." };
  }
  if (!LOKALNI_HOSTOVI.has(host)) {
    return { ok: false, razlog: `Baza nije lokalna (host "${host}") - ovaj alat radi SAMO prema localhost bazi.` };
  }
  return { ok: true };
}
