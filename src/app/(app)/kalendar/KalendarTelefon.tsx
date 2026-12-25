// Kalendar - telefon raspored (PhKl1/PhKl3/PhKl9, ispravka 10f-1; uskladi sa okvirima PhKal1/PhKal2) -
// POTPUNO drugačiji raspored od desktopa (zadatak eksplicitno traži drugačiju strukturu, ne samo
// reflow): mreža bez teksta događaja (samo brojevi i do 3 tačke), Lista bez čipova/dugmadi sa svaka
// grupa kao zasebna kartica. Header BEZ dugmeta "Dodaj događaj" (zadatak ga ne pominje za telefon -
// videti izveštaj iz 10f-1). "Podsetnici" dugme (ranije ispod opisa, iznad segmenta) je uklonjeno -
// dostupno je samo kroz dugme "Dodaj" u KarticaPodsetnici (treća kartica, ispod kalendara).
import Link from "next/link";
import { IkonaChevronDesno, IkonaStrelicaDesno } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { Button } from "@/components/ui/Button";
import { formatNovacPuno } from "@/lib/money";
import { nazivMesecaUsluge } from "@/lib/porez-rokovi";
import {
  DANI_SR_KRATKO,
  SVI_TIPOVI,
  danKljuc,
  filtrirajZaListaFilter,
  isteDatumi,
  jeTekuciMesecUGodini,
  mesecIndeksZaPrelazIzGodine,
  napomenaPomerenogRoka,
  naslovDanaPun,
  nazivIGodinaMeseca,
  nazivMesecaVelikoPocetno,
  nedeljeMeseca,
  oznakaDana,
  razvrstajZaListu,
  tekstBrojDogadjaja,
  tipoviUDanu,
  tipoviUDogadjajima,
  type KalendarDogadjaj,
} from "@/lib/kalendar";
import type {
  PodaciMeseca,
  PodaciGodine,
  DetaljDrzave,
  DetaljFakture as DetaljFaktureTip,
  DetaljMog,
} from "@/lib/kalendar-db";
import type { Pogled, ListaFilter, PodsetniciStanje } from "./KalendarEkran";
import { NAZIV_TIPA, IKONA_TIPA } from "./tipDogadjaja";
import { PageHeader } from "@/components/app-shell/PageHeader";
import { Segment, type SegmentStavka } from "@/components/ui/Segment";
import { KarticaKasneFakture } from "./KarticaKasneFakture";
import { KarticaSledeciRokovi } from "./KarticaSledeciRokovi";
import { KarticaPodsetnici } from "./KarticaPodsetnici";
import { KarticaPrazno } from "./KarticaPrazno";
import { NapomenaIskra } from "./NapomenaIskra";
import { PanelDetalja } from "./PanelDetalja";
import { DetaljPoreza } from "./DetaljPoreza";
import { DetaljFakture } from "./DetaljFakture";
import { PanelPodsetnici } from "./PanelPodsetnici";
import { PanelDogadjaj } from "./PanelDogadjaj";
import { AkcijeMogDogadjaja } from "./AkcijeMogDogadjaja";
import { DugmePodsetnik } from "./DugmePodsetnik";
import { DugmeOznaciMesecPlacenim } from "./DugmeOznaciMesecPlacenim";
import tipStyles from "./TipoviBoja.module.css";
import styles from "./KalendarTelefon.module.css";

