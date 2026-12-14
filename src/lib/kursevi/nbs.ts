// Korak 9h - zvaničan javni izvoz NBS (bez naloga, potvrđeno u Fazi 1 provere izvora). Dva HTTP poziva:
// pretraga po datumu (vraća stranicu sa ExchangeRateListID), pa preuzimanje XML liste za taj ID. Ne
// koristi SOAP servis (ExchangeRateXmlService.asmx) - taj traži AuthenticationHeader (UserName/Password/
// LicenceID), potvrđeno u Fazi 1 da ne radi bez naloga, van obima ove faze.
//
// JEDAN AbortSignal za OBA poziva (prosleđen spolja, kursevi-db.ts) - "8 sekundi po izvoru" je budžet za
// CEO izvor, ne po pojedinačnom HTTP pozivu (ovaj izvor radi dva uzastopna poziva).
import { datumZaNbsUpit } from "./datumi";
import type { SirovaLista } from "./tipovi";

const OSNOVA = "https://webappcenter.nbs.rs/ExchangeRateWebApp/ExchangeRate";
// Tip 3 = "Srednji курс" (ne "Za devize"/"Efektiva") - videti Fazu 1, IndexByDate ExchangeRateListTypeID.
const TIP_LISTE_SREDNJI_KURS = 3;

async function dohvati(url: string, signal: AbortSignal): Promise<string | null> {
  try {
    const odgovor = await fetch(url, { signal });
    if (!odgovor.ok) return null;
    return await odgovor.text();
  } catch {
    return null;
  }
}

// Parsiranje XML-a bez biblioteke (struktura je fiksna i jednostavna, potvrđeno živim fixture-om u Fazi
// 1) - isti princip kao ostatak aplikacije (regex/ad-hoc parsiranje umesto nove zavisnosti za jednostavan
// oblik, videti npr. parsirajIznosRucnogUnosa).
export function parsirajNbsXml(xml: string): SirovaLista | null {
  const brojListe = xml.match(/<No>(\d+)<\/No>/)?.[1];
  const datumListe = xml.match(/<Date>(\d{1,2})\.(\d{1,2})\.(\d{4})<\/Date>/);
  if (!brojListe || !datumListe) return null;

  const [, dan, mesec, godina] = datumListe;
  const listDate = new Date(Date.UTC(Number(godina), Number(mesec) - 1, Number(dan)));

  const stavke: SirovaLista["stavke"] = [];
  const regexStavka =
    /<item>\s*<Code>\d+<\/Code>\s*<Country>[^<]*<\/Country>\s*<Currency>([A-Z]{3})<\/Currency>\s*<Unit>(\d+)<\/Unit>\s*<Middle_Rate>([\d.]+)<\/Middle_Rate>\s*<\/item>/g;
  for (const poklapanje of xml.matchAll(regexStavka)) {
    const [, valuta, jedinicaTekst, kursTekst] = poklapanje;
    const jedinica = Number(jedinicaTekst);
    const kursZaListu = Number(kursTekst);
    if (!Number.isFinite(jedinica) || jedinica <= 0 || !Number.isFinite(kursZaListu)) continue;
    stavke.push({
      currency: valuta,
      rate: kursZaListu / jedinica,
      jedinica,
      listNumber: Number(brojListe),
      listDate,
    });
  }
  if (stavke.length === 0) return null;

  return { stavke };
}

export async function preuzmiNbsListu(dan: Date, signal: AbortSignal): Promise<SirovaLista | null> {
  const datumUpita = datumZaNbsUpit(dan);
  const urlPretrage = `${OSNOVA}/IndexByDate?isSearchExecuted=true&Date=${encodeURIComponent(datumUpita)}&ExchangeRateListTypeID=${TIP_LISTE_SREDNJI_KURS}`;
  const html = await dohvati(urlPretrage, signal);
  if (!html) return null;

  const idListe = html.match(/ExchangeRateListID=([0-9a-fA-F-]{36})/)?.[1];
  if (!idListe) return null;

  const urlPreuzimanja = `${OSNOVA}/Download?ExchangeRateListID=${idListe}&ExchangeRateListTypeName=srednjiKurs&Format=xml`;
  const xml = await dohvati(urlPreuzimanja, signal);
  if (!xml) return null;

  return parsirajNbsXml(xml);
}
