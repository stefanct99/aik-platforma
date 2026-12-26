// AI knjigovođa, Korak 3 od 3 - klijentski parser SSE toka sa POST endpointa /api/ai-knjigovodja/poruka
// (EventSource ne radi za POST, zadatak tačka 2) - čista funkcija nad akumuliranim tekstom. fetch +
// ReadableStream dovode tekst u proizvoljnim komadima: jedan "event: X\ndata: Y\n\n" blok može stići u više
// komada ILI više blokova može stići u jednom komadu - zato parsiranje radi nad baferom (poziva lac čuva
// `ostatak` i spaja ga sa sledećim komadom), ne nad jednim pozivom read(). Oblik tačno prati sseDogadjaj()
// na serveru (src/app/api/ai-knjigovodja/poruka/route.ts).
export type SseDogadjajKlijenta =
  | { tip: "razgovor"; razgovorId: string }
  | { tip: "alat"; naziv: string }
  | { tip: "tekst"; deo: string }
  | { tip: "kraj"; porukaId: string }
  | { tip: "greska"; poruka: string };

function isObjekat(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

function uDogadjaj(ime: string, podaci: unknown): SseDogadjajKlijenta | null {
  if (!isObjekat(podaci)) return null;
  switch (ime) {
    case "razgovor":
      return typeof podaci.razgovorId === "string" ? { tip: "razgovor", razgovorId: podaci.razgovorId } : null;
    case "alat":
      return typeof podaci.naziv === "string" ? { tip: "alat", naziv: podaci.naziv } : null;
    case "tekst":
      return typeof podaci.deo === "string" ? { tip: "tekst", deo: podaci.deo } : null;
    case "kraj":
      return typeof podaci.porukaId === "string" ? { tip: "kraj", porukaId: podaci.porukaId } : null;
    case "greska":
      return typeof podaci.poruka === "string" ? { tip: "greska", poruka: podaci.poruka } : null;
    default:
      return null;
  }
}

// Parsira SVE kompletne "event: .../data: ...\n\n" blokove iz bafera (prethodni ostatak + novopristigli
// komad). Vraća prepoznate događaje (nepoznato ime događaja ili neispravan JSON/oblik se tiho preskače -
// bolje da jedan nepoznat komad nestane nego da sruši ceo prikaz razgovora) i `ostatak` - tekst POSLE
// poslednjeg "\n\n" koji pozivalac čuva i prosleđuje uz SLEDEĆI komad (nedovršen blok, npr. prekinut tok
// usred "data:" reda - ako se tok tu i prekine, taj ostatak jednostavno nikad ne postane događaj).
export function parsirajSseBafer(bafer: string): { dogadjaji: SseDogadjajKlijenta[]; ostatak: string } {
  const delovi = bafer.split("\n\n");
  const ostatak = delovi.pop() ?? "";
  const dogadjaji: SseDogadjajKlijenta[] = [];

  for (const blok of delovi) {
    let ime: string | null = null;
    const redoviPodataka: string[] = [];
    for (const sirovRed of blok.split("\n")) {
      const red = sirovRed.endsWith("\r") ? sirovRed.slice(0, -1) : sirovRed;
      if (red.startsWith("event:")) ime = red.slice("event:".length).trim();
      else if (red.startsWith("data:")) redoviPodataka.push(red.slice("data:".length).trim());
    }
    if (!ime || redoviPodataka.length === 0) continue;
    try {
      const podaci: unknown = JSON.parse(redoviPodataka.join("\n"));
      const dogadjaj = uDogadjaj(ime, podaci);
      if (dogadjaj) dogadjaji.push(dogadjaj);
    } catch {
      // Neispravan JSON - preskače se (odbrana unapred, ne bi trebalo da se desi u praksi).
    }
  }

  return { dogadjaji, ostatak };
}
