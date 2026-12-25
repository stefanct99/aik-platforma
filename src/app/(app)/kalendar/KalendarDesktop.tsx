// Kalendar - desktop raspored (Kl1/Kl3/Kl9, ispravka 10f-1). Vrednosti izmerene iz frejma (korisnik ih je
// dao direktno u zadatku) - videti izveštaj za tačke koje NISU bile navedene (frejmovi Kl1/Kl3/Kl9 sami
// nisu dostupni u ovom repozitorijumu) i odluke koje su morale biti donete same.
import Link from "next/link";
import { IkonaChevronDesno, IkonaStrelicaDesno, IkonaX } from "@/components/ui/icons";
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
  kratakDatum,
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
import styles from "./KalendarDesktop.module.css";

function kljucMeseca(godina: number, mesecIndeks: number): string {
  return `${godina}-${String(mesecIndeks + 1).padStart(2, "0")}`;
}
function susedniMesec(godina: number, mesecIndeks: number, delta: number): { godina: number; mesecIndeks: number } {
  const d = new Date(godina, mesecIndeks + delta, 1);
  return { godina: d.getFullYear(), mesecIndeks: d.getMonth() };
}
function hrefMesec(godina: number, mesecIndeks: number, pogled: Pogled): string {
  return `/kalendar?mesec=${kljucMeseca(godina, mesecIndeks)}&pogled=${pogled}`;
}
function hrefPogled(mesec: string, pogled: Pogled): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}`;
}
function hrefListaFilter(filter: ListaFilter): string {
  return `/kalendar?pogled=lista&filter=${filter}`;
}
// Pogled Godina (Korak 10f-5) - "godina" je NEZAVISAN searchParam od "mesec" (zadatak tačka A: prelazi
// imaju sopstveno pravilo, ne prost "zadrži isti param" kao Mesec<->Lista).
function hrefGodina(godina: number): string {
  return `/kalendar?godina=${godina}&pogled=godina`;
}
// Izbor dana (Kl2, ispravka 10f-2) - klik na VEĆ izabran dan ga uklanja (zadatak: "ponovni klik...
// zatvara"), što automatski zatvara i otvoren detalj (nema "dan" u URL-u bez koga "detalj" nema smisla).
function hrefDan(mesec: string, datum: Date, izabraniDanKljuc: string | null): string {
  const kljuc = danKljuc(datum);
  if (izabraniDanKljuc === kljuc) return hrefMesec2(mesec);
  return `/kalendar?mesec=${mesec}&pogled=mesec&dan=${kljuc}`;
}
function hrefMesec2(mesec: string): string {
  return `/kalendar?mesec=${mesec}&pogled=mesec`;
}
function hrefZatvoriDan(mesec: string): string {
  return hrefMesec2(mesec);
}
// "pogled" se prosleđuje (ispravka 10f-2) - ne hardkodovano "mesec": otvaranje/zatvaranje detalja iz
// Liste mora da OSTANE na Listi (ranije je zatvaranje drawer-a otvorenog iz Liste vraćalo na Mesec
// pregled, jer je href bio hardkodovan - stvarna regresija koju je ova ispravka otkrila).
function hrefOtvoriDetalj(mesec: string, pogled: Pogled, danKljucVrednost: string, detaljKljuc: string): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&dan=${danKljucVrednost}&detalj=${detaljKljuc}`;
}
function hrefZatvoriDetalj(mesec: string, pogled: Pogled, danKljucVrednost: string): string {
  return `/kalendar?mesec=${mesec}&pogled=${pogled}&dan=${danKljucVrednost}`;
}
// Panel "Podsetnici" (Korak 10f-4) - nezavisan od "dan"/"detalj" (zadatak), zato čuva SAMO mesec/pogled/
// filter koji su već u URL-u (ne "dan", ne "detalj" - otvaranje Podsetnika namerno zatvara bilo koji
// otvoren drawer dana, isti princip kao što hrefOtvoriDetalj ispod nikad ne nosi "podsetnici").
function hrefOtvoriPodsetnici(mesec: string, pogled: Pogled, filter: ListaFilter): string {
  const dodatno = pogled === "lista" ? `&filter=${filter}` : "";
  return `/kalendar?mesec=${mesec}&pogled=${pogled}${dodatno}&podsetnici=1`;
}
function hrefZatvoriPodsetnici(mesec: string, pogled: Pogled, filter: ListaFilter): string {
  const dodatno = pogled === "lista" ? `&filter=${filter}` : "";
  return `/kalendar?mesec=${mesec}&pogled=${pogled}${dodatno}`;
}
// "Dodaj događaj" (Korak 10f-6) - ISTI princip kao Podsetnici iznad (nezavisan panel, ne čuva "dan"/
// "detalj" - oba moguća dugmeta za otvaranje postoje VAN konteksta izabranog dana, videti izveštaj).
function hrefOtvoriNoviDogadjaj(mesec: string, pogled: Pogled, filter: ListaFilter): string {
  const dodatno = pogled === "lista" ? `&filter=${filter}` : "";
  return `/kalendar?mesec=${mesec}&pogled=${pogled}${dodatno}&noviDogadjaj=1`;
}
function hrefZatvoriNoviDogadjaj(mesec: string, pogled: Pogled, filter: ListaFilter): string {
  return hrefZatvoriPodsetnici(mesec, pogled, filter);
}
function kapitalizuj<T extends string>(s: T): Capitalize<T> {
  return (s.charAt(0).toUpperCase() + s.slice(1)) as Capitalize<T>;
}