function kljucMeseca(godina: number, mesecIndeks: number): string {
  return `${godina}-${String(mesecIndeks + 1).padStart(2, "0")}`;
}
function susedniMesec(godina: number, mesecIndeks: number, delta: number): { godina: number; mesecIndeks: number } {
  const d = new Date(godina, mesecIndeks + delta, 1);
  return { godina: d.getFullYear(), mesecIndeks: d.getMonth() };
}
function hrefMesec(godina: number, mesecIndeks: number): string {
  return `/kalendar?mesec=${kljucMeseca(godina, mesecIndeks)}&pogled=mesec`;
}
function hrefPogled(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}`;
}
function hrefMesec2(mesec: string): string {
  return `/kalendar?mesec=${mesec}&pogled=mesec`;
}
// Filter-čipovi Liste na telefonu (uskladi sa okvirima, Lista/Godina runda, PhLi1/PhLi2) - isti princip
// kao desktop hrefListaFilter (nezavisan od "mesec").
function hrefListaFilter(filter: ListaFilter): string {
  return `/kalendar?pogled=lista&filter=${filter}`;
}
function hrefDan(mesec: string, datum: Date, izabraniDanKljuc: string | null): string {
  const kljuc = danKljuc(datum);
  if (izabraniDanKljuc === kljuc) return hrefMesec2(mesec);
  return `/kalendar?mesec=${mesec}&pogled=mesec&dan=${kljuc}`;
}
// "pogled" se prosleđuje (ispravka 10f-2, isto obrazloženje kao KalendarDesktop.tsx) - NIJE prijavljeno
// kao vidljiv problem na telefonu (Lista na telefonu nema dugmad, pogled ovde je uvek "mesec" u praksi),
// ALI oba stabla (desktop/telefon) su ISTOVREMENO u DOM-u i OBA PanelDetalja istovremeno slušaju Escape
// na "document" - hardkodovan "pogled=mesec" ovde je trkom (race) pregazio ISPRAVAN zatvoriHref desktopa
// kad se drawer otvorio iz desktop Liste (telefonov listener je takođe reagovao na isti Escape).
function hrefOtvoriDetalj(mesec: string, pogled: Pogled, danKljucVrednost: string, detaljKljuc: string): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&dan=${danKljucVrednost}&detalj=${detaljKljuc}`;
}
function hrefZatvoriDetalj(mesec: string, pogled: Pogled, danKljucVrednost: string): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&dan=${danKljucVrednost}`;
}
// Pogled Godina (Korak 10f-5) - isto obrazloženje kao KalendarDesktop.tsx (nezavisan "godina" param).
function hrefGodina(godina: number): string {
  return `/kalendar?godina=${godina}&pogled=godina`;
}
// Panel "Podsetnici" (Korak 10f-4) - isto obrazloženje kao KalendarDesktop.tsx (nezavisan od "dan"/
// "detalj", čuva samo mesec/pogled koji su već u URL-u - telefon Lista nema "filter" čipove, pa se ni ne
// prosleđuje ovde, za razliku od desktop verzije).
function hrefOtvoriPodsetnici(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&podsetnici=1`;
}
function hrefZatvoriPodsetnici(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}`;
}
// "Dodaj događaj" (Korak 10f-6) - isto obrazloženje kao KalendarDesktop.tsx (nezavisan panel).
function hrefOtvoriNoviDogadjaj(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&noviDogadjaj=1`;
}
function hrefZatvoriNoviDogadjaj(mesec: string, pogled: Pogled): string {
  return hrefZatvoriPodsetnici(mesec, pogled);
}
function kapitalizuj<T extends string>(s: T): Capitalize<T> {
  return (s.charAt(0).toUpperCase() + s.slice(1)) as Capitalize<T>;
}

// Prelazi (Korak 10f-5) - isto obrazloženje kao KalendarDesktop.tsx/PrelazPogleda. Preimenovano iz
// "Segment" u "PrelazPogleda" (zadatak "uskladi zaglavlje i segment sa okvirima") - ime se sudaralo sa
// uvozom deljene komponente Segment iz src/components/ui/Segment.
function PrelazPogleda({ mesec, godina, pogled, danas }: { mesec: string; godina: number; pogled: Pogled; danas: Date }) {
  const hrefKaMesecu =
    pogled === "godina" ? hrefMesec(godina, mesecIndeksZaPrelazIzGodine(godina, danas)) : hrefPogled(mesec, "mesec");
  const godinaMeseca = Number(mesec.slice(0, 4));
  const hrefKaGodini = pogled === "mesec" ? hrefGodina(godinaMeseca) : hrefGodina(godina);
  const stavke: SegmentStavka[] = [
    { kljuc: "mesec", naziv: "Mesec", aktivna: pogled === "mesec", href: hrefKaMesecu },
    { kljuc: "lista", naziv: "Lista", aktivna: pogled === "lista", href: hrefPogled(mesec, "lista") },
    { kljuc: "godina", naziv: "Godina", aktivna: pogled === "godina", href: hrefKaGodini },
  ];
  return <Segment kao="navigacija" stavke={stavke} ariaLabel="Pogled kalendara" rastegnuto />;
}

function Legenda() {
  return (
    <div className={styles.legenda}>
      {SVI_TIPOVI.map((tip) => (
        <span key={tip} className={styles.legendaStavka}>
          <span className={`${styles.legendaTacka} ${tipStyles[`dot${kapitalizuj(tip)}`]}`} />
          {NAZIV_TIPA[tip]}
        </span>
      ))}
    </div>
  );
}

