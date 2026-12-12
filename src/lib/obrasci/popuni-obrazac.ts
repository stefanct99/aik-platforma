// Korak "Mejlovi banke 8c" (+ popravka) - POPUNJAVANJE obrasca. pdf-lib za upis (polja i tačke, slika
// potpisa), @pdf-lib/fontkit + Noto Sans (OFL, vidi fonts/OFL.txt) za srpska slova u crtanom tekstu i u
// AcroForm poljima (podrazumevani Helvetica font nema Č/Ć/Đ). Sam UPIS je i dalje čist kod bez AI - popravka
// tačka 3 dodaje JEDAN dodatni, NEZAVISAN AI poziv POSLE upisa (vizuelna provera posle popune), pokrenut
// uvek za ravne obrasce i kad god je bilo koja upisana uloga ispod praga pouzdanosti za tu proveru.
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import fs from "node:fs/promises";
import path from "node:path";
import { izvuciPlanObrasca, type PlanObrasca } from "./plan-obrasca";
import {
  PRAG_POUZDANOSTI_ZA_VIZUELNU_PROVERU,
  ULOGE_OBRASCA,
  vizuelnaProveraPopune,
  type CiljUloge,
  type MapaObrasca,
  type RezultatVizuelneProvere,
  type StavkaZaVizuelnuProveru,
  type UlogaObrasca,
} from "./mapa-obrasca";
import { renderujStranicu } from "./render-obrasca";

export type PodaciZaPopunu = Partial<Record<UlogaObrasca, string>> & {
  // PNG bajtovi probne/stvarne slike potpisa - prava implementacija potpisa (Korak 8d), ovde se samo
  // ubacuje slika u pravougaonik uloge "potpis".
  potpisPng?: Buffer;
};

export type StavkaProvere = { poruka: string; ozbiljno: boolean };

export type ProveraPopune = {
  ok: boolean;
  status: "ok" | "treba_pomoc";
  brojStranicaOk: boolean;
  sveVrednostiNaMestu: boolean;
  nijedanUpisVanStranice: boolean;
  bezPreklapanjaSaPostojecimTekstom: boolean;
  // null = vizuelna provera NIJE pokrenuta (obrazac sa poljima, sve uloge bar PRAG_POUZDANOSTI_ZA_VIZUELNU_PROVERU).
  vizuelnaProvera: RezultatVizuelneProvere | null;
  napomene: StavkaProvere[];
};

export type RezultatPopune = { izlaz: Buffer; provera: ProveraPopune };

const PUTANJA_FONTA = path.join(process.cwd(), "src", "lib", "obrasci", "fonts", "NotoSans-Regular.ttf");
let fontBajtoviPromise: Promise<Buffer> | null = null;
function ucitajFontBajtove(): Promise<Buffer> {
  if (!fontBajtoviPromise) fontBajtoviPromise = fs.readFile(PUTANJA_FONTA);
  return fontBajtoviPromise;
}

type UpisanaTacka = { stranica: number; x: number; y: number; sirina: number; visina: number };

function jeUkljuceno(vrednost: string): boolean {
  return /^(1|true|da|yes)$/i.test(vrednost.trim());
}

function upisiUPolje(
  form: ReturnType<PDFDocument["getForm"]>,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  ime: string,
  vrednost: string,
  napomene: StavkaProvere[],
): void {
  const polje = form.getFields().find((p) => p.getName() === ime);
  if (!polje) {
    napomene.push({ poruka: `Polje "${ime}" nije pronađeno u obrascu.`, ozbiljno: true });
    return;
  }
  try {
    if (polje instanceof PDFTextField) {
      polje.setText(vrednost);
      polje.updateAppearances(font);
    } else if (polje instanceof PDFDropdown) {
      polje.select(vrednost);
      polje.updateAppearances(font);
    } else if (polje instanceof PDFCheckBox) {
      if (jeUkljuceno(vrednost)) polje.check();
      else polje.uncheck();
    } else {
      napomene.push({ poruka: `Polje "${ime}" je neočekivanog oblika, preskočeno.`, ozbiljno: true });
    }
  } catch (greska) {
    napomene.push({ poruka: `Upis u polje "${ime}" nije uspeo: ${(greska as Error).message}`, ozbiljno: true });
  }
}

