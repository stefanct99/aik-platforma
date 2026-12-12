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

// Normalizacija natpisa pre otiska: mala slova, BEZ cifara (brojevi - iznosi, datumi, oznake transakcije -
// variraju između primeraka ISTOG obrasca, i kod ravnih obrazaca ume da se nađu u istom tekstualnom
// elementu kao i okolni natpis), skupljeni razmaci. Ovo je najbolja-moguća (ne savršena) heuristika, isti
// princip kao ocistiNalogodavca u mejl-banke-citanje.ts - cilj je da ISTA struktura obrasca (različita
// transakcija) daje ISTI otisak, ne apsolutna preciznost razdvajanja natpisa od podatka.
function normalizujNatpis(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/\d/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Otisak (fingerprint) obrasca: SHA-256 nad normalizovanom STRUKTUROM (dimenzije stranica, sortirana imena
// polja sa oblikom/stranicom, sortiran SKUP normalizovanih natpisa) - NIKAD nad sirovim bajtovima fajla
// (zadatak tačka 1). Isti obrazac sa drugim podacima (druga transakcija) → isti otisak. Promenjen obrazac
// (drugačija polja ili natpisi) → drugačiji otisak.
export function izracunajOtisakObrasca(plan: PlanObrasca): string {
  const dimenzijeStranica = plan.stranice.map((s) => `${Math.round(s.sirina)}x${Math.round(s.visina)}`);
  const imenaPolja = plan.polja.map((p) => `${p.stranica}:${p.tip}:${p.ime}`).sort();
  const natpisi = [
    ...new Set(plan.tekstualneStavke.map((s) => normalizujNatpis(s.tekst)).filter((t) => t.length > 0)),
  ].sort();

  const struktura = JSON.stringify({ dimenzijeStranica, imenaPolja, natpisi });
  return crypto.createHash("sha256").update(struktura, "utf8").digest("hex");
}

// "stavka_odnos" (Korak 8c popravka, tačka 2 - AI za ravne obrasce NIKAD ne vraća sirove koordinate, samo
// referencu na numerisanu stavku iz plana + odnos) se razrešava u render-obrasca.ts
// (izracunajSlobodanProstorPoRasteru - popravka 3, tačka 2: skenira stvarni render stranice, ne koristi
// susedne tekstualne stavke kao granice).
export type OdnosStavke = "desno_od" | "ispod";
