// Korak "Mejlovi banke 8c" - motor za popunjavanje obrazaca banke. Ovaj modul SAMO čita strukturu PDF
// obrasca (plan) - koja polja ima, gde su, koji statičan tekst (natpisi) stoji na stranici - i iz tog plana
// računa "otisak" (fingerprint) obrasca. Ne čita VREDNOSTI polja (podatke neke konkretne transakcije), ne
// poziva AI, ne popunjava ništa - to radi mapa-obrasca.ts (AI mapa uloga) i popuni-obrazac.ts (upis).
//
// pdfjs-dist (ISTI paket kao mejl-banke-citanje.ts, legacy ESM build, bez canvas-a) se koristi za DVE stvari:
// 1) anotacije (AcroForm widget polja) - ime, oblik (tekst/dropdown/checkbox/dugme), stranica, pravougaonik;
//    devizno obaveštenje i zahtevi (stari/novi) imaju ovakva polja, dinarsko obaveštenje NEMA (ravan PDF).
// 2) tekstualni sadržaj stranice (natpisi) - za ravne obrasce ovo je JEDINI način da se nađe položaj natpisa
//    (npr. "Šifra osnova") pored kog AI mapa treba da predloži TAČKU za upis; kod obrazaca sa poljima ovo
//    je static tekst OKO polja (potvrđeno na pravim Erste obrascima u ovom koraku: popunjena vrednost polja
//    se NE pojavljuje u getTextContent() - AcroForm vrednosti se crtaju kroz anotaciju, ne kroz sadržaj
//    stranice - zato je otisak ispod stabilan na popunjene primere ISTOG obrasca, ne samo na prazne).
import crypto from "node:crypto";

export type PravougaonikPlana = { x: number; y: number; sirina: number; visina: number };

export type PoljeOblika = "tekst" | "dropdown" | "checkbox" | "dugme";

export type PoljePlana = {
  ime: string;
  tip: PoljeOblika;
  stranica: number; // 0-based
  pravougaonik: PravougaonikPlana;
};

export type TekstStavkaPlana = {
  stranica: number; // 0-based
  tekst: string;
  x: number;
  y: number;
  sirina: number;
  visina: number;
};

export type StranicaPlana = { sirina: number; visina: number };

export type PlanObrasca = {
  stranice: StranicaPlana[];
  polja: PoljePlana[];
  tekstualneStavke: TekstStavkaPlana[];
  // devizno obaveštenje i zahtevi (stari/novi) imaju AcroForm polja; dinarsko obaveštenje je ravan PDF -
  // ovo polje je direktna osnova za granu "cilj je tačka (crtanje teksta)" u popuni-obrazac.ts.
  imaPolja: boolean;
};

function oblikPolja(anotacija: {
  fieldType?: string;
  checkBox?: boolean;
  radioButton?: boolean;
  pushButton?: boolean;
}): PoljeOblika | null {
  if (anotacija.fieldType === "Tx") return "tekst";
  if (anotacija.fieldType === "Ch") return "dropdown";
  if (anotacija.fieldType === "Btn") {
    // pushButton (npr. "Reset") se u popuni-obrazac.ts uklanja iz izlaza - checkBox/radioButton se tretiraju
    // isto (oba su "na/isklj" cilj za jednu ulogu, npr. potpis preko pečata nije ovde slučaj).
    return anotacija.pushButton ? "dugme" : "checkbox";
  }
  return null;
}