// Zaglavlje pogleda Godina (PhKl8, Korak 10f-5; uskladi sa okvirima, Lista/Godina runda, PhGo1/PhGo2) -
// strelice levo/desno sa naslovom "2026" između, BEZ "Danas" (okvir ga ne prikazuje na telefonu, isto kao
// postojeća .navigacijaMeseca koja takođe nema "Danas" - samo desktop verzija ga ima). Strelice su
// 36x36/radius10 (.krugDugmeKartica, ISTI recept kao Mesec-ova sopstvena navigacija) - ispravka ranije
// pretpostavke 40x40/pun krug (.krugDugme, sad se nigde više ne koristi).
function NavigacijaGodine({ godina }: { godina: number }) {
  return (
    <div className={styles.navigacijaMeseca}>
      <Link href={hrefGodina(godina - 1)} className={styles.krugDugmeKartica} aria-label="Prethodna godina">
        <IkonaChevronDesno size={18} className={styles.strelicaLeva} />
      </Link>
      <span className={styles.nazivGodine}>{godina}</span>
      <Link href={hrefGodina(godina + 1)} className={styles.krugDugmeKartica} aria-label="Sledeća godina">
        <IkonaChevronDesno size={18} />
      </Link>
    </div>
  );
}

// Kartica meseca (PhKl8, Korak 10f-5; uskladi sa okvirima, Lista/Godina runda, PhGo1/PhGo2) - 2x6
// (ispravka ranije pretpostavke 3x4), SA brojem događaja i značkom "sad" (ispravka - okvir ih jasno
// prikazuje i na telefonu, istom strukturom kao desktop), okvir samo za tekući mesec.
function KarticaMeseca({
  godina,
  mesecIndeks,
  dogadjaji,
  danas,
}: {
  godina: number;
  mesecIndeks: number;
  dogadjaji: KalendarDogadjaj[];
  danas: Date;
}) {
  const tekuci = jeTekuciMesecUGodini(godina, mesecIndeks, danas);
  const tipovi = tipoviUDogadjajima(dogadjaji);
  return (
    <Link
      href={hrefMesec(godina, mesecIndeks)}
      className={`${styles.karticaMeseca} ${tekuci ? styles.karticaMesecaTekuca : ""}`}
    >
      <span className={styles.karticaMesecaNaziv}>{nazivMesecaVelikoPocetno(mesecIndeks)}</span>
      <div className={styles.karticaMesecaTacke}>
        <span className={styles.karticaMesecaTackeGrupa}>
          {tipovi.map((tip) => (
            <span key={tip} className={`${styles.tackaMeseca} ${tipStyles[`dot${kapitalizuj(tip)}`]}`} />
          ))}
        </span>
        {tekuci && <span className={styles.karticaMesecaSad}>sad</span>}
      </div>
      <span className={styles.karticaMesecaBroj}>
        {dogadjaji.length === 0 ? "Nema događaja" : tekstBrojDogadjaja(dogadjaji.length)}
      </span>
    </Link>
  );
}

function MrezaGodine({ podaciGodine, danas }: { podaciGodine: PodaciGodine; danas: Date }) {
  return (
    <div className={styles.mrezaGodine}>
      {podaciGodine.meseci.map((m) => (
        <KarticaMeseca
          key={m.mesecIndeks}
          godina={podaciGodine.godina}
          mesecIndeks={m.mesecIndeks}
          dogadjaji={m.dogadjaji}
          danas={danas}
        />
      ))}
    </div>
  );
}

