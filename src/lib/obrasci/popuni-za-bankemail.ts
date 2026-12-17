// Korak "Mejlovi banke 8h" (tačka 2: "popuni PRAVI obrazac, ne dokument koji app sam pravi") - jedina
// orkestracija koja povezuje plan/mapu/popunu (plan-obrasca.ts/mapa-obrasca.ts/popuni-obrazac.ts) sa
// stvarnim podacima jednog BankEmail-a/firme. Koristi je i pregled (ruta ispod) i slanje (actions.ts) -
// JEDAN izvor istine, da pregled pre slanja UVEK bude isti bajtovi koji bi se zaista poslali.
import fs from "node:fs/promises";
import path from "node:path";
import { izvuciPlanObrasca } from "./plan-obrasca";
import { mapirajObrazac, type ZadataVrstaObrasca } from "./mapa-obrasca";
import { popuniObrazac, type PodaciZaPopunu } from "./popuni-obrazac";
import { formatirajDatumZaObrazac, formatirajIznosZaObrazac } from "./format-vrednosti";
import { PrismaSkladisteMapaObrasca } from "./skladiste-mapa-db";

export type RezultatPopuneZaSlanje = { ok: true; pdf: Buffer } | { ok: false; razlog: string };

function prviRazlog(napomene: { poruka: string; ozbiljno: boolean }[], podrazumevano: string): string {
  return napomene.find((n) => n.ozbiljno)?.poruka ?? podrazumevano;
}

// A/B - "Obaveštenje o prilivu" (devizno ima AcroForm polja, dinarsko je ravan PDF) - STVARAN prilog koji
// je banka poslala (BankEmailAttachment.bajtovi), NIKAD dokument koji aplikacija sama sastavlja.
export type PodaciZaObavestenje = {
  bajtovi: Buffer;
  jeDinarski: boolean;
  sifraOsnova: string;
  // null = faktura nije povezana - polje ostaje PRAZNO na stvarnom obrascu (ne "Nije uneto", to je tekst
  // za aplikacijin SOPSTVENI dokument, ne za pravi obrazac koji ide banci).
  brojFakture: string | null;
  godinaFakture: string | null;
  // U PARAMA (isti oblik kao BankEmail.amount) - ovde se pretvara u major jedinicu pre formatiranja.
  netoIznosPara: number;
  // SAMO dinarsko (zadatak - devizno obaveštenje nema ovu ulogu); obavezno je kod pozivaoca (validacija
  // ekrana/slanja), ovde se samo prosleđuje dalje.
  partijaKnjizenja: string | null;
  potpisPng: Buffer | null;
};

export async function popuniPravoObavestenje(p: PodaciZaObavestenje): Promise<RezultatPopuneZaSlanje> {
  const ocekivanaVrsta: ZadataVrstaObrasca = p.jeDinarski ? "obavestenje_dinarsko" : "obavestenje_devizno";
  const plan = await izvuciPlanObrasca(p.bajtovi);
  const rezultatMape = await mapirajObrazac(p.bajtovi, plan, ocekivanaVrsta, {
    skladiste: new PrismaSkladisteMapaObrasca(),
    ociKonSlikaPotpisa: p.potpisPng != null,
  });
  if (!rezultatMape.ok) return { ok: false, razlog: rezultatMape.razlog };

  const podaciZaPopunu: PodaciZaPopunu = {
    sifra_osnova: p.sifraOsnova.trim() || undefined,
    broj_fakture: p.brojFakture?.trim() || undefined,
    godina_fakture: p.godinaFakture?.trim() || undefined,
    neto_iznos: formatirajIznosZaObrazac(ocekivanaVrsta, p.netoIznosPara / 100),
    partija_knjizenja: p.jeDinarski ? p.partijaKnjizenja?.trim() || undefined : undefined,
    potpisPng: p.potpisPng ?? undefined,
  };

  const { izlaz, provera } = await popuniObrazac(p.bajtovi, plan, rezultatMape.mapa, podaciZaPopunu);
  if (!provera.ok) return { ok: false, razlog: prviRazlog(provera.napomene, "Popuna obrasca nije prošla proveru.") };
  return { ok: true, pdf: izlaz };
}

// C - "Zahtev za prenos sredstava sa deviznog računa na tekući" - SOPSTVENI prazan šablon (ne stiže kao
// prilog mejla banke, zadatak tačka A), SAMO za devizni priliv.
const PUTANJA_SABLONA_ZAHTEVA = path.join(process.cwd(), "src", "lib", "obrasci", "sabloni", "zahtev-prenos-novi.pdf");
let sablonZahtevaPromise: Promise<Buffer> | null = null;
function ucitajSablonZahteva(): Promise<Buffer> {
  if (!sablonZahtevaPromise) sablonZahtevaPromise = fs.readFile(PUTANJA_SABLONA_ZAHTEVA);
  return sablonZahtevaPromise;
}

export type PodaciZaZahtev = {
  naziv: string;
  telefon: string | null;
  maticniBroj: string;
  // U PARAMA (isti oblik kao BankEmail.fxProdatoAmount/amount). undefined = nema odlučenog iznosa prodaje
  // (npr. fxMode "proknjizi") - polje ostaje PRAZNO na stvarnom obrascu, NIKAD se ne podrazumeva ceo priliv.
  iznosPara: number | undefined;
  valuta: string;
  deviznRacun: string | null;
  tekuciRacun: string | null;
  datum: Date;
  potpisPng: Buffer | null;
};

export async function popuniPraviZahtev(p: PodaciZaZahtev): Promise<RezultatPopuneZaSlanje> {
  const bajtovi = await ucitajSablonZahteva();
  const ocekivanaVrsta: ZadataVrstaObrasca = "zahtev_prodaja_deviza";
  const plan = await izvuciPlanObrasca(bajtovi);
  const rezultatMape = await mapirajObrazac(bajtovi, plan, ocekivanaVrsta, {
    skladiste: new PrismaSkladisteMapaObrasca(),
    ociKonSlikaPotpisa: p.potpisPng != null,
  });
  if (!rezultatMape.ok) return { ok: false, razlog: rezultatMape.razlog };

  const podaciZaPopunu: PodaciZaPopunu = {
    naziv: p.naziv.trim() || undefined,
    telefon: p.telefon?.trim() || undefined,
    maticni_broj: p.maticniBroj.trim() || undefined,
    iznos: p.iznosPara != null ? formatirajIznosZaObrazac(ocekivanaVrsta, p.iznosPara / 100) : undefined,
    valuta: p.valuta,
    devizni_racun: p.deviznRacun?.trim() || undefined,
    tekuci_racun: p.tekuciRacun?.trim() || undefined,
    datum_zahteva: formatirajDatumZaObrazac(p.datum),
    potpisPng: p.potpisPng ?? undefined,
  };

  const { izlaz, provera } = await popuniObrazac(bajtovi, plan, rezultatMape.mapa, podaciZaPopunu);
  if (!provera.ok) return { ok: false, razlog: prviRazlog(provera.napomene, "Popuna zahteva nije prošla proveru.") };
  return { ok: true, pdf: izlaz };
}