// Ukloni SVA dugmad (pushButton, npr. "Reset") iz izlaza (zadatak tačka 3) - u statičnom/spljoštenom PDF-u
// dugme nema nikakvu funkciju, samo zbunjuje.
function ukloniDugmeta(form: ReturnType<PDFDocument["getForm"]>, plan: PlanObrasca, napomene: StavkaProvere[]): void {
  const imenaDugmica = new Set(plan.polja.filter((p) => p.tip === "dugme").map((p) => p.ime));
  for (const ime of imenaDugmica) {
    const polje = form.getFields().find((p) => p.getName() === ime);
    if (polje) {
      try {
        form.removeField(polje);
      } catch (greska) {
        napomene.push({ poruka: `Uklanjanje dugmeta "${ime}" nije uspelo: ${(greska as Error).message}`, ozbiljno: false });
      }
    }
  }
}

async function upisiPotpis(
  doc: PDFDocument,
  plan: PlanObrasca,
  cilj: CiljUloge | null,
  potpisPng: Buffer,
  napomene: StavkaProvere[],
): Promise<void> {
  if (!cilj) return;
  let pravougaonik: { stranica: number; x: number; y: number; sirina: number; visina: number };
  if (cilj.tip === "tacka") {
    pravougaonik = cilj;
  } else {
    const poljeIzPlana = plan.polja.find((p) => p.ime === cilj.ime);
    if (!poljeIzPlana) {
      napomene.push({ poruka: `Potpis: polje "${cilj.ime}" nije pronađeno u planu.`, ozbiljno: true });
      return;
    }
    pravougaonik = { stranica: poljeIzPlana.stranica, ...poljeIzPlana.pravougaonik };
  }

  const stranica = doc.getPages()[pravougaonik.stranica];
  if (!stranica) {
    napomene.push({ poruka: `Potpis: stranica ${pravougaonik.stranica} ne postoji.`, ozbiljno: true });
    return;
  }

  let slika;
  try {
    slika = await doc.embedPng(potpisPng);
  } catch (greska) {
    napomene.push({ poruka: `Potpis: slika nije mogla da se ugradi: ${(greska as Error).message}`, ozbiljno: true });
    return;
  }

  // Očuvan odnos stranica slike, bez prelaska ivica pravougaonika uloge (zadatak tačka 3).
  const { width: iw, height: ih } = slika.size();
  const { x, y, sirina, visina } = izracunajPravougaonikZaSliku(iw, ih, pravougaonik);
  stranica.drawImage(slika, { x, y, width: sirina, height: visina });
}

// Visina do koje se slika potpisa uklapa (popravka 4, tačka 3) - kandidat-pravougaonici su sada OBIČNO
// veći od same potpisane linije (min 120x36pt, levo/desno kandidati mogu biti i mnogo širi/viši), pa bi
// puno uklapanje "visina=pravougaonik.visina" razvuklo potpis preko celog kandidata umesto da stoji uz
// liniju/natpis u normalnoj veličini.
const MAX_VISINA_POTPISA = 48;
// Popravka 8, tačka 1 - dodatna, konzervativnija granica kad je sam kandidat (pojas) UŽI od MAX_VISINA_POTPISA:
// slika se NE razvlači do pune visine pojasa (čak i ako bi stala) - ostaje na 36pt, da potpis vizuelno ne
// "dodiruje" rub pojasa odmah uz tuđe mastilo. Kad je pojas >= 48pt, slika sme do pune 48pt granice.
const MAX_VISINA_POTPISA_UZAK_POJAS = 36;

