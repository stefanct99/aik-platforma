// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci", Mb4/Mb12/Mb5) - čista logika (bez
// baze, bez React-a): podrazumevani naslov/poruka, validacija forme pre slanja, spisak priloga, stavke
// "Šta sam uradio"/"Istorija" koje se dopisuju pri slanju. Testirano u mejl-banke-odobri.test.ts.
import { formatNovacPunoKod } from "./money";
import type { UzrokAutoSlanja } from "./mejl-banke-podesavanja";

export type GreskeForme = {
  adresa?: string;
  naslov?: string;
  poruka?: string;
};

// Validacija pre slanja (zadatak tačka 1): adresa je ispravan mejl (isti grub provera kao InvoiceSendStage
// posaljiKlik - "sadrži @", ne puni RFC regex, ovo app već koristi taj nivo strogosti svuda), naslov i
// poruka nisu prazni (posle trim-a - razmaci nisu sadržaj).
export function validirajOdobrenje(adresa: string, naslov: string, poruka: string): GreskeForme {
  const greske: GreskeForme = {};
  const trimAdresa = adresa.trim();
  if (!trimAdresa || !trimAdresa.includes("@")) greske.adresa = "Upiši ispravnu adresu pre slanja.";
  if (!naslov.trim()) greske.naslov = "Naslov ne sme biti prazan.";
  if (!poruka.trim()) greske.poruka = "Poruka ne sme biti prazna.";
  return greske;
}

// Validacija "Promeni iznos" (Mb12, zadatak tačka 1): 0 < iznos <= priliv - ni nula/negativan (ništa se
// ne prodaje, to je "Nije uneto"/fxProdatoAmount null, drugo stanje) ni više od onoga što je stiglo.
export function validirajIznosProdaje(iznosProdaje: number, prilivAmount: number): string | null {
  if (!Number.isFinite(iznosProdaje) || iznosProdaje <= 0) return "Iznos mora biti veći od nule.";
  if (iznosProdaje > prilivAmount) return "Ne možeš prodati više od iznosa priliva.";
  return null;
}

export type NazivPriloga = "faktura" | "raspored" | "prodaja";

// Prilozi (zadatak tačka 1, napomena o odstupanju): Faktura SAMO ako je mejl povezan sa fakturom,
// Raspored priliva UVEK, Prodaja deviza SAMO ako postoji fxProdatoAmount - dosledno zadatku, bez obzira
// na valutu (RSD priliv prirodno nikad nema fxProdatoAmount, pa mu se "Prodaja deviza" i dalje sam od
// sebe isključuje, bez posebne grane za to - videti izveštaj).
export function izracunajPrilozi(ulaz: {
  invoiceNumber: string | null;
  fxProdatoAmount: number | null;
}): NazivPriloga[] {
  const prilozi: NazivPriloga[] = [];
  if (ulaz.invoiceNumber) prilozi.push("faktura");
  prilozi.push("raspored");
  if (ulaz.fxProdatoAmount != null) prilozi.push("prodaja");
  return prilozi;
}

export function nazivFajlaPriloga(vrsta: NazivPriloga, invoiceNumber: string | null): string {
  if (vrsta === "faktura") return `Faktura ${(invoiceNumber ?? "").replace(/\//g, "-")}.pdf`;
  if (vrsta === "raspored") return "Raspored priliva.pdf";
  return "Prodaja deviza.pdf";
}

export const NAZIV_TABA: Record<NazivPriloga, string> = {
  faktura: "Faktura",
  raspored: "Raspored priliva",
  prodaja: "Prodaja deviza",
};

// Podrazumevani naslov ("Re: " + naslov mejla) i poruka (ljubazan šablon, zadatak tačka 1) - sve
// izmenjivo na ekranu, ovo su samo POČETNE vrednosti forme.
export function podrazumevaniNaslov(mejlNaslov: string): string {
  return `Re: ${mejlNaslov}`;
}

export function podrazumevanaPoruka(ulaz: {
  amount: number | null;
  currency: string | null;
  posiljalac: string;
  invoiceNumber: string | null;
  ownerName: string;
}): string {
  const iznosTekst = ulaz.amount != null && ulaz.currency ? formatNovacPunoKod(ulaz.amount, ulaz.currency) : null;
  const pocetak = iznosTekst
    ? `u prilogu dostavljam traženu dokumentaciju za priliv od ${iznosTekst} (${ulaz.posiljalac})`
    : "u prilogu dostavljam traženu dokumentaciju";
  const faktura = ulaz.invoiceNumber ? `: fakturu ${ulaz.invoiceNumber}, raspored priliva i nalog za prodaju deviza.` : ".";
  return `Poštovani,\n\n${pocetak}${faktura}\n\nSrdačan pozdrav,\n${ulaz.ownerName}`;
}

// Potvrda (Mb5/PhMb5, "Dokumenta su poslata banci") - "Priliv od {iznos} je prijavljen." SAMO kad je
// iznos poznat (ne izmišljaj), "Faktura {broj} je označena kao plaćena." SAMO kad postoji faktura - ISTI
// uslov kao što oznaciMejlPoslatim stvarno menja status fakture (bez fakture nema šta da se označi).
export function tekstPotvrde(ulaz: { amount: number | null; currency: string | null; invoiceNumber: string | null }): string {
  const delovi: string[] = [];
  if (ulaz.amount != null && ulaz.currency) {
    delovi.push(`Priliv od ${formatNovacPunoKod(ulaz.amount, ulaz.currency)} je prijavljen.`);
  }
  if (ulaz.invoiceNumber) {
    delovi.push(`Faktura ${ulaz.invoiceNumber} je označena kao plaćena.`);
  }
  return delovi.join(" ");
}

