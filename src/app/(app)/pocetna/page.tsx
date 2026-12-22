// Početna (Korak izgradnje Početne) - zaglavlje (datum, pozdrav, rečenica stanja) + Sadrzaj (kartice).
// Prikaziva logika (koja kartica se vidi, redosled) je u Sadrzaj.tsx; ovde je SAMO agregacija podataka iz
// postojećih lib funkcija.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { ucitajStanjePodeseno } from "@/lib/porez-pregled-db";
import { ucitajListuMejlova, ucitajVremePoslednjegMejla, type MejlRed } from "@/lib/bank-emails-db";
import { getInvoicesForUser, getOtvoreneFaktureZaPovezivanje } from "@/lib/invoices";
import { getPrihodiZaKorisnika } from "@/lib/prihodi-db";
import { izracunajPausalniLimit, mesecaIstorije, projekcijaLimita } from "@/lib/pausalni-limit";
import { rasporediFaktureZaPovezivanje } from "@/lib/povezivanje-priliva";
import { efektivniStatus, rokFakture, type StatusFakture } from "@/lib/invoice-status";
import { sastaviPocniOvde, jeOnboardingChecklistGotov, nedostajeSamoResenje } from "@/lib/pocetna-pocni-ovde";
import { sastaviCekaTebe } from "@/lib/pocetna-ceka-tebe";
import { izaberiRecenicuStanja, jeRokHitan } from "@/lib/pocetna-status";
import { poslednjeUplate } from "@/lib/pocetna-uplate";
import {
  izracunajNaplacenoTraka,
  izracunajNeplaceneFaktureTraka,
  izracunajDevizniPriliviTraka,
  izracunajRokZaPorezTraka,
} from "@/lib/pocetna-traka";
import { izracunajPrihodGodisnje, izracunajGrafikonPrihoda } from "@/lib/pocetna-prihod-godisnje";
import { izracunajPrihodPoKlijentu } from "@/lib/pocetna-prihod-po-klijentu";
import { ucitajRasporedPocetne } from "@/lib/pocetna-raspored-db";
import { PocetnaKlijent } from "./PocetnaKlijent";

export const instant = false;