// Čist (bez pdf-lib) proračun gde/koliko da se nacrta slika unutar pravougaonika uloge - OČUVAN odnos
// stranica slike, visina OGRANIČENA na MAX_VISINA_POTPISA (ili MAX_VISINA_POTPISA_UZAK_POJAS za uže
// kandidate - popravka 8), poravnato LEVO i UZ DONJU IVICU kandidata (popravka 4, tačka 3: "poravnata levo
// uz sidro/liniju" - kandidat-pravougaonik počinje baš uz sidro/liniju, pa je donja-leva ivica najbliža
// tački za potpis), NIKAD preko ivica pravougaonika. Izdvojeno iz upisiPotpis radi direktnog testiranja
// matematike bez potrebe za pravim PDF-om/slikom.
export function izracunajPravougaonikZaSliku(
  sirinaSlike: number,
  visinaSlike: number,
  pravougaonik: { x: number; y: number; sirina: number; visina: number },
): { x: number; y: number; sirina: number; visina: number } {
  const razmerSlike = sirinaSlike / visinaSlike;
  const maksimalnaVisina = pravougaonik.visina < MAX_VISINA_POTPISA ? MAX_VISINA_POTPISA_UZAK_POJAS : MAX_VISINA_POTPISA;
  let crtanjeVisina = Math.min(maksimalnaVisina, pravougaonik.visina);
  let crtanjeSirina = crtanjeVisina * razmerSlike;
  if (crtanjeSirina > pravougaonik.sirina) {
    crtanjeSirina = pravougaonik.sirina;
    crtanjeVisina = crtanjeSirina / razmerSlike;
  }
  return {
    x: pravougaonik.x,
    y: pravougaonik.y,
    sirina: crtanjeSirina,
    visina: crtanjeVisina,
  };
}

// Upis u ograničen pravougaonik (ćelija tabele ILI slobodna tačka - popravka 2, tačka 3): tekst levo
// poravnat sa unutrašnjim razmakom (PADDING_UPISA), vertikalno centriran, font se smanjuje do donje granice
// (MIN_FONT_UPISA) ako ne staje na MAX_FONT_UPISA. Vraća null ako ne staje NI na najmanjem fontu - pozivalac
// mora odbiti upis (treba_pomoc), NIKAD ne seći/preklapati. Čista geometrija/merenje fonta, bez pdf-lib
// crtanja - testabilno u izolaciji sa bilo kojim objektom koji ima widthOfTextAtSize/heightAtSize.
const PADDING_UPISA = 1;
const MAX_FONT_UPISA = 10;
const MIN_FONT_UPISA = 7;
const KORAK_FONTA_UPISA = 0.5;

export type MerenjeFonta = {
  widthOfTextAtSize(tekst: string, velicina: number): number;
  heightAtSize(velicina: number, opcije?: { descender?: boolean }): number;
};

export function izracunajUpisUPravougaonik(
  font: MerenjeFonta,
  tekst: string,
  pravougaonik: { x: number; y: number; sirina: number; visina: number },
): { x: number; y: number; velicinaFonta: number } | null {
  const dostupnaSirina = pravougaonik.sirina - 2 * PADDING_UPISA;
  const dostupnaVisina = pravougaonik.visina - 2 * PADDING_UPISA;
  if (dostupnaSirina <= 0 || dostupnaVisina <= 0) return null;

  for (let velicina = MAX_FONT_UPISA; velicina >= MIN_FONT_UPISA; velicina -= KORAK_FONTA_UPISA) {
    const sirinaTeksta = font.widthOfTextAtSize(tekst, velicina);
    const punaVisina = font.heightAtSize(velicina);
    if (sirinaTeksta <= dostupnaSirina && punaVisina <= dostupnaVisina) {
      const ascent = font.heightAtSize(velicina, { descender: false });
      const descent = punaVisina - ascent;
      return {
        x: pravougaonik.x + PADDING_UPISA,
        y: pravougaonik.y + (pravougaonik.visina - punaVisina) / 2 + descent,
        velicinaFonta: velicina,
      };
    }
  }
  return null;
}