// Izvlači plan obrasca iz SIROVIH bajtova PDF-a - NE čuva bajtove nigde (isti princip kao
// mejl-banke-citanje.ts: čita se u memoriji za trajanje ovog poziva).
export async function izvuciPlanObrasca(bajtovi: Buffer): Promise<PlanObrasca> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const zadatak = pdfjs.getDocument({ data: new Uint8Array(bajtovi) });
  const dokument = await zadatak.promise;

  const stranice: StranicaPlana[] = [];
  const polja: PoljePlana[] = [];
  const tekstualneStavke: TekstStavkaPlana[] = [];

  try {
    for (let i = 0; i < dokument.numPages; i++) {
      const strana = await dokument.getPage(i + 1);
      const viewport = strana.getViewport({ scale: 1 });
      stranice.push({ sirina: viewport.width, visina: viewport.height });

      const anotacije = await strana.getAnnotations({ intent: "display" });
      for (const a of anotacije as Array<Record<string, unknown>>) {
        if (a.subtype !== "Widget" || typeof a.fieldName !== "string" || !a.fieldName) continue;
        const tip = oblikPolja(a as { fieldType?: string; checkBox?: boolean; pushButton?: boolean });
        if (!tip) continue;
        const rect = a.rect as [number, number, number, number] | undefined;
        if (!rect) continue;
        const [x1, y1, x2, y2] = rect;
        polja.push({
          ime: a.fieldName,
          tip,
          stranica: i,
          pravougaonik: {
            x: Math.min(x1, x2),
            y: Math.min(y1, y2),
            sirina: Math.abs(x2 - x1),
            visina: Math.abs(y2 - y1),
          },
        });
      }

      const sadrzaj = await strana.getTextContent();
      for (const stavka of sadrzaj.items as Array<Record<string, unknown>>) {
        if (!("str" in stavka) || typeof stavka.str !== "string" || !stavka.str.trim()) continue;
        const transform = stavka.transform as number[] | undefined;
        tekstualneStavke.push({
          stranica: i,
          tekst: stavka.str,
          x: transform?.[4] ?? 0,
          y: transform?.[5] ?? 0,
          sirina: typeof stavka.width === "number" ? stavka.width : 0,
          visina: typeof stavka.height === "number" ? stavka.height : 0,
        });
      }
    }
  } finally {
    await zadatak.destroy();
  }

  return { stranice, polja, tekstualneStavke, imaPolja: polja.length > 0 };
}

