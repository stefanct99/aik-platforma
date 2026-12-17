// HTML (string) verzija dokumenata "Raspored priliva"/"Nalog za prodaju deviza" za rutu
// src/app/mejlovi-banke/[id]/dokument/[vrsta]/route.ts.
//
// ZAŠTO ovo NIJE renderToStaticMarkup(<RasporedPrilivaDoc .../>) (za razliku od fakture, gde
// /api/fakture/[id]/pdf navigira na STVARNU React stranicu): ovaj Next.js build OTVORENO odbija import
// "react-dom/server" iz Route Handler-a ("You're importing a component that imports react-dom/server...
// render or return the content directly as a Server Component instead") - probano uživo, build puca.
// Rešenje bi bilo da HTML granu nosi page.tsx (kao faktura), ali zadatak traži JEDNU rutu koja granom
// "?format=pdf" vraća PDF umesto HTML-a na ISTOJ adresi - to u App Router-u ne može page.tsx (ne vraća
// binarni sadržaj) ni route.ts pored page.tsx na istoj putanji (sudar ruta). Zato ova dva stringovna
// graditelja - RUČNO, ali sa ISTIM vizuelnim vrednostima kao RasporedPrilivaDoc.tsx/
// NalogZaProdajuDevizaDoc.tsx + DokumentPapir.module.css (iste boje/razmaci/redosled redova). Navedeno u
// izveštaju Koraka "Mejlovi banke 3" kao odstupanje od principa "ista komponenta za pregled i PDF" koji
// fakture koriste - React komponente OSTAJU (za budući Korak 4, "Odobri i pošalji banci", koji će ih
// stvarno renderovati kao deo obične stranice, bez ovog ograničenja).
//
// escapeHtml je OBAVEZAN za svaku vrednost koja potiče iz mejla banke (pošiljalac/naslov su iz sadržaja
// mejla - potencijalno zlonameran unos) - JSX bi to radio automatski, ovaj string NE radi sam.
import type { NalogZaProdajuDevizaPodaci, RasporedPrilivaPodaci } from "./mejl-banke-dokumenti";

function escapeHtml(tekst: string): string {
  return tekst
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STIL_PAPIRA =
  "box-sizing:border-box;width:480px;height:680px;padding:32px;background:#fff;color:#111;" +
  "font-family:Arial,Inter,sans-serif;display:flex;flex-direction:column;gap:20px;font-size:0.75rem;line-height:1.5";
const STIL_ZAGLAVLJE_REDA = "display:flex;justify-content:space-between;align-items:flex-start";
const STIL_NASLOV = "font-size:1rem";
const STIL_DVA_STUPCA = "display:flex;justify-content:space-between;gap:16px";
const STIL_TABELA = "border:1px solid #161a17";
const STIL_RED = "display:flex;justify-content:space-between;gap:12px;padding:8px 10px;border-top:1px solid #161a17";
const STIL_VREDNOST = "font-weight:700";
const STIL_POTPIS = "margin-top:auto";

function red(kljuc: string, vrednost: string): string {
  return `<div style="${STIL_RED}"><span>${escapeHtml(kljuc)}</span><b style="${STIL_VREDNOST}">${escapeHtml(vrednost)}</b></div>`;
}

export function rasporedPrilivaHtml(podaci: RasporedPrilivaPodaci): string {
  return (
    `<div style="${STIL_PAPIRA}">` +
    `<div style="${STIL_ZAGLAVLJE_REDA}"><b style="${STIL_NASLOV}">OBAVEŠTENJE O PRILIVU</b><span>Datum: ${escapeHtml(podaci.datum)}</span></div>` +
    `<div style="${STIL_DVA_STUPCA}">` +
    `<div><b>Nalogodavac:</b><br>${escapeHtml(podaci.nalogodavac)}<br>PIB: ${escapeHtml(podaci.pib)}</div>` +
    `<div><b>Banka:</b><br>${escapeHtml(podaci.banka)}<br>${podaci.jeDinarski ? "Račun" : "IBAN"}: ${escapeHtml(podaci.iban)}</div>` +
    `</div>` +
    `<div style="${STIL_TABELA}">` +
    red("Iznos priliva", podaci.iznosPriliva) +
    red("Pošiljalac", podaci.posiljalac) +
    red("Faktura br.", podaci.brojFakture) +
    red("Osnov priliva", podaci.osnovPriliva) +
    red("Šifra osnova", podaci.sifraOsnova) +
    (podaci.partijaKnjizenja != null ? red("Partija knjiženja", podaci.partijaKnjizenja) : "") +
    `</div>` +
    `<span style="${STIL_POTPIS}">Potpis: ${escapeHtml(podaci.potpis)}</span>` +
    `</div>`
  );
}

export function nalogZaProdajuDevizaHtml(podaci: NalogZaProdajuDevizaPodaci): string {
  return (
    `<div style="${STIL_PAPIRA}">` +
    `<div style="${STIL_ZAGLAVLJE_REDA}"><b style="${STIL_NASLOV}">NALOG ZA PRODAJU DEVIZA</b><span>Datum: ${escapeHtml(podaci.datum)}</span></div>` +
    `<div style="${STIL_DVA_STUPCA}">` +
    `<div><b>Nalogodavac:</b><br>${escapeHtml(podaci.nalogodavac)}<br>PIB: ${escapeHtml(podaci.pib)}</div>` +
    `<div><b>Banka:</b><br>${escapeHtml(podaci.banka)}<br>IBAN: ${escapeHtml(podaci.iban)}</div>` +
    `</div>` +
    `<div style="${STIL_TABELA}">` +
    red("Valuta", podaci.valuta) +
    red("Priliv", podaci.priliv) +
    red(podaci.naslovProdaje, podaci.prodaja) +
    red("Ostaje na deviznom računu", podaci.ostaje) +
    red("Račun za priliv dinara", podaci.racunDinara) +
    red("Kurs", podaci.kurs) +
    `</div>` +
    `<span style="${STIL_POTPIS}">Potpis: ${escapeHtml(podaci.potpis)}</span>` +
    `</div>`
  );
}