function presecajuSe(
  a: { x: number; y: number; sirina: number; visina: number },
  b: { x: number; y: number; sirina: number; visina: number },
): boolean {
  return a.x < b.x + b.sirina && a.x + a.sirina > b.x && a.y < b.y + b.visina && a.y + a.visina > b.y;
}

// Odlučuje da li treba pokrenuti vizuelnu proveru (popravka tačka 3): UVEK za ravne obrasce, ili kad god je
// bilo koja STVARNO upisana uloga (cilj postoji i vrednost je data) ispod PRAG_POUZDANOSTI_ZA_VIZUELNU_PROVERU.
function trebaVizuelnaProvera(planPre: PlanObrasca, mapa: MapaObrasca, podaci: PodaciZaPopunu): boolean {
  if (!planPre.imaPolja) return true;
  for (const uloga of ULOGE_OBRASCA) {
    if (uloga === "potpis") continue;
    const stavka = mapa.uloge[uloga];
    const vrednost = podaci[uloga];
    if (stavka?.cilj && vrednost !== undefined && vrednost !== "" && stavka.pouzdanost < PRAG_POUZDANOSTI_ZA_VIZUELNU_PROVERU) {
      return true;
    }
  }
  if (podaci.potpisPng && mapa.uloge.potpis?.cilj && mapa.uloge.potpis.pouzdanost < PRAG_POUZDANOSTI_ZA_VIZUELNU_PROVERU) {
    return true;
  }
  return false;
}

async function izvrsiVizuelnuProveru(
  izlazBajtovi: Buffer,
  planPre: PlanObrasca,
  mapa: MapaObrasca,
  podaci: PodaciZaPopunu,
  upisaneTacke: UpisanaTacka[],
): Promise<RezultatVizuelneProvere> {
  const stavkeZaProveru: StavkaZaVizuelnuProveru[] = [];
  for (const uloga of ULOGE_OBRASCA) {
    if (uloga === "potpis") continue;
    const stavka = mapa.uloge[uloga];
    const vrednost = podaci[uloga];
    if (stavka?.cilj && vrednost !== undefined && vrednost !== "") stavkeZaProveru.push({ uloga, vrednost });
  }
  if (podaci.potpisPng && mapa.uloge.potpis?.cilj) {
    // Popravka 9, tačka 1 - "geometrijski potvrđen" ako je cilj tipa "tacka" (kandidat iz
    // izracunajKandidateZaPotpis je PROŠAO rasterski filter - inače ne bi postojao). Za AcroForm polje nije
    // primenljivo (nema kandidata).
    stavkeZaProveru.push({ uloga: "potpis", vrednost: "[slika potpisa]", geometrijskiPotvrdjen: mapa.uloge.potpis.cilj.tip === "tacka" });
  }

  try {
    const brojeviStranica = [...new Set(upisaneTacke.map((t) => t.stranica))];
    const ciljneStranice = brojeviStranica.length > 0 ? brojeviStranica : [0];
    const slike = await Promise.all(
      ciljneStranice
        .filter((s) => s < planPre.stranice.length)
        .map((s) => renderujStranicu(izlazBajtovi, s)),
    );
    return await vizuelnaProveraPopune(
      slike.map((s) => ({ stranica: s.stranica, png: s.png })),
      stavkeZaProveru,
    );
  } catch (greska) {
    return { ok: false, razlog: `Vizuelna provera nije uspela: ${(greska as Error).message}` };
  }
}

