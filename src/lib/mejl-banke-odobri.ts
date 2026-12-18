// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci", Mb4/Mb12/Mb5) - čista logika (bez
// baze, bez React-a): podrazumevani naslov/poruka, validacija forme pre slanja, spisak priloga, stavke
// "Šta sam uradio"/"Istorija" koje se dopisuju pri slanju. Testirano u mejl-banke-odobri.test.ts.
import { formatNovacPunoKod } from "./money";
import type { UzrokAutoSlanja } from "./mejl-banke-podesavanja";

export type GreskeForme = {
  adresa?: string;
  naslov?: string;
  poruka?: string;
  partijaKnjizenja?: string;
};

// Validacija pre slanja (zadatak tačka 1): adresa je ispravan mejl (isti grub provera kao InvoiceSendStage
// posaljiKlik - "sadrži @", ne puni RFC regex, ovo app već koristi taj nivo strogosti svuda), naslov i
// poruka nisu prazni (posle trim-a - razmaci nisu sadržaj).
//
// Korak 8g, zadatak tačka 2: partija knjiženja je OBAVEZNA za dinarski priliv (jeDinarski) - ručno I
// automatsko slanje su blokirani dok nedostaje (automatsko je blokirano u proveriUsloveAutoSlanja, koja
// nikad ni ne pokušava da je popuni - videti komentar tamo). Za devizni priliv polje se i ne prikazuje na
// ekranu (vidi OdobriDesktop/Telefon), zato se ovde ne proverava.
export function validirajOdobrenje(
  adresa: string,
  naslov: string,
  poruka: string,
  jeDinarski: boolean,
  partijaKnjizenja: string,
): GreskeForme {
  const greske: GreskeForme = {};
  const trimAdresa = adresa.trim();
  if (!trimAdresa || !trimAdresa.includes("@")) greske.adresa = "Upiši ispravnu adresu pre slanja.";
  if (!naslov.trim()) greske.naslov = "Naslov ne sme biti prazan.";
  if (!poruka.trim()) greske.poruka = "Poruka ne sme biti prazna.";
  if (jeDinarski && !partijaKnjizenja.trim()) {
    greske.partijaKnjizenja = "Upiši partiju knjiženja pre slanja - obavezna je za dinarski priliv.";
  }
  return greske;
}

// Validacija "Iznos koji prodajem" (Mb26, izbor "Prodaj deo"; takođe samostalna prodaja, Mb27): 0 < iznos
// (<= najviše, kad je poznato - priliv ima gornju granicu, samostalna prodaja je NEMA jer app ne vidi
// stanje računa, zadatak tačka 2 - zato je najvise opciono).
export function validirajIznosProdaje(iznosProdaje: number, najvise: number | null): string | null {
  if (!Number.isFinite(iznosProdaje) || iznosProdaje <= 0) return "Iznos mora biti veći od nule.";
  if (najvise != null && iznosProdaje > najvise) return "Ne možeš prodati više od iznosa priliva.";
  return null;
}

// Korak 9i-2: izbor je UVEK korisnikov, nikad se ne uslovljava (zadatak tačka 1) - "proknjizi" je
// podrazumevano. Business.fxMode/fxSellPercent VIŠE NE ODLUČUJU ovo (videti izveštaj gde se još koriste).
export type FxIzbor = "proknjizi" | "prodaj_sve" | "prodaj_deo";

// fxProdatoAmount IZ izbora (zamenjuje izracunajFxProdajuAutomatski za ručni tok, Korak 9i-2) - "proknjizi"
// je null (ništa se ne prodaje), "prodaj_sve" je ceo priliv, "prodaj_deo" je iznos koji je korisnik upisao
// (validiran PRE poziva ove funkcije preko validirajIznosProdaje, ovde se ne ponavlja provera).
export function izracunajFxProdatoAmountIzIzbora(
  fxIzbor: FxIzbor,
  iznosPriliva: number | null,
  iznosDeo: number | null,
): number | null {
  if (fxIzbor === "prodaj_sve") return iznosPriliva;
  if (fxIzbor === "prodaj_deo") return iznosDeo;
  return null;
}

export type NazivPriloga = "faktura" | "raspored" | "prodaja";