// "uzrok" (Korak 6d, opciono) - zabeležen SAMO na stavci automatskog slanja (izgradiIstorijuAutomatski,
// mejl-banke-auto-slanje.ts), nikad na ručnom odobravanju (izgradiIstoriju ispod) - Json kolona, zato bez
// migracije. Stariji redovi (poslati pre Koraka 6d) ga nemaju - prikaz tad pada na TRENUTNO stanje
// klijenta (odrediUzrokPrikaza, mejl-banke-detalj-automatski.ts).
// mejlOdgovoraId (Korak 7b, opciono) - zabeležen SAMO na stavci "Banka odgovorila" (vidi
// mejl-banke-odgovor-banke.ts) - referenca (id) na BankEmail odgovora banke, forenzika bez ličnih
// podataka. Json kolona, zato bez migracije - isti princip kao "uzrok" iznad.
// procitaniKurs/procitanoDinari (Korak 7c, opciono) - zabeleženi SAMO na istoj stavci "Banka odgovorila",
// uvek ZAJEDNO (oba broja ili oba null) - vrednosti koje je AI pročitao iz tela odgovora banke (NE
// fxKurs/fxDobijenoRsd, ti ostaju null dok korisnik ne potvrdi - vidi mejl-banke-potvrda-kursa.ts).
export type IstorijaStavka = {
  label: string;
  at: string;
  uzrok?: UzrokAutoSlanja;
  mejlOdgovoraId?: string;
  procitaniKurs?: number | null;
  procitanoDinari?: number | null;
};

// Istorija (zadatak tačka 2) - tačno četiri događaja, tim redosledom, u trenutku slanja. "Mejl banke je
// stigao" i "Pripremio sam dokumenta" koriste receivedAt (dokumenta su u ovoj aplikaciji "pripremljena"
// čim mejl stigne - nema posebnog koraka pripreme koji bi ostavio sopstveni vremenski žig, zato ista
// vrednost za oba - navedeno u izveštaju). "Ti si odobrio slanje" i "Poslato na {adresa}" koriste trenutak
// klika (sada).
export function izgradiIstoriju(ulaz: { receivedAt: Date; sada: Date; adresa: string }): IstorijaStavka[] {
  return [
    { label: "Mejl banke je stigao", at: ulaz.receivedAt.toISOString() },
    { label: "Pripremio sam dokumenta", at: ulaz.receivedAt.toISOString() },
    { label: "Ti si odobrio slanje", at: ulaz.sada.toISOString() },
    { label: `Poslato na ${ulaz.adresa}`, at: ulaz.sada.toISOString() },
  ];
}

// Dopuna "Šta sam uradio" pri slanju (zadatak tačka 2) - postojeće stavke (upisane kad je mejl stigao,
// videti mejl-banke-obrada-db.ts) OSTAJU, ovo se samo DODAJE na kraj, isti ton kao postojeće rečenice
// (prototip SentDetail.whatIDid, prilagođeno stvarnim poljima ove aplikacije).
//
// Korak 7a, ispravka: rečenica o prodaji deviza VIŠE ne tvrdi da je prodaja već izvršena ("dinari su na
// tvom računu") - ručno odobravanje NIKAD nije upisivalo kurs odmah (fxKurs/fxDobijenoRsd ostaju null dok
// banka ne javi, isto kao automatski put), to je bila greška u tekstu, ne u ponašanju. Tekst je sad ISTI
// obrazac kao dopuniStaSamUradioAutomatski (mejl-banke-auto-slanje.ts): "Poslao sam banci nalog da proda
// {ceo priliv | X% priliva}. Dinare upisujem kad banka javi kurs." "Ceo priliv" se određuje poređenjem
// fxProdatoAmount sa UKUPNIM iznosom priliva (amount), NE sa fxMode - "Promeni iznos" (Mb12) može ručno
// postaviti isti efekat (100%) i nezavisno od toga koji je fxMode podrazumevan za firmu/klijenta.
export function dopuniStaSamUradio(ulaz: {
  postojece: string[];
  jeDinarski: boolean;
  amount: number | null;
  fxProdatoAmount: number | null;
  fxProcenat: number | null;
}): string[] {
  const nove: string[] = [];
  if (ulaz.jeDinarski) {
    nove.push("Ceo iznos knjižim u dinarima i označavam fakturu kao plaćenu.");
  } else {
    nove.push("Poslao sam sve banci na adresu iz mejla.");
    if (ulaz.fxProdatoAmount != null && ulaz.fxProcenat != null) {
      const koliko = ulaz.fxProdatoAmount === ulaz.amount ? "ceo priliv" : `${Math.round(ulaz.fxProcenat)}% priliva`;
      nove.push(`Poslao sam banci nalog da proda ${koliko}. Dinare upisujem kad banka javi kurs.`);
    }
  }
  return [...ulaz.postojece, ...nove];
}

// Odobreno odstupanje za telefon (Mb5/PhMb5, CITAJ_ME.md): "vremenska linija ima 'Poslato banci' bez
// adrese" - ISTA istorija (izgradiIstoriju iznad) kao na desktopu, samo se stavka "Poslato na {adresa}"
// na telefonu prikazuje kraće. Čisto prikazna transformacija, ne nova/drugačija istorija.
export function istorijaLabelaZaTelefon(label: string): string {
  return label.startsWith("Poslato na ") ? "Poslato banci" : label;
}