async function izvrsiProveruPoslePopune(
  izlazBajtovi: Buffer,
  planPre: PlanObrasca,
  podaci: PodaciZaPopunu,
  mapa: MapaObrasca,
  upisaneTacke: UpisanaTacka[],
  napomenePocetne: StavkaProvere[],
): Promise<ProveraPopune> {
  const napomene = [...napomenePocetne];
  let brojStranicaOk = true;
  let nijedanUpisVanStranice = true;
  let bezPreklapanjaSaPostojecimTekstom = true;
  let sveVrednostiNaMestu = true;

  let planPosle: PlanObrasca | null = null;
  try {
    planPosle = await izvuciPlanObrasca(izlazBajtovi);
  } catch (greska) {
    napomene.push({ poruka: `Izlazni PDF nije mogao da se ponovo pročita: ${(greska as Error).message}`, ozbiljno: true });
  }

  if (planPosle) {
    if (planPosle.stranice.length !== planPre.stranice.length) {
      brojStranicaOk = false;
      napomene.push({
        poruka: `Broj stranica se promenio (${planPre.stranice.length} -> ${planPosle.stranice.length}).`,
        ozbiljno: true,
      });
    }

    // Tekst stranice posle popune (uključuje i spljoštene AcroForm vrednosti - potvrđeno u ovom koraku da
    // se vrednosti AcroForm polja NE pojavljuju u getTextContent() dok obrazac nije spljošten, ali POSLE
    // flatten() postaju deo sadržaja stranice, isto kao i crtane tačke).
    const tekstPoStranici = new Map<number, string>();
    for (const stavka of planPosle.tekstualneStavke) {
      tekstPoStranici.set(stavka.stranica, `${tekstPoStranici.get(stavka.stranica) ?? ""} ${stavka.tekst}`);
    }
    const bezPraznina = (s: string) => s.replace(/\s+/g, "");

    for (const uloga of ULOGE_OBRASCA) {
      const stavka = mapa.uloge[uloga];
      const vrednost = podaci[uloga];
      const cilj = stavka?.cilj;
      if (uloga === "potpis" || !cilj || !vrednost) continue;
      const stranicaBroj = cilj.tip === "tacka" ? cilj.stranica : (planPre.polja.find((p) => p.ime === cilj.ime)?.stranica ?? 0);
      const tekstStranice = tekstPoStranici.get(stranicaBroj) ?? "";
      if (!bezPraznina(tekstStranice).includes(bezPraznina(vrednost))) {
        sveVrednostiNaMestu = false;
        napomene.push({ poruka: `Vrednost za ulogu "${uloga}" nije pronađena na stranici ${stranicaBroj} posle popune.`, ozbiljno: true });
      }
    }
  }

  // Ciljevi tipa "tačka" moraju biti UNUTAR stranice, i (za ravne obrasce) ne preklapati POSTOJEĆI tekst
  // (zadatak tačka 3 - provera posle popune).
  for (const tacka of upisaneTacke) {
    const dimenzije = planPre.stranice[tacka.stranica];
    if (!dimenzije || tacka.x < 0 || tacka.y < 0 || tacka.x + tacka.sirina > dimenzije.sirina || tacka.y + tacka.visina > dimenzije.visina) {
      nijedanUpisVanStranice = false;
      napomene.push({ poruka: `Upis na tački (stranica ${tacka.stranica}, x=${tacka.x}, y=${tacka.y}) izlazi van stranice.`, ozbiljno: true });
    }
    if (!planPre.imaPolja) {
      const preklapanje = planPre.tekstualneStavke.some(
        (s) => s.stranica === tacka.stranica && presecajuSe(tacka, s),
      );
      if (preklapanje) {
        bezPreklapanjaSaPostojecimTekstom = false;
        napomene.push({ poruka: `Upis na tački (stranica ${tacka.stranica}, x=${tacka.x}, y=${tacka.y}) preklapa postojeći tekst obrasca.`, ozbiljno: false });
      }
    }
  }

  let vizuelnaProvera: RezultatVizuelneProvere | null = null;
  if (trebaVizuelnaProvera(planPre, mapa, podaci)) {
    vizuelnaProvera = await izvrsiVizuelnuProveru(izlazBajtovi, planPre, mapa, podaci, upisaneTacke);
    if (!vizuelnaProvera.ok) {
      napomene.push({ poruka: `Vizuelna provera: ${vizuelnaProvera.razlog}`, ozbiljno: true });
    } else {
      for (const s of vizuelnaProvera.stavke) {
        if (!s.naMestu) napomene.push({ poruka: `Vizuelna provera: uloga "${s.uloga}" - ${s.razlog}`, ozbiljno: true });
      }
    }
  }

  const ok = brojStranicaOk && sveVrednostiNaMestu && nijedanUpisVanStranice && bezPreklapanjaSaPostojecimTekstom && !napomene.some((n) => n.ozbiljno);
  const status: "ok" | "treba_pomoc" = ok ? "ok" : "treba_pomoc";

  return { ok, status, brojStranicaOk, sveVrednostiNaMestu, nijedanUpisVanStranice, bezPreklapanjaSaPostojecimTekstom, vizuelnaProvera, napomene };
}

