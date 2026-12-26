// AI knjigovođa - bezbedan prikaz odgovora asistenta: model ume da vrati markdown (**podebljano**,
// liste), ekran ga mora prikazati kao formatiran tekst, ne sirove zvezdice/crtice. Podržano je SAMO
// ono što sistemski prompt (ai-knjigovodja-prompt.ts) traži od modela: pasusi (prazan red), novi red,
// **podebljano**, nabrajanje ("- "/"* ") i numerisana lista ("1. "). Sve ostalo ostaje običan tekst -
// nema HTML-a iz modela, nema linkova ni slika. Parsiranje je čista funkcija nad celim tekstom do sada
// primljenim (ne čuva stanje), pa radi i nad nedovršenim tekstom tokom streaminga: npr. nezatvoreno
// "**" bez para ostaje vidljivo kao običan tekst dok ne stigne zatvarajući par.

export type OdgovorBlok =
  | { vrsta: "pasus"; linije: string[] }
  | { vrsta: "lista"; stavke: string[] }
  | { vrsta: "numerisanaLista"; stavke: string[] };

export type InlineDeo = { tekst: string } | { podebljano: string };

function klasifikujLiniju(linija: string): "prazna" | "bullet" | "broj" | "tekst" {
  if (linija.trim() === "") return "prazna";
  if (/^[-*] /.test(linija)) return "bullet";
  if (/^\d+\. /.test(linija)) return "broj";
  return "tekst";
}

export function parsirajOdgovorAsistenta(tekst: string): OdgovorBlok[] {
  const blokovi: OdgovorBlok[] = [];
  let tekuci: OdgovorBlok | null = null;

  for (const linija of tekst.split("\n")) {
    const vrsta = klasifikujLiniju(linija);

    if (vrsta === "prazna") {
      tekuci = null;
      continue;
    }

    if (vrsta === "bullet") {
      const stavka = linija.replace(/^[-*] /, "");
      if (tekuci?.vrsta === "lista") {
        tekuci.stavke.push(stavka);
      } else {
        tekuci = { vrsta: "lista", stavke: [stavka] };
        blokovi.push(tekuci);
      }
      continue;
    }

    if (vrsta === "broj") {
      const stavka = linija.replace(/^\d+\. /, "");
      if (tekuci?.vrsta === "numerisanaLista") {
        tekuci.stavke.push(stavka);
      } else {
        tekuci = { vrsta: "numerisanaLista", stavke: [stavka] };
        blokovi.push(tekuci);
      }
      continue;
    }

    if (tekuci?.vrsta === "pasus") {
      tekuci.linije.push(linija);
    } else {
      tekuci = { vrsta: "pasus", linije: [linija] };
      blokovi.push(tekuci);
    }
  }

  return blokovi;
}

// Jedini podržani inline stil je **podebljano**. Nezatvoreno "**" (nema drugog para do kraja teksta -
// slučaj tokom streaminga) ostaje u izlazu kao običan tekst, zvezdice uključene.
export function parsirajInlinePodebljano(tekst: string): InlineDeo[] {
  const delovi: InlineDeo[] = [];
  let obican = "";
  let i = 0;

  while (i < tekst.length) {
    if (tekst[i] === "*" && tekst[i + 1] === "*") {
      const kraj = tekst.indexOf("**", i + 2);
      if (kraj !== -1) {
        if (obican) {
          delovi.push({ tekst: obican });
          obican = "";
        }
        delovi.push({ podebljano: tekst.slice(i + 2, kraj) });
        i = kraj + 2;
        continue;
      }
    }
    obican += tekst[i];
    i += 1;
  }

  if (obican) delovi.push({ tekst: obican });
  return delovi;
}