// Uskladi Kalendar sa okvirima (Kal1/Kal2), druga runda - red sa naslovom "Kalendar" sada ima SAMO
// segment Mesec/Lista/Godina desno (tačno kao okvir - "Podsetnici" je VEĆ uklonjeno iz ove runde, a
// "Dodaj događaj" je premešten u karticu Podsetnici, videti izveštaj). Deljeni PageHeader (zadatak
// "uskladi zaglavlje i segment sa okvirima", tačka A/C) - akcija={<PrelazPogleda .../>} daje tačno isti
// "align-items: flex-end" red kao pre (sad iz PageHeader-a, gde je i ispravljen razmak 16px->24px).
function Zaglavlje({ mesec, godina, pogled, danas }: { mesec: string; godina: number; pogled: Pogled; danas: Date }) {
  return (
    <PageHeader
      naslov="Kalendar"
      opis="Rokovi za državu, fakture i ponavljajuće fakture na jednom mestu."
      akcija={<PrelazPogleda mesec={mesec} godina={godina} pogled={pogled} danas={danas} />}
    />
  );
}

// Prelazi (Korak 10f-5, zadatak tačka A) - "Mesec"/"Lista" i dalje prosto čuvaju trenutni "mesec" param
// (nepromenjeno iz 10f-1) OSIM kad se dolazi IZ Godine: tad cilja tekući mesec (tekuća godina) ili januar
// izabrane godine. "Godina" tab cilja godinu TRENUTNOG meseca kad se dolazi iz pogleda Mesec (zadatak); iz
// Liste nema eksplicitno pravilo u zadatku - zadržava već upamćenu/trenutnu godinu (isti princip kao što
// Mesec/Lista već čuvaju "mesec" međusobno - prijavljeno u izveštaju).
// Preimenovano iz "Segment" u "PrelazPogleda" (zadatak "uskladi zaglavlje i segment sa okvirima") - ime
// se sudaralo sa uvozom deljene komponente Segment iz src/components/ui/Segment.
function PrelazPogleda({ mesec, godina, pogled, danas }: { mesec: string; godina: number; pogled: Pogled; danas: Date }) {
  const hrefKaMesecu =
    pogled === "godina"
      ? hrefMesec(godina, mesecIndeksZaPrelazIzGodine(godina, danas), "mesec")
      : hrefPogled(mesec, "mesec");
  const godinaMeseca = Number(mesec.slice(0, 4));
  const hrefKaGodini = pogled === "mesec" ? hrefGodina(godinaMeseca) : hrefGodina(godina);
  const stavke: SegmentStavka[] = [
    { kljuc: "mesec", naziv: "Mesec", aktivna: pogled === "mesec", href: hrefKaMesecu },
    { kljuc: "lista", naziv: "Lista", aktivna: pogled === "lista", href: hrefPogled(mesec, "lista") },
    { kljuc: "godina", naziv: "Godina", aktivna: pogled === "godina", href: hrefKaGodini },
  ];
  return <Segment kao="navigacija" stavke={stavke} ariaLabel="Pogled kalendara" />;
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

// Zaglavlje pogleda Godina (Kl8, Korak 10f-5) - strelica levo (krug 48) / naziv godine 1.5rem / strelica
// desno / "Danas" - isti raspored kao .navigacijaMeseca, samo veći krug (48 umesto 38, zadatak).
function NavigacijaGodine({ godina, danas }: { godina: number; danas: Date }) {
  return (
    <div className={styles.navigacijaMeseca}>
      <Link href={hrefGodina(godina - 1)} className={styles.krugDugmeVeliki} aria-label="Prethodna godina">
        <IkonaChevronDesno size={18} className={styles.strelicaLeva} />
      </Link>
      <span className={styles.nazivMeseca}>{godina}</span>
      <Link href={hrefGodina(godina + 1)} className={styles.krugDugmeVeliki} aria-label="Sledeća godina">
        <IkonaChevronDesno size={18} />
      </Link>
      {/* dugmeDanasGodina (uskladi sa okvirima, Lista/Godina runda, Go1/Go2) - 40px/radius 10, VEĆE od
          deljenog .dugmeDanas (36px, Mesec/Lista) - sopstvena klasa da Mesec/Lista ostanu nepromenjeni. */}
      <Link href={hrefGodina(danas.getFullYear())} className={styles.dugmeDanasGodina}>
        Danas
      </Link>
    </div>
  );
}

// Kartica meseca (Kl8, Korak 10f-5) - klik otvara TAJ mesec u pogledu Mesec (obično <Link>, bez
// klijentskog stanja, zadatak). "Nema događaja" za prazan mesec je PRETPOSTAVKA (frejm ga ne prikazuje -
// videti izveštaj) - dosledna sa ostatkom ekrana (KarticaIzabranogDana ima isti tekst za prazan dan).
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
      href={hrefMesec(godina, mesecIndeks, "mesec")}
      className={`${styles.karticaMeseca} ${tekuci ? styles.karticaMesecaTekuca : ""}`}
    >
      <span className={styles.karticaMesecaNaziv}>{nazivMesecaVelikoPocetno(mesecIndeks)}</span>
      {/* "sad" je u ISTOM redu kao tačkice (uskladi sa okvirima, Lista/Godina runda, Go1/Go2 - desno od
          tačkica, ne pored naziva meseca kao ranije), kao značka (pilula), ne običan tekst. */}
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

// Navigacija meseca je premeštena UNUTAR kartice kalendara (druga runda, zadatak tačka 1 - "strelice < >
// i naslov... ide unutar kartice kalendara, u njenu gornju liniju, strelice desno"). "Danas" je dodato
// pored strelica (zadatak dozvoljava: "stavi ga pored strelica unutar kartice ako može bez narušavanja
// rasporeda" - stalo je bez skupljanja strelica, videti izveštaj).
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
          <Link href={hrefMesec(danas.getFullYear(), danas.getMonth(), "mesec")} className={styles.dugmeDanas}>
            Danas
          </Link>
          <Link href={hrefMesec(prethodni.godina, prethodni.mesecIndeks, "mesec")} className={styles.krugDugmeKartica} aria-label="Prethodni mesec">
            <IkonaStrelicaDesno size={18} className={styles.strelicaLeva} />
          </Link>
          <Link href={hrefMesec(sledeci.godina, sledeci.mesecIndeks, "mesec")} className={styles.krugDugmeKartica} aria-label="Sledeći mesec">
            <IkonaStrelicaDesno size={18} />
          </Link>
        </div>
      </div>
      <div className={styles.zaglavljeDana}>
        {DANI_SR_KRATKO.map((d) => (
          <span key={d} className={styles.nazivDana}>
            {d}
          </span>
        ))}
      </div>
      {nedelje.map((nedelja, i) => (
        <div key={i} className={styles.red}>
          {nedelja.map(({ datum, uMesecu }) => {
            const kljuc = `${datum.getFullYear()}-${datum.getMonth()}-${datum.getDate()}`;
            const tipovi = tipoviUDanu(dogadjaji, datum);
            const danasnji = isteDatumi(datum, danas);
            const izabran = izabraniDanKljuc === danKljuc(datum);
            return (
              <Link
                key={kljuc}
                href={hrefDan(mesec, datum, izabraniDanKljuc)}
                className={`${styles.celija} ${!uMesecu ? styles.celijaVanMeseca : ""} ${izabran ? styles.celijaIzabrana : ""}`}
              >
                <span className={`${styles.brojDana} ${danasnji ? styles.brojDanasPilula : ""} ${!uMesecu ? styles.brojVanMeseca : ""}`}>
                  {datum.getDate()}
                </span>
                <div className={styles.dogadjajiCelije}>
                  {tipovi.map((tip) => (
                    <span key={tip} className={`${styles.tackaDogadjaja} ${tipStyles[`dot${kapitalizuj(tip)}`]}`} />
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

// Dugmad reda Liste (ispravka 10f-2) - ISTA dugmad/akcije kao u kartici izabranog dana (RedDogadjajaDana
// iznad): država "Označi kao plaćeno" (vizuelno, do 10f-3) + "Detalji" (otvara ISTI DetaljPoreza drawer -
// mesec/dan se računaju iz datuma TE stavke, ne iz trenutno prikazanog meseca, Lista je mesečno
// nezavisna), dospeva/kasni "Pošalji podsetnik" (isti DugmePodsetnik) + "Otvori fakturu" (isti direktan
// link na /fakture/{id}, BEZ drawer-a - dosledno danu, ne KarticaKasneFakture), ponavljajuća samo
// "Detalji" vizuelno (zadatak ne opisuje sadržaj panela, isto kao dan).
function DugmadListaReda({ dogadjaj }: { dogadjaj: KalendarDogadjaj }) {
  if (dogadjaj.tip === "moj") {
    const danKljucVrednost = danKljuc(dogadjaj.datum);
    const mesecStavke = kljucMeseca(dogadjaj.datum.getFullYear(), dogadjaj.datum.getMonth());
    return (
      <AkcijeMogDogadjaja
        id={dogadjaj.kljuc.replace("moj-", "")}
        naslov={dogadjaj.naslov}
        hrefIzmeni={hrefOtvoriDetalj(mesecStavke, "lista", danKljucVrednost, dogadjaj.kljuc)}
        trigerId={`desktop-otvori-${dogadjaj.kljuc}-${danKljucVrednost}`}
      />
    );
  }
  if (dogadjaj.tip === "drzava") {
    const danKljucVrednost = danKljuc(dogadjaj.datum);
    const mesecStavke = kljucMeseca(dogadjaj.datum.getFullYear(), dogadjaj.datum.getMonth());
    return (
      <>
        {/* Trajni nalog (10f-2) nema dugme (10f-3) - "drzava" događaj bez svih stavki plaćenih se inače
            uvek prikazuje (sastaviDogadjajeMeseca ga uklanja čim je ceo mesec plaćen), zato ovde NIJE
            potrebna provera "već plaćen mesec" (ne bi se ni stiglo do ovog reda - videti izveštaj). */}
        {!dogadjaj.automatskoPlacanje && (
          <DugmeOznaciMesecPlacenim
            mesec={mesecStavke}
            mesecUslugeNaziv={nazivMesecaUsluge(mesecStavke)}
            iznosPara={dogadjaj.iznosPara ?? 0}
            prikaz="desktop"
          />
        )}
        <Link
          id={`desktop-otvori-drzava-${danKljucVrednost}`}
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

function ListaKartica({ stavke, danas }: { stavke: KalendarDogadjaj[]; danas: Date }) {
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
                {/* Ikonice reda Liste su neutralne sive (zadatak - uskladi Kalendar sa okvirima, Lista/
                    Godina runda), BEZ obojenog kruga po tipu (za razliku od redDana/KarticaKasneFakture,
                    koji ostaju nepromenjeni). */}
                <span className={styles.listaIkonaKrug}>
                  <Ikona size={20} />
                </span>
                <span className={styles.listaTekst}>
                  <span className={styles.listaRedNaslov}>{d.brojFakture ? `Faktura ${d.brojFakture}, ${d.naslov}` : d.naslov}</span>
                  <span className={styles.listaRedPodnaslov}>{d.tipLabela}</span>
                </span>
                <span className={styles.listaIznos}>{d.iznosPara == null ? "—" : formatNovacPuno(d.iznosPara, d.valuta)}</span>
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

// Red događaja u kartici izabranog dana (Kl2, ispravka 10f-2) - dugmad zavise od tipa: država
// ("Označi kao plaćeno" vizuelno + "Detalji" otvara drawer Kl4), faktura ("Pošalji podsetnik" otvara
// POSTOJEĆI dijalog + "Otvori fakturu" vodi DIREKTNO na /fakture/{id}, bez drawer-a - zadatak razlikuje
// ovo od "Otvori" dugmeta na kartici kasne fakture/Listi, koje OTVARA drawer, videti DetaljFakture.tsx),
// ponavljajuća (samo "Detalji" - zadatak ne opisuje sadržaj panela za nju, ostavljeno vizuelno, bez
// href/akcije - prijavljeno u izveštaju).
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
  return (
    <div className={styles.redDana}>
      <span className={`${styles.redDanaIkona} ${tipStyles[`bg${kapitalizuj(dogadjaj.tip)}`]}`}>
        <Ikona size={18} className={tipStyles[`text${kapitalizuj(dogadjaj.tip)}`]} />
      </span>
      <span className={styles.redDanaTekst}>
        <span className={styles.redDanaNaslov}>{naslov}</span>
        <span className={styles.redDanaPodnaslov}>
          {dogadjaj.tip === "drzava"
            ? `Za ${nazivMesecaUsluge(mesec)}, rok ${kratakDatum(dogadjaj.datum)}`
            : dogadjaj.tip === "moj"
              ? dogadjaj.tipLabela
              : dogadjaj.naslov}
        </span>
      </span>
      {/* "Moj događaj" nema iznos (zadatak D) - cela kolona se izostavlja, ne prikazuje "—". */}
      {dogadjaj.tip !== "moj" && (
        <span className={styles.redDanaIznos}>
          {dogadjaj.iznosPara == null ? "—" : formatNovacPuno(dogadjaj.iznosPara, dogadjaj.valuta)}
        </span>
      )}
      <div className={styles.redDanaDugmad}>
        {dogadjaj.tip === "moj" && (
          <AkcijeMogDogadjaja
            id={dogadjaj.kljuc.replace("moj-", "")}
            naslov={dogadjaj.naslov}
            hrefIzmeni={hrefOtvoriDetalj(mesec, "mesec", danKljucVrednost, dogadjaj.kljuc)}
            trigerId={`desktop-otvori-${dogadjaj.kljuc}-${danKljucVrednost}`}
          />
        )}
        {dogadjaj.tip === "drzava" && (
          <>
            {!dogadjaj.automatskoPlacanje && (
              <DugmeOznaciMesecPlacenim
                mesec={mesec}
                mesecUslugeNaziv={nazivMesecaUsluge(mesec)}
                iznosPara={dogadjaj.iznosPara ?? 0}
                prikaz="desktop"
              />
            )}
            <Link
              id={`desktop-otvori-${dogadjaj.kljuc}-${danKljucVrednost}`}
              href={hrefOtvoriDetalj(mesec, "mesec", danKljucVrednost, dogadjaj.kljuc)}
              className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
            >
              Detalji
            </Link>
          </>
        )}
        {(dogadjaj.tip === "dospeva" || dogadjaj.tip === "kasni") && (
          <>
            <DugmePodsetnik
              invoiceId={dogadjaj.kljuc.replace("faktura-", "")}
              broj={dogadjaj.brojFakture ?? ""}
              billingEmail={dogadjaj.billingEmail}
              jezik={dogadjaj.jezik ?? "sr"}
              tekst="Pošalji podsetnik"
              varijanta="sekundarno"
            />
            <Link href={`/fakture/${dogadjaj.kljuc.replace("faktura-", "")}`} className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}>
              Otvori fakturu
            </Link>
          </>
        )}
        {dogadjaj.tip === "ponavljajuca" && (
          <Button type="button" varijanta="sekundarno" title="Nije navedeno u zadatku - vizuelno">
            Detalji
          </Button>
        )}
      </div>
    </div>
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
  return (
    <div className={styles.karticaDana}>
      <div className={styles.karticaDanaZaglavlje}>
        <div className={styles.karticaDanaNaslovBlok}>
          <span className={styles.karticaDanaNaslov}>{naslovDanaPun(datum)}</span>
          <span className={styles.karticaDanaPodnaslov}>{oznakaDana(datum, danas, dogadjaji.length)}</span>
        </div>
        <Link href={hrefZatvoriDan(mesec)} className={styles.karticaDanaDugmeX} aria-label="Zatvori">
          <IkonaX size={18} />
        </Link>
      </div>
      <hr className={styles.karticaDanaLinija} />
      {dogadjaji.length === 0 ? (
        <span className={styles.karticaDanaPrazno}>Nema događaja ovog dana.</span>
      ) : (
        dogadjaji.map((d) => (
          <RedDogadjajaDana key={d.kljuc} dogadjaj={d} mesec={mesec} danKljucVrednost={danKljucVrednost} />
        ))
      )}
    </div>
  );
}

export function KalendarDesktop({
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
  const hrefZatvoriPodsetniciAktuelni = hrefZatvoriPodsetnici(mesec, pogled, listaFilter);
  const hrefZatvoriNoviDogadjajAktuelni = hrefZatvoriNoviDogadjaj(mesec, pogled, listaFilter);

  return (
    <div className={styles.desktop} data-testid="kalendar-desktop">
      <Zaglavlje mesec={mesec} godina={godinaPrikaza} pogled={pogled} danas={danas} />

      {/* Uskladi Kalendar sa okvirima, druga runda - Segment je premešten u Zaglavlje (red sa naslovom).
          Navigacija meseca (strelice + naziv) je premeštena UNUTAR kartice kalendara (Mreza ispod, tačka
          1) - za pogled "mesec" ovaj red više ne postoji (okvir nema ništa između zaglavlja i kartice). */}
      {pogled === "lista" ? (
        // Uskladi Kalendar sa okvirima, Lista/Godina runda (Li1/Li2) - Lista je sad JEDNA kartica (naslov
        // meseca + Danas/strelice, pa čipovi, pa grupe), ne čipovi-van-kartice + odvojena bela kutija kao
        // ranije. Strelice/Danas menjaju SAMO prikazani naziv meseca (Lista je nezavisna od "mesec" za
        // podatke - uvek kasni + narednih 60 dana, zadatak) - vizuelno dosledne Mesecu, bez nove logike.
        <div className={styles.kartica}>
          <div className={styles.navigacijaKartice}>
            {/* Tačka na kraju naziva meseca (zadatak, runda 2) - SAMO Lista (Li1/PhLi1 "Decembar 2026." -
                Mesec zadržava bez tačke, nazivIGodinaMeseca je deljena funkcija, ne menja se globalno). */}
            <span className={styles.nazivMesecaKartica}>{nazivIGodinaMeseca(godina, mesecIndeks)}.</span>
            <div className={styles.navigacijaKarticeDugmad}>
              <Link href={hrefMesec(danas.getFullYear(), danas.getMonth(), "lista")} className={styles.dugmeDanas}>
                Danas
              </Link>
              <Link
                href={hrefMesec(susedniMesec(godina, mesecIndeks, -1).godina, susedniMesec(godina, mesecIndeks, -1).mesecIndeks, "lista")}
                className={styles.krugDugmeKartica}
                aria-label="Prethodni mesec"
              >
                <IkonaChevronDesno size={18} className={styles.strelicaLeva} />
              </Link>
              <Link
                href={hrefMesec(susedniMesec(godina, mesecIndeks, 1).godina, susedniMesec(godina, mesecIndeks, 1).mesecIndeks, "lista")}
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
            stavke={[
              { kljuc: "svi", naziv: "Svi", aktivna: listaFilter === "svi", href: hrefListaFilter("svi") },
              { kljuc: "drzava", naziv: "Država", aktivna: listaFilter === "drzava", href: hrefListaFilter("drzava") },
              { kljuc: "fakture", naziv: "Fakture", aktivna: listaFilter === "fakture", href: hrefListaFilter("fakture") },
              { kljuc: "kasne", naziv: "Kasne", aktivna: listaFilter === "kasne", href: hrefListaFilter("kasne") },
            ]}
          />
          <ListaKartica stavke={stavkeListe} danas={danas} />
        </div>
      ) : pogled === "godina" ? (
        // Isto obrazloženje - Godina je sad JEDNA kartica (navigacija godine + mreža meseci), ne
        // navigacija-van-kartice + mreža bez ikakvog omota kao ranije. Legenda (bojene tačke + nazivi)
        // OSTAJE ispod kartice iako je okvir ne prikazuje - okvir ne objašnjava tačkice ni na koji drugi
        // način, uklanjanje bi oduzelo objašnjenje bez zamene (videti izveštaj, pitanje).
        podaciGodine && (
          <>
            <div className={`${styles.kartica} ${styles.karticaGodina}`}>
              <NavigacijaGodine godina={godinaPrikaza} danas={danas} />
              <MrezaGodine podaciGodine={podaciGodine} danas={danas} />
            </div>
            <Legenda />
          </>
        )
      ) : (
        <>
          <div className={styles.mesecRaspored}>
            <Mreza
              godina={godina}
              mesecIndeks={mesecIndeks}
              danas={danas}
              dogadjaji={podaci.dogadjajiMeseca}
              mesec={mesec}
              izabraniDanKljuc={izabraniDanKljuc}
            />
            <div className={styles.bocnaKolona}>
              {izabraniDan ? (
                <KarticaIzabranogDana datum={izabraniDan} dogadjaji={dogadjajiIzabranogDana} danas={danas} mesec={mesec} />
              ) : (
                <>
                  {podaci.dogadjajiMeseca.length === 0 ? (
                    <KarticaPrazno hrefDodaj={hrefOtvoriNoviDogadjaj(mesec, pogled, listaFilter)} prefiksId="desktop" />
                  ) : (
                    <>
                      <KarticaKasneFakture trenutnoKasneFakture={podaci.trenutnoKasneFakture} mesec={mesec} prefiksId="desktop" />
                      <KarticaSledeciRokovi dogadjaji={podaci.dogadjajiMeseca} danas={danas} />
                    </>
                  )}
                  {/* Uskladi Kalendar sa okvirima tačka 3 - UVEK prikazana (nezavisna od dogadjajiMeseca,
                      neophodno da bi "Dodaj" u potpunosti zamenio staro dugme "Podsetnici" u zaglavlju,
                      videti izveštaj). */}
                  <KarticaPodsetnici
                    hrefDodaj={hrefOtvoriPodsetnici(mesec, pogled, listaFilter)}
                    hrefNoviDogadjaj={hrefOtvoriNoviDogadjaj(mesec, pogled, listaFilter)}
                    prefiksId="desktop"
                  />
                </>
              )}
            </div>
          </div>
          {napomenaVikendPraznik && <NapomenaIskra tekst={napomenaVikendPraznik} />}
          <Legenda />
        </>
      )}
      {detaljDrzave && (
        <PanelDetalja
          naslov="Porez i doprinosi"
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`desktop-otvori-drzava-${izabraniDanKljuc}`}
          vrsta="drawer"
        >
          <DetaljPoreza detalj={detaljDrzave} vrsta="drawer" zatvoriHref={hrefZatvoriDetaljAktuelni} mesec={mesec} />
        </PanelDetalja>
      )}
      {detaljFakture && (
        <PanelDetalja
          naslov={detaljFakture.tip === "kasni" ? "Kasna faktura" : "Faktura"}
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`desktop-otvori-faktura-${detaljFakture.invoiceId}`}
          vrsta="drawer"
        >
          <DetaljFakture detalj={detaljFakture} vrsta="drawer" zatvoriHref={hrefZatvoriDetaljAktuelni} />
        </PanelDetalja>
      )}
      {podsetnici && (
        <PanelDetalja
          naslov="Podsetnici"
          zatvoriHref={hrefZatvoriPodsetniciAktuelni}
          trigerId="desktop-otvori-podsetnici"
          vrsta="drawer"
        >
          <PanelPodsetnici
            vrsta="drawer"
            zatvoriHref={hrefZatvoriPodsetniciAktuelni}
            pocetnoStanje={podsetnici}
          />
        </PanelDetalja>
      )}
      {detaljMog && (
        <PanelDetalja
          naslov="Izmeni događaj"
          zatvoriHref={hrefZatvoriDetaljAktuelni}
          trigerId={`desktop-otvori-moj-${detaljMog.id}-${izabraniDanKljuc}`}
          vrsta="drawer"
        >
          <PanelDogadjaj
            vrsta="drawer"
            rezim="izmeni"
            zatvoriHref={hrefZatvoriDetaljAktuelni}
            pogled={pogled}
            filter={listaFilter}
            podaci={detaljMog}
          />
        </PanelDetalja>
      )}
      {noviDogadjajOtvoren && (
        <PanelDetalja
          naslov="Dodaj događaj"
          zatvoriHref={hrefZatvoriNoviDogadjajAktuelni}
          trigerId="desktop-otvori-novi-dogadjaj"
          vrsta="drawer"
        >
          <PanelDogadjaj
            vrsta="drawer"
            rezim="dodaj"
            zatvoriHref={hrefZatvoriNoviDogadjajAktuelni}
            pogled={pogled}
            filter={listaFilter}
            podrazumevaniDatum={izabraniDan ?? danas}
          />
        </PanelDetalja>
      )}
    </div>
  );
}