// Popunjava obrazac na osnovu mape uloga (mapa-obrasca.ts) - ČIST kod, BEZ AI poziva. Dirani su SAMO
// ciljevi navedeni u mapi (zadatak: "ne diraj polja koja nisu u mapi"); dugmad se uvek uklanja; forma se na
// kraju spljošti (ako obrazac ima polja) da se vidi u svakom pregledaču.
export async function popuniObrazac(bajtovi: Buffer, plan: PlanObrasca, mapa: MapaObrasca, podaci: PodaciZaPopunu): Promise<RezultatPopune> {
  const doc = await PDFDocument.load(bajtovi, { ignoreEncryption: true });
  doc.registerFontkit(fontkit);
  const fontBajtovi = await ucitajFontBajtove();
  const font = await doc.embedFont(fontBajtovi, { subset: true });

  const napomene: StavkaProvere[] = [];
  const upisaneTacke: UpisanaTacka[] = [];
  const form = doc.getForm();

  for (const uloga of ULOGE_OBRASCA) {
    if (uloga === "potpis") continue;
    const stavka = mapa.uloge[uloga];
    const vrednost = podaci[uloga];
    if (!stavka?.cilj || vrednost === undefined || vrednost === "") continue;

    if (stavka.cilj.tip === "polje") {
      upisiUPolje(form, font, stavka.cilj.ime, vrednost, napomene);
    } else {
      const stranica = doc.getPages()[stavka.cilj.stranica];
      if (!stranica) {
        napomene.push({ poruka: `Uloga "${uloga}": stranica ${stavka.cilj.stranica} ne postoji.`, ozbiljno: true });
        continue;
      }
      const uklop = izracunajUpisUPravougaonik(font, vrednost, stavka.cilj);
      if (!uklop) {
        napomene.push({ poruka: `Uloga "${uloga}": vrednost ne staje u predviđeni prostor ni na najmanjem fontu.`, ozbiljno: true });
        continue;
      }
      stranica.drawText(vrednost, { x: uklop.x, y: uklop.y, size: uklop.velicinaFonta, font });
      upisaneTacke.push({ stranica: stavka.cilj.stranica, x: stavka.cilj.x, y: stavka.cilj.y, sirina: stavka.cilj.sirina, visina: stavka.cilj.visina });
    }
  }

  if (podaci.potpisPng) {
    await upisiPotpis(doc, plan, mapa.uloge.potpis?.cilj ?? null, podaci.potpisPng, napomene);
  }

  ukloniDugmeta(form, plan, napomene);

  if (plan.imaPolja) {
    try {
      form.flatten();
    } catch (greska) {
      napomene.push({ poruka: `Spljoštavanje forme nije uspelo: ${(greska as Error).message}`, ozbiljno: true });
    }
  }

  const izlazBajtovi = Buffer.from(await doc.save());
  const provera = await izvrsiProveruPoslePopune(izlazBajtovi, plan, podaci, mapa, upisaneTacke, napomene);

  return { izlaz: izlazBajtovi, provera };
}