// Prilozi (Korak 9i-2, zadatak tačka 1: zamenjuje raniju odluku "UVEK zajedno za devizni priliv" - Zahtev
// sad prati IZBOR korisnika pri odobravanju /automatsko slanje NIKAD ne šalje Zahtev, videti
// mejl-banke-auto-slanje-db.ts/CITAJ_ME.md za istoriju obe ranije odluke). Faktura SAMO ako je mejl povezan
// sa fakturom. Obaveštenje (interni naziv "raspored" ostaje) UVEK. Zahtev za prodaju deviza (interni naziv
// "prodaja") SAMO kad je i devizni priliv I posaljiZahtev (izbor "Prodaj ceo iznos"/"Prodaj deo", nikad
// "Samo proknjiži", nikad dinarski priliv).
export function izracunajPrilozi(ulaz: {
  invoiceNumber: string | null;
  jeDinarski: boolean;
  posaljiZahtev: boolean;
}): NazivPriloga[] {
  const prilozi: NazivPriloga[] = [];
  if (ulaz.invoiceNumber) prilozi.push("faktura");
  prilozi.push("raspored");
  if (!ulaz.jeDinarski && ulaz.posaljiZahtev) prilozi.push("prodaja");
  return prilozi;
}

export function nazivFajlaPriloga(vrsta: NazivPriloga, invoiceNumber: string | null): string {
  if (vrsta === "faktura") return `Faktura ${(invoiceNumber ?? "").replace(/\//g, "-")}.pdf`;
  if (vrsta === "raspored") return "Obaveštenje o prilivu.pdf";
  return "Zahtev za prodaju deviza.pdf";
}

export const NAZIV_TABA: Record<NazivPriloga, string> = {
  faktura: "Faktura",
  raspored: "Obaveštenje",
  prodaja: "Zahtev za prodaju deviza",
};

// Podrazumevani naslov ("Re: " + naslov mejla) i poruka (ljubazan šablon, zadatak tačka 1) - sve
// izmenjivo na ekranu, ovo su samo POČETNE vrednosti forme.
export function podrazumevaniNaslov(mejlNaslov: string): string {
  return `Re: ${mejlNaslov}`;
}

function nabrojiSpisak(stavke: string[]): string {
  if (stavke.length === 0) return "";
  if (stavke.length === 1) return stavke[0];
  return `${stavke.slice(0, -1).join(", ")} i ${stavke[stavke.length - 1]}`;
}

// Korak 9i-2 (zadatak tačka 1: "poruka u mejlu se menja u skladu sa [izborom], kao u okvirima"): spisak
// stavki zavisi od posaljiZahtev - ISPRAVKA usput (Mb24 okvir): tekst je ranije UVEK pisao "raspored
// priliva i nalog za prodaju deviza" bez obzira na valutu/izbor (stari naziv "Raspored priliva" je
// preimenovan u "Obaveštenje" još u Koraku 8g, ovde nije bio ažuriran - i dinarski priliv je pogrešno
// pominjao "nalog za prodaju deviza", kog nikad nema za RSD). Lista sad UVEK sadrži "obaveštenje o prilivu"
// (umesto starog "raspored priliva"), fakturu SAMO kad postoji, zahtev SAMO kad posaljiZahtev.
export function podrazumevanaPoruka(ulaz: {
  amount: number | null;
  currency: string | null;
  posiljalac: string;
  invoiceNumber: string | null;
  ownerName: string;
  posaljiZahtev: boolean;
}): string {
  const iznosTekst = ulaz.amount != null && ulaz.currency ? formatNovacPunoKod(ulaz.amount, ulaz.currency) : null;
  const pocetak = iznosTekst
    ? `u prilogu dostavljam traženu dokumentaciju za priliv od ${iznosTekst} (${ulaz.posiljalac})`
    : "u prilogu dostavljam traženu dokumentaciju";
  const stavke = [
    ...(ulaz.invoiceNumber ? [`fakturu ${ulaz.invoiceNumber}`] : []),
    "obaveštenje o prilivu",
    ...(ulaz.posaljiZahtev ? ["zahtev za prodaju deviza"] : []),
  ];
  return `Poštovani,\n\n${pocetak}: ${nabrojiSpisak(stavke)}.\n\nSrdačan pozdrav,\n${ulaz.ownerName}`;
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
    nove.push("Poslao sam sve banci na adresu izvedenu iz domena banke.");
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