// Normalizacija natpisa pre otiska: mala slova, BEZ cifara, skupljeni razmaci.
function normalizujNatpis(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/\d/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Korak "Mejlovi banke 8h" (popravka stabilnosti otiska) - IZMERENO na pravim primercima (test-mejlovi/
// obrasci/, van gita): i AcroForm (devizno obaveštenje) i ravan PDF (dinarsko obaveštenje) imaju STRANIČNI
// tekst koji NIJE AcroForm vrednost a ipak VARIRA po transakciji (npr. bankin referentni broj/šifra priliva
// odštampana direktno na stranicu, pošiljaočevo ime) - stari pristup (samo skidanje cifara) nije dovoljan,
// dva prava primerka ISTOG obrasca su davala RAZLIČIT otisak. Ova funkcija vraća true za stavku koja IZGLEDA
// kao promenljiv podatak (ne fiksan natpis obrasca) - ČISTO STRUKTURNO (dužina, oblik slova, interpunkcija),
// NIKAD na osnovu KOJIH slova se radi - da ne bi trebalo da "zna" srpski bankarski rečnik niti da ikad čita
// stvarne lične/poslovne vrednosti. Dokazano (izveštaj) na PRAVIM primercima: dva različita primerka ISTOG
// obrasca (devizno i dinarsko) sada daju IDENTIČAN filtrirani skup natpisa.
function izgledaPromenljivaVrednost(sirovTekst: string): boolean {
  const t = sirovTekst.trim();
  if (t.length === 0) return true;
  const reci = t.split(/\s+/).filter(Boolean);
  // Natpisi obrasca ("Šifra osnova", "Neto iznos u valuti naplate") su kratki - slobodan tekst (ime,
  // adresa, naziv firme+oblik) je po pravilu duži.
  if (reci.length > 5) return true;
  // Interpunkcija neposredno uz cifru (datum "01.12.2026", iznos "1.234,56", IBAN/kod) - tipično za vrednost.
  if (/[:.,/-]\d/.test(t)) return true;
  // Reč u celosti velikim slovima, duža od 3 znaka - ime/firma odštampani verzalom, retko ceo natpis obrasca.
  if (reci.some((r) => r.length > 3 && r === r.toUpperCase() && r !== r.toLowerCase() && /^[A-ZČĆŽŠĐ.]+$/.test(r))) {
    return true;
  }
  // Reč koja mesa slova i cifre (referentni broj transakcije i sl.) - granice takvog teksta variraju od
  // primerka do primerka čak i posle skidanja cifara (susedni tekst se razdvaja drugačije).
  if (reci.some((r) => /\d/.test(r) && /[a-zA-ZčćžšđČĆŽŠĐ]/.test(r))) return true;
  return false;
}

// Otisak (fingerprint) obrasca: SHA-256 nad normalizovanom STRUKTUROM (dimenzije stranica, sortirana imena
// polja sa oblikom/stranicom, sortiran SKUP normalizovanih natpisa KOJI NE IZGLEDAJU kao promenljiv podatak)
// - NIKAD nad sirovim bajtovima fajla (zadatak tačka 1). Isti obrazac sa drugim podacima (druga transakcija)
// → isti otisak. Promenjen obrazac (drugačija polja ili natpisi) → drugačiji otisak.
export function izracunajOtisakObrasca(plan: PlanObrasca): string {
  const dimenzijeStranica = plan.stranice.map((s) => `${Math.round(s.sirina)}x${Math.round(s.visina)}`);
  const imenaPolja = plan.polja.map((p) => `${p.stranica}:${p.tip}:${p.ime}`).sort();
  const natpisi = [
    ...new Set(
      plan.tekstualneStavke
        .map((s) => s.tekst)
        .filter((t) => !izgledaPromenljivaVrednost(t))
        .map(normalizujNatpis)
        .filter((t) => t.length > 0),
    ),
  ].sort();

  const struktura = JSON.stringify({ dimenzijeStranica, imenaPolja, natpisi });
  return crypto.createHash("sha256").update(struktura, "utf8").digest("hex");
}

// Korak 8h (poslednje pre pregleda, tačka 1): otisak računat SAMO iz polja i "stabilnih" natpisa (iznad)
// može biti IDENTIČAN za dva potpuno RAZLIČITA priloga kad nijedan nema AcroForm polja i nijedan natpis ne
// preživi filter (npr. prazna/skenirana stranica, ili stranica gde je SVAKI tekst "promenljiva vrednost"
// po pravilima iznad) - dokazano u ovom koraku da dva takva priloga tada dele isti otisak
// (hash(dimenzijeStranica, [], [])), što bi FormTemplate keš pogrešno tretirao kao ISTI poznat obrazac.
// Ova funkcija prepoznaje takav "degenerisan" plan PRE računanja/korišćenja otiska - mapirajObrazac
// (mapa-obrasca.ts) ga mora tretirati kao UVEK nepoznat (nikad keš pogodak, nikad keš upis).
export function jeDegenerisanPlanObrasca(plan: PlanObrasca): boolean {
  if (plan.polja.length > 0) return false;
  return !plan.tekstualneStavke.some(
    (s) => !izgledaPromenljivaVrednost(s.tekst) && normalizujNatpis(s.tekst).length > 0,
  );
}

// "stavka_odnos" (Korak 8c popravka, tačka 2 - AI za ravne obrasce NIKAD ne vraća sirove koordinate, samo
// referencu na numerisanu stavku iz plana + odnos) se razrešava u render-obrasca.ts
// (izracunajSlobodanProstorPoRasteru - popravka 3, tačka 2: skenira stvarni render stranice, ne koristi
// susedne tekstualne stavke kao granice).
export type OdnosStavke = "desno_od" | "ispod";