// Navigacija meseca je premeštena UNUTAR kartice kalendara (druga runda, zadatak tačka 3 - isto kao
// desktop, PhKal1/PhKal2). Telefon NEMA "Danas" u ovoj navigaciji (ni ranije ga nije imao - zadatak ga ne
// pominje za telefon, isto obrazloženje kao .navigacijaMeseca u ranijoj verziji NavigacijaGodine ispod).
function Mreza({
  godina,
  mesecIndeks,
  danas,
  dogadjaji,
  mesec,
  izabraniDanKljuc,
}: {
  godina: number;
  mesecIndeks: number;
  danas: Date;
  dogadjaji: KalendarDogadjaj[];
  mesec: string;
  izabraniDanKljuc: string | null;
}) {
  const nedelje = nedeljeMeseca(godina, mesecIndeks);
  const prethodni = susedniMesec(godina, mesecIndeks, -1);
  const sledeci = susedniMesec(godina, mesecIndeks, 1);
  return (
    <div className={styles.mreza}>
      <div className={styles.navigacijaKartice}>
        <span className={styles.nazivMesecaKartica}>{nazivIGodinaMeseca(godina, mesecIndeks)}</span>
        <div className={styles.navigacijaKarticeDugmad}>
          <Link href={hrefMesec(prethodni.godina, prethodni.mesecIndeks)} className={styles.krugDugmeKartica} aria-label="Prethodni mesec">
            <IkonaStrelicaDesno size={18} className={styles.strelicaLeva} />
          </Link>
          <Link href={hrefMesec(sledeci.godina, sledeci.mesecIndeks)} className={styles.krugDugmeKartica} aria-label="Sledeći mesec">
            <IkonaStrelicaDesno size={18} />
          </Link>
        </div>
      </div>
      <div className={styles.zaglavljeDana}>
        {DANI_SR_KRATKO.map((d) => (
          <span key={d} className={styles.nazivDana}>
            {d.slice(0, 2)}
          </span>
        ))}
      </div>
      {nedelje.map((nedelja, i) => (
        <div key={i} className={styles.red}>
          {nedelja.map(({ datum, uMesecu }) => {
            const danasnji = isteDatumi(datum, danas);
            const tipovi = tipoviUDanu(dogadjaji, datum);
            const izabran = izabraniDanKljuc === danKljuc(datum);
            return (
              <Link
                key={`${datum.getFullYear()}-${datum.getMonth()}-${datum.getDate()}`}
                href={hrefDan(mesec, datum, izabraniDanKljuc)}
                className={styles.celija}
              >
                <span
                  className={`${styles.brojDana} ${danasnji ? styles.brojDanasKrug : ""} ${!uMesecu ? styles.brojVanMeseca : ""} ${izabran ? styles.brojDanaIzabran : ""}`}
                >
                  {datum.getDate()}
                </span>
                <div className={styles.tackeDana}>
                  {tipovi.map((tip) => (
                    <span key={tip} className={`${styles.tacka} ${tipStyles[`dot${kapitalizuj(tip)}`]}`} />
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Dugmad reda Liste na telefonu (uskladi sa okvirima, Lista/Godina runda, PhLi1/PhLi2) - Lista na telefonu
// SADA ima akcije (ranije ih nije imala, okvir ih jasno pokazuje: "Pošalji podsetnik"/"Otvori fakturu",
// "Označi kao plaćeno"/"Detalji", "Detalji") - IDENTIČNA logika kao desktop DugmadListaReda (isti
// hrefOtvoriDetalj sa pogled="lista", isti dijalozi), samo prikaz="telefon" (donji list, ne modal) i puna
// širina (CSS .listaDugmad > a/button u KalendarTelefon.module.css, ne u JSX-u). "moj" i dalje koristi
// postojeće akcije "Izmeni"/"Obriši" (AkcijeMogDogadjaja) - funkcionalnost ostaje ista (zadatak), iako
// okvir za taj red prikazuje samo placeholder "Detalji" (videti izveštaj).
function DugmadListaReda({ dogadjaj }: { dogadjaj: KalendarDogadjaj }) {
  if (dogadjaj.tip === "moj") {
    const danKljucVrednost = danKljuc(dogadjaj.datum);
    const mesecStavke = kljucMeseca(dogadjaj.datum.getFullYear(), dogadjaj.datum.getMonth());
    return (
      <AkcijeMogDogadjaja
        id={dogadjaj.kljuc.replace("moj-", "")}
        naslov={dogadjaj.naslov}
        hrefIzmeni={hrefOtvoriDetalj(mesecStavke, "lista", danKljucVrednost, dogadjaj.kljuc)}
        trigerId={`telefon-otvori-${dogadjaj.kljuc}-${danKljucVrednost}`}
      />
    );
  }
  if (dogadjaj.tip === "drzava") {
    const danKljucVrednost = danKljuc(dogadjaj.datum);
    const mesecStavke = kljucMeseca(dogadjaj.datum.getFullYear(), dogadjaj.datum.getMonth());
    return (
      <>
        {!dogadjaj.automatskoPlacanje && (
          <DugmeOznaciMesecPlacenim
            mesec={mesecStavke}
            mesecUslugeNaziv={nazivMesecaUsluge(mesecStavke)}
            iznosPara={dogadjaj.iznosPara ?? 0}
            prikaz="telefon"
          />
        )}
        <Link
          id={`telefon-otvori-drzava-lista-${danKljucVrednost}`}
          href={hrefOtvoriDetalj(mesecStavke, "lista", danKljucVrednost, "drzava")}
          className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
        >
          Detalji
        </Link>
      </>
    );
  }
  if (dogadjaj.tip === "dospeva" || dogadjaj.tip === "kasni") {
    return (
      <>
        <DugmePodsetnik
          invoiceId={dogadjaj.kljuc.replace("faktura-", "")}
          broj={dogadjaj.brojFakture ?? ""}
          billingEmail={dogadjaj.billingEmail}
          jezik={dogadjaj.jezik ?? "sr"}
          tekst="Pošalji podsetnik"
          varijanta="sekundarno"
        />
        <Link
          href={`/fakture/${dogadjaj.kljuc.replace("faktura-", "")}`}
          className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
        >
          Otvori fakturu
        </Link>
      </>
    );
  }
  return (
    <Button type="button" varijanta="sekundarno" title="Nije navedeno u zadatku - vizuelno">
      Detalji
    </Button>
  );
}

// Lista na telefonu (uskladi sa okvirima, Lista/Godina runda, PhLi1/PhLi2) - JEDNA kartica sa SVIM
// grupama (ranije: kartica PO GRUPI) - konsolidovano da odgovara okviru (ista struktura kao desktop Li1).
// Naslov+iznos u ISTOM redu, podnaslov (puno ime klijenta + status) ispod, dugmad ispod preko cele širine.
function ListaKartice({ stavke, danas }: { stavke: KalendarDogadjaj[]; danas: Date }) {
  const grupe = razvrstajZaListu(stavke, danas);
  if (grupe.length === 0) {
    return <p className={styles.listaPrazno}>Nema događaja za ovaj filter.</p>;
  }
  return (
    <div className={styles.listaKartica}>
      {grupe.map((grupa) => (
        <div key={grupa.naslov} className={styles.listaGrupa}>
          <span className={`${styles.listaNaslovGrupe} ${grupa.naslov === "Kasni" ? styles.listaNaslovGrupeKasni : ""}`}>
            {grupa.naslov}
          </span>
          {grupa.stavke.map((d) => {
            const Ikona = IKONA_TIPA[d.tip];
            return (
              <div key={d.kljuc} className={styles.listaRed}>
                <div className={styles.listaRedGornji}>
                  <span className={styles.listaIkonaKrug}>
                    <Ikona size={18} />
                  </span>
                  {/* Ikonica fiksna 40px levo, desno JEDNA kolona: naslov+iznos u istom redu, podnaslov
                      ispod (zadatak, runda 2 - PhLi1: podnaslov je uvučen ispod naslova, ne pun red ispod
                      cele ikonice kao ranije). */}
                  <div className={styles.listaTekst}>
                    <div className={styles.listaRedNaslovRed}>
                      <span className={styles.listaRedNaslov}>{d.mobilniNaslov}</span>
                      <span className={styles.listaIznos}>{d.iznosPara == null ? "—" : formatNovacPuno(d.iznosPara, d.valuta)}</span>
                    </div>
                    <span className={styles.listaRedPodnaslov}>{d.mobilniPodnaslov}</span>
                  </div>
                </div>
                <div className={styles.listaDugmad}>
                  <DugmadListaReda dogadjaj={d} />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Red događaja u kartici izabranog dana (PhKl2, ispravka 10f-2) - BEZ dugmadi (zadatak), ceo red je link
// koji otvara donji list (drzava/faktura) - ponavljajuća nema definisan sadržaj panela (isto kao desktop,
// videti izveštaj), zato nije klikabilna (obično <div>, ne <Link>).
function RedDogadjajaDana({
  dogadjaj,
  mesec,
  danKljucVrednost,
}: {
  dogadjaj: KalendarDogadjaj;
  mesec: string;
  danKljucVrednost: string;
}) {
  const Ikona = IKONA_TIPA[dogadjaj.tip];
  const naslov = dogadjaj.tip === "drzava" ? "Porez i doprinosi" : dogadjaj.celijaTekst;
  // Ispravka: na telefonu SAMO "Za <mesec>" (bez ", rok D.M.") - širi tekst preklapao iznos desno na
  // 365px (zadatak - desktop nije prijavljen kao problem, tamo bočna kolona ima više prostora, ostavljeno).
  // "moj" (Korak 10f-6): podnaslov "Moj događaj" (tipLabela), ne naslov duplikat.
  const podnaslov =
    dogadjaj.tip === "drzava" ? `Za ${nazivMesecaUsluge(mesec)}` : dogadjaj.tip === "moj" ? dogadjaj.tipLabela : dogadjaj.naslov;
  const sadrzaj = (
    <>
      <span className={`${styles.redDanaIkona} ${tipStyles[`bg${kapitalizuj(dogadjaj.tip)}`]}`}>
        <Ikona size={18} className={tipStyles[`text${kapitalizuj(dogadjaj.tip)}`]} />
      </span>
      <span className={styles.redDanaTekst}>
        <span className={styles.redDanaNaslov}>{naslov}</span>
        <span className={styles.redDanaPodnaslov}>{podnaslov}</span>
      </span>
      {/* "Moj događaj" nema iznos (zadatak D, isto obrazloženje kao KalendarDesktop.tsx). */}
      {dogadjaj.tip !== "moj" && (
        <span className={styles.redDanaIznos}>
          {dogadjaj.iznosPara == null ? "—" : formatNovacPuno(dogadjaj.iznosPara, dogadjaj.valuta)}
        </span>
      )}
    </>
  );
  if (dogadjaj.tip === "ponavljajuca") {
    return <div className={styles.redDana}>{sadrzaj}</div>;
  }
  const detaljKljuc = dogadjaj.tip === "drzava" ? "drzava" : dogadjaj.kljuc;
  // "telefon-" prefiks (isto obrazloženje kao KarticaKasneFakture.tsx) - desktop/telefon su istovremeno
  // u DOM-u, id mora biti različit po stablu da fokus-vraćanje (PanelDetalja.tsx) pogodi pravi element.
  const elementId =
    dogadjaj.tip === "drzava"
      ? `telefon-otvori-drzava-${danKljucVrednost}`
      : dogadjaj.tip === "moj"
        ? `telefon-otvori-${dogadjaj.kljuc}-${danKljucVrednost}`
        : `telefon-otvori-faktura-${dogadjaj.kljuc.replace("faktura-", "")}`;
  return (
    <Link id={elementId} href={hrefOtvoriDetalj(mesec, "mesec", danKljucVrednost, detaljKljuc)} className={styles.redDana}>
      {sadrzaj}
    </Link>
  );
}

function KarticaIzabranogDana({
  datum,
  dogadjaji,
  danas,
  mesec,
}: {
  datum: Date;
  dogadjaji: KalendarDogadjaj[];
  danas: Date;
  mesec: string;
}) {
  const danKljucVrednost = danKljuc(datum);
  const drzavaDogadjaj = dogadjaji.find((d) => d.tip === "drzava");
  return (
    <>
      <div className={styles.karticaDana}>
        <span className={styles.karticaDanaNaslov}>{naslovDanaPun(datum)}</span>
        <span className={styles.karticaDanaPodnaslov}>{oznakaDana(datum, danas, dogadjaji.length)}</span>
        <hr className={styles.karticaDanaLinija} />
        {dogadjaji.length === 0 ? (
          <span className={styles.karticaDanaPrazno}>Nema događaja ovog dana.</span>
        ) : (
          dogadjaji.map((d) => (
            <RedDogadjajaDana key={d.kljuc} dogadjaj={d} mesec={mesec} danKljucVrednost={danKljucVrednost} />
          ))
        )}
      </div>
      {/* Trajni nalog (10f-2) nema dugme (10f-3) - isto obrazloženje kao KalendarDesktop.tsx. */}
      {drzavaDogadjaj && !drzavaDogadjaj.automatskoPlacanje && (
        <DugmeOznaciMesecPlacenim
          mesec={mesec}
          mesecUslugeNaziv={nazivMesecaUsluge(mesec)}
          iznosPara={drzavaDogadjaj.iznosPara ?? 0}
          prikaz="telefon"
          className={styles.dugmePunaSirinaDana}
        />
      )}
    </>
  );
}

export function KalendarTelefon({
  podaci,
  podaciGodine,
  godina: godinaPrikaza,
  danas,
  pogled,
  listaFilter,
  listaDogadjaji,
  izabraniDan,
  detaljDrzave,
  detaljFakture,
  detaljMog,
  noviDogadjajOtvoren,
  podsetnici,
}: {
  podaci: PodaciMeseca;
  podaciGodine: PodaciGodine | null;
  godina: number;
  danas: Date;
  pogled: Pogled;
  listaFilter: ListaFilter;
  listaDogadjaji: KalendarDogadjaj[];
  izabraniDan: Date | null;
  detaljDrzave: DetaljDrzave | null;
  detaljFakture: DetaljFaktureTip | null;
  detaljMog: DetaljMog | null;
  noviDogadjajOtvoren: boolean;
  podsetnici: PodsetniciStanje | null;
}) {
  const { godina, mesecIndeks } = podaci;
  const mesec = kljucMeseca(godina, mesecIndeks);
  // Filter Liste (uskladi sa okvirima, Lista/Godina runda) - ranije se primenjivao SAMO na desktopu,
  // telefon je prikazivao SVE stavke bez čipova (okvir PhLi1 jasno pokazuje iste čipove i na telefonu).
  const stavkeListe = filtrirajZaListaFilter(listaDogadjaji, listaFilter);
  const izabraniDanKljuc = izabraniDan ? danKljuc(izabraniDan) : null;
  const dogadjajiIzabranogDana = izabraniDan
    ? podaci.dogadjajiMeseca.filter((d) => isteDatumi(d.datum, izabraniDan))
    : [];
  const drzavaIzabranogDana = dogadjajiIzabranogDana.find((d) => d.tip === "drzava");
  const napomenaVikendPraznik = drzavaIzabranogDana ? napomenaPomerenogRoka(drzavaIzabranogDana.datum) : null;
  const hrefZatvoriDetaljAktuelni = izabraniDanKljuc
    ? hrefZatvoriDetalj(mesec, pogled, izabraniDanKljuc)
    : hrefMesec2(mesec);
  const hrefZatvoriPodsetniciAktuelni = hrefZatvoriPodsetnici(mesec, pogled);
  const hrefZatvoriNoviDogadjajAktuelni = hrefZatvoriNoviDogadjaj(mesec, pogled);

  return (
    <div className={styles.telefon} data-testid="kalendar-telefon">
      <PageHeader naslov="Kalendar" opis="Rokovi za državu, fakture i ponavljajuće fakture na jednom mestu." />

      {/* Uskladi Kalendar sa okvirima (PhKal1/PhKal2) - staro dugme "Podsetnici" (ispod opisa, iznad
          segmenta) je uklonjeno, zamenjeno dugmetom "Dodaj" u novoj KarticaPodsetnici ispod (u potpunosti
          zamenjuje njegovu funkciju, zadatak) - okvir nema ovo dugme na ovom mestu. */}
      <PrelazPogleda mesec={mesec} godina={godinaPrikaza} pogled={pogled} danas={danas} />

      {pogled === "lista" ? (
        // Uskladi Kalendar sa okvirima, Lista/Godina runda (PhLi1/PhLi2) - JEDNA kartica (naziv meseca +
        // strelice BEZ "Danas", pa čipovi, pa grupe) - ranije bez ikakvog omota, bez čipova.
        <div className={styles.kartica}>
          <div className={styles.navigacijaKartice}>
            <span className={styles.nazivMesecaKartica}>{nazivIGodinaMeseca(godina, mesecIndeks)}.</span>
            <div className={styles.navigacijaKarticeDugmad}>
              <Link
                href={hrefPogled(kljucMeseca(susedniMesec(godina, mesecIndeks, -1).godina, susedniMesec(godina, mesecIndeks, -1).mesecIndeks), "lista")}
                className={styles.krugDugmeKartica}
                aria-label="Prethodni mesec"
              >
                <IkonaChevronDesno size={18} className={styles.strelicaLeva} />
              </Link>
              <Link
                href={hrefPogled(kljucMeseca(susedniMesec(godina, mesecIndeks, 1).godina, susedniMesec(godina, mesecIndeks, 1).mesecIndeks), "lista")}
                className={styles.krugDugmeKartica}
                aria-label="Sledeći mesec"
              >
                <IkonaChevronDesno size={18} />
              </Link>
            </div>
          </div>
          <Segment
            kao="navigacija"
            ariaLabel="Filter liste"
            velicina="kompaktno"
            rastegnuto
            stavke={[
              { kljuc: "svi", naziv: "Svi", aktivna: listaFilter === "svi", href: hrefListaFilter("svi") },
              { kljuc: "drzava", naziv: "Država", aktivna: listaFilter === "drzava", href: hrefListaFilter("drzava") },
              { kljuc: "fakture", naziv: "Fakture", aktivna: listaFilter === "fakture", href: hrefListaFilter("fakture") },
              { kljuc: "kasne", naziv: "Kasne", aktivna: listaFilter === "kasne", href: hrefListaFilter("kasne") },
            ]}
          />
          <ListaKartice stavke={stavkeListe} danas={danas} />
        </div>
      ) : pogled === "godina" ? (
        // Isto obrazloženje - Godina je sad JEDNA kartica. Legenda OSTAJE ispod (isto obrazloženje kao
        // desktop - videti izveštaj, pitanje).
        podaciGodine && (
          <>
            <div className={`${styles.kartica} ${styles.karticaGodina}`}>
              <NavigacijaGodine godina={podaciGodine.godina} />
              <MrezaGodine podaciGodine={podaciGodine} danas={danas} />
            </div>
            <Legenda />
          </>
        )
      ) : (
        <>
          <Mreza
            godina={godina}
            mesecIndeks={mesecIndeks}
            danas={danas}
            dogadjaji={podaci.dogadjajiMeseca}
            mesec={mesec}
            izabraniDanKljuc={izabraniDanKljuc}
          />
          <Legenda />

          {izabraniDan ? (
            <KarticaIzabranogDana datum={izabraniDan} dogadjaji={dogadjajiIzabranogDana} danas={danas} mesec={mesec} />
          ) : (
            <>
              {podaci.dogadjajiMeseca.length === 0 ? (
                <KarticaPrazno hrefDodaj={hrefOtvoriNoviDogadjaj(mesec, pogled)} prefiksId="telefon" />
              ) : (
                <>
                  <KarticaKasneFakture trenutnoKasneFakture={podaci.trenutnoKasneFakture} mesec={mesec} prefiksId="telefon" />
                  <KarticaSledeciRokovi dogadjaji={podaci.dogadjajiMeseca} danas={danas} />
                </>
              )}
              <KarticaPodsetnici hrefDodaj={hrefOtvoriPodsetnici(mesec, pogled)} prefiksId="telefon" />
            </>
          )}
          {napomenaVikendPraznik && <NapomenaIskra tekst={napomenaVikendPraznik} />}
        </>
      )}
      {detaljDrzave && (
        <PanelDetalja
          naslov="Porez i doprinosi"
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`telefon-otvori-drzava-${izabraniDanKljuc}`}
          vrsta="sheet"
        >
          <DetaljPoreza detalj={detaljDrzave} vrsta="sheet" zatvoriHref={hrefZatvoriDetaljAktuelni} mesec={mesec} />
        </PanelDetalja>
      )}
      {detaljFakture && (
        <PanelDetalja
          naslov={detaljFakture.tip === "kasni" ? "Kasna faktura" : "Faktura"}
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`telefon-otvori-faktura-${detaljFakture.invoiceId}`}
          vrsta="sheet"
        >
          <DetaljFakture detalj={detaljFakture} vrsta="sheet" zatvoriHref={hrefZatvoriDetaljAktuelni} />
        </PanelDetalja>
      )}
      {podsetnici && (
        <PanelDetalja
          naslov="Podsetnici"
          zatvoriHref={hrefZatvoriPodsetniciAktuelni}
          trigerId="telefon-otvori-podsetnici"
          vrsta="sheet"
        >
          <PanelPodsetnici
            vrsta="sheet"
            zatvoriHref={hrefZatvoriPodsetniciAktuelni}
            pocetnoStanje={podsetnici}
          />
        </PanelDetalja>
      )}
      {detaljMog && (
        <PanelDetalja
          naslov="Izmeni događaj"
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`telefon-otvori-moj-${detaljMog.id}-${izabraniDanKljuc}`}
          vrsta="sheet"
        >
          <PanelDogadjaj
            vrsta="sheet"
            rezim="izmeni"
            zatvoriHref={hrefZatvoriDetaljAktuelni}
            pogled={pogled}
            filter="svi"
            podaci={detaljMog}
          />
        </PanelDetalja>
      )}
      {noviDogadjajOtvoren && (
        <PanelDetalja
          naslov="Dodaj događaj"
          zatvoriHref={hrefZatvoriNoviDogadjajAktuelni}
          trigerId="telefon-otvori-novi-dogadjaj-prazno"
          vrsta="sheet"
        >
          <PanelDogadjaj
            vrsta="sheet"
            rezim="dodaj"
            zatvoriHref={hrefZatvoriNoviDogadjajAktuelni}
            pogled={pogled}
            filter="svi"
            podrazumevaniDatum={izabraniDan ?? danas}
          />
        </PanelDetalja>
      )}
    </div>
  );
}