export default async function PocetnaPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const danas = new Date();
  const userId = session.user.id;

  const [biznis, pregled, mejlovi, vremePoslednjegMejla, fakture, otvoreneFakture, prihodi, raspored] = await Promise.all([
    getBusinessForUser(userId),
    ucitajStanjePodeseno(userId, danas),
    ucitajListuMejlova(userId),
    ucitajVremePoslednjegMejla(userId),
    getInvoicesForUser(userId),
    getOtvoreneFaktureZaPovezivanje(userId),
    getPrihodiZaKorisnika(userId, danas),
    ucitajRasporedPocetne(userId),
  ]);
  if (!biznis) redirect("/prijava");

  // "Počni ovde" (src/lib/pocetna-pocni-ovde.ts) - kriterijumi doslovno iz prototipa (selectors.js
  // setupChecklist): rešenje = BILO KOJE rešenje ikad sačuvano (ne samo za tekuću godinu - ucitajStanjePodeseno
  // uzima najnoviju godinu firme, pa pregled!==null je tačno taj uslov), mejlovi = bar jedan mejl banke ikad
  // primljen, faktura = bar jedna faktura ikad napravljena (bilo kog statusa).
  // "Prvi ulaz" deo 2 (zadatak, kartica "Počni ovde"): preskočen = Business.resenjePreskocenoIzricito /
  // mejloviPreskoceniIzricito, polja koja se postavljaju SAMO na eksplicitan klik "Preskačem" (actions.ts),
  // NIKAD izvedeno iz odsustva rešenja/mejla - migracija 20261221234048_prvi_ulaz_onboarding retroaktivno
  // postavlja prviUlazCompletedAt za SVE postojeće firme, pa bi ta inferencija pogrešno sakrila
  // rešenje/mejlove svakoj firmi koja nikad nije ni videla Korak 2/3 (videti izveštaj).
  const resenjePreskoceno = biznis.resenjePreskocenoIzricito;
  const mejloviPreskoceni = biznis.mejloviPreskoceniIzricito;
  const koraci = sastaviPocniOvde({
    imaResenje: pregled !== null,
    imaMejlBanke: vremePoslednjegMejla !== null,
    imaFakturu: fakture.length > 0,
    resenjePreskoceno,
    mejloviPreskoceni,
  });
  const svrseno = jeOnboardingChecklistGotov(koraci);
  const samoResenje = nedostajeSamoResenje(koraci);
  // Frejm Poc1 je JEDINO stanje koje pokazuje karticu "Počni ovde" - čim je rešenje jedini preostali
  // korak (Dash4_norez/press), stranica prelazi na redovan raspored sa karticom "Dodaj rešenje" umesto
  // "Nadolazeći rokovi" (videti izveštaj, neslaganje #3).
  const prikaziPocniOvde = !svrseno && !samoResenje;

  // Limit paušala (src/lib/pausalni-limit.ts) - isti 365-dnevni prozor kao Knjiga prihoda.
  const uplateZaLimit = prihodi.filter((p) => p.iznosRsd !== null).map((p) => ({ datum: new Date(p.datumIso), iznosRsd: p.iznosRsd }));
  const { ukupno, procenat, preostalo } = izracunajPausalniLimit(uplateZaLimit, danas);
  const najstarijaUplata = prihodi.length > 0 ? new Date(prihodi[prihodi.length - 1].datumIso) : null;
  const projekcija = projekcijaLimita(procenat, ukupno, mesecaIstorije(najstarijaUplata, danas));

  // "Čeka tebe" (src/lib/pocetna-ceka-tebe.ts).
  const kasneFakture = fakture
    .filter((f) => efektivniStatus(f.status as StatusFakture, f.issueDate, f.dueDays, danas) === "kasni")
    .map((f) => ({ id: f.id, number: f.number, clientName: f.client.name }));
  const mejloviZaPregled = (mejlovi?.mejlovi ?? [])
    .filter((m): m is MejlRed & { amount: number; currency: string } => m.status === "ceka_odobrenje" && m.amount !== null && m.currency !== null)
    .map((m) => ({ id: m.id, senderName: m.senderName, amount: m.amount, currency: m.currency }));
  const mejloviZaPovezivanje = (mejlovi?.mejlovi ?? [])
    .filter(
      (m): m is MejlRed & { amount: number; currency: string } =>
        m.status === "treba_pomoc" && m.kind === "priliv" && m.amount !== null && m.currency !== null,
    )
    .map((m) => {
      const naziv = m.posiljaocNaziv ?? m.senderName;
      const kandidati = rasporediFaktureZaPovezivanje({ amount: m.amount, currency: m.currency, posiljalac: naziv }, otvoreneFakture);
      const top = kandidati[0];
      return {
        id: m.id,
        naziv,
        iznos: m.amount,
        valuta: m.currency,
        predlogBroja: top && top.oznaka !== null ? top.number : null,
      };
    });
  // Rok za porez i doprinose (src/lib/pocetna-ceka-tebe.ts, vrsta "porez", Korak Početna v2, frejm Po1) -
  // isti uslov "hitan" kao rečenica stanja ispod (jeRokHitan), SAMO kad plaćanje nije automatsko (trajni
  // nalog ga već pokriva bez učešća korisnika).
  const automatskoPlacanje = pregled?.nacinPlacanja === "trajni_nalog";
  const porezRok =
    !automatskoPlacanje && pregled && pregled.sledeceUplate.length > 0 && jeRokHitan(pregled.sledeceUplate[0].rok, danas)
      ? {
          rok: pregled.sledeceUplate[0].rok,
          danaDoRoka: Math.round((pregled.sledeceUplate[0].rok.getTime() - danas.getTime()) / (24 * 60 * 60 * 1000)),
        }
      : null;
  // "Prvi ulaz" (onboarding deo 1/2, zadatak tačka 2) - imaResenje je isti uslov kao iznad (pregled !==
  // null), ponovo iskorišćen ovde za mali podsetnik kad rešenje uopšte ne postoji.
  const cekaTebe = sastaviCekaTebe({
    kasneFakture,
    mejloviZaPregled,
    mejloviZaPovezivanje,
    porezRok,
    imaResenje: pregled !== null,
    imaMejlBanke: vremePoslednjegMejla !== null,
  });

  // Rečenica stanja (src/lib/pocetna-status.ts) - rokovi "hitni" su kasne fakture + (ako plaćanje nije
  // automatsko) sledeći neplaćeni poreski rok, samo u prozoru od 7 dana ili već prošao.
  const hitniRokovi = [
    ...kasneFakture.map((f) => {
      const faktura = fakture.find((x) => x.id === f.id)!;
      return { rok: rokFakture(faktura.issueDate, faktura.dueDays) };
    }),
    ...(!automatskoPlacanje && pregled && pregled.sledeceUplate.length > 0 ? [{ rok: pregled.sledeceUplate[0].rok }] : []),
  ].filter((r) => jeRokHitan(r.rok, danas));

  const recenica = izaberiRecenicuStanja({
    allDone: svrseno,
    nedostajeSamoResenje: samoResenje,
    nacinPlacanjaAuto: svrseno && automatskoPlacanje,
    limitProcenat: procenat,
    hitniRokovi,
    danas,
  });

  const uplate = poslednjeUplate(prihodi);
  const ime = (session.user.name ?? "").trim().split(/\s+/)[0] || "";

  // Traka sa 4 kartice (src/lib/pocetna-traka.ts, Korak Početna v2, frejm Po1/PhPo1).
  const traka = {
    naplaceno: izracunajNaplacenoTraka(prihodi, danas),
    neplaceneFakture: izracunajNeplaceneFaktureTraka(fakture, danas),
    devizniPrilivi: izracunajDevizniPriliviTraka(prihodi, danas),
    rokZaPorez: izracunajRokZaPorezTraka(pregled?.sledeceUplate ?? [], danas),
  };

  // Veliki prikaz "Prihod i limit" - prihod godišnje (YTD) + grafikon po mesecima (src/lib/
  // pocetna-prihod-godisnje.ts, Korak Početna v2, frejm Po1).
  const prihodGodisnje = izracunajPrihodGodisnje(prihodi, danas);
  const grafikonGodina = izracunajGrafikonPrihoda(prihodi, danas, "godina");
  const grafikonSestMeseci = izracunajGrafikonPrihoda(prihodi, danas, "sest-meseci");

  // "Prihod po klijentu" (src/lib/pocetna-prihod-po-klijentu.ts, Korak Početna v2, frejm Po1).
  const prihodPoKlijentu = izracunajPrihodPoKlijentu(prihodi, danas);

  return (
    <PocetnaKlijent
      zaglavlje={{ danas, ime, prikaziPocniOvde, recenica }}
      sadrzaj={{
        prikaziPocniOvde,
        koraci,
        limit: { ukupno, procenat, preostalo, projekcija },
        cekaTebe,
        uplate,
        danas,
        raspored,
        traka,
        prihodGodisnje,
        grafikonGodina,
        grafikonSestMeseci,
        prihodPoKlijentu,
      }}
    />
  );
}
