// Glavni ekran "Porez i rokovi" (Korak 10b-2 pa "uskladi sa okvirima", frejm Prz1/Prz2 desktop,
// PhPrz1/PhPrz2 telefon) - čisto prikazna komponenta (nema sopstvenog stanja, zato bez "use client" - cela
// stranica ostaje server-rendered). Sva dugmad (uključujući "Plati") samo NAVIGIRAJU, zato su Next.js
// <Link> sa klasama iz Button.module.css (ne sâm <Button>, koji ne ume da bude link).
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { StatusZnacka } from "@/components/fakture/StatusZnacka";
import { IkonaFajl, IkonaPorez, IkonaUpload } from "@/components/ui/icons";
import { formatDatumDugiGenitiv } from "@/lib/datum";
import { formatNovacPuno } from "@/lib/money";
import { jeRokProsao, MESECI_SR, tekstKasnjenjaRoka } from "@/lib/porez-rokovi";
import type { PoreskiPregled, StavkaPregleda } from "@/lib/porez-pregled-db";
import { ObavestenjeMejl } from "./ObavestenjeMejl";
import styles from "./PorezPregled.module.css";

// Kraći prikazni nazivi (zadatak tačka 3, frejm Prz1/Prz2) - SAMO za ovu karticu, ne menja
// STAVKE_RESENJA.naziv (koji i dalje koriste /porez/unos i ekran plaćanja - duži, formalniji nazivi su
// tamo namerni, van obima ovog zadatka).
const NAZIV_KRATAK: Record<string, string> = {
  porez: "Porez na prihod",
  pio: "PIO doprinos",
  zdravstveno: "Zdravstveno osiguranje",
  nezaposlenost: "Osiguranje za slučaj nezaposlenosti",
};

function dugmeLinkKlase(varijanta: "sekundarno" | "akcent"): string {
  // Button.module.css klase su pisane za <button> (nema podvlačenja po podrazumevanom ponašanju
  // pregledača) - ovde idu na <a> (next/link), zato .dugmeLink dodaje "text-decoration:none" lokalno.
  return `${dugmeStyles.dugme} ${dugmeStyles[varijanta]} ${styles.dugmeLink}`;
}

// "DD.MM.GGGG." sa LOKALNIM delovima datuma (getMonth/getDate), ne formatDatumSrpski (ta čita
// getUTCDate/getUTCMonth - ispravno za datume iz <input type="date">, ali rokPoreza() pravi Date u
// LOKALNOM vremenu (new Date(godina, mesec-1, 15)) - UTC čitanje bi u CET+ zonama vratilo 14. umesto 15.,
// isti princip kao DatumPlocica ispod, koja već koristi lokalne delove za isti "rok").
function formatRokDatum(datum: Date): string {
  const dan = String(datum.getDate()).padStart(2, "0");
  const mesec = String(datum.getMonth() + 1).padStart(2, "0");
  return `${dan}.${mesec}.${datum.getFullYear()}.`;
}

function DatumPlocica({ datum, dospeva }: { datum: Date; dospeva?: boolean }) {
  const mesec = MESECI_SR[datum.getMonth()].slice(0, 3).toUpperCase();
  return (
    <span className={styles.datumPlocica}>
      <span className={`${styles.datumMesec} ${dospeva ? styles.datumMesecDospeva : ""}`}>{mesec}</span>
      <span className={styles.datumDan}>{datum.getDate()}</span>
    </span>
  );
}

// Značka "Plaćeno"/"Čeka plaćanje" po obavezi (zadatak tačka 3) - boje potvrđene direktno iz frejma
// Prz1/Prz2 raw HTML (svetla/tamna), "Plaćeno" nema token koji piksel-tačno pogađa (videti izveštaj), zato
// literalni heksovi kao i ostatak ove datoteke; "Čeka plaćanje" se POKLAPA sa postojećim
// --color-badge-warning-*, zato taj token (ne duplirano).
function ZnackaObaveze({ placeno }: { placeno: boolean }) {
  if (placeno) return <span className={styles.znackaPlaceno}>Plaćeno</span>;
  return <span className={styles.znackaCekaPlacanje}>Čeka plaćanje</span>;
}

function RedObaveze({ stavka }: { stavka: StavkaPregleda & { rok: Date } }) {
  const naziv = NAZIV_KRATAK[stavka.vrsta] ?? stavka.naziv;
  return (
    <div className={styles.obavezaRed}>
      <span className={styles.obavezaIkona}>
        <IkonaPorez size={20} />
      </span>
      {/* .obavezaLevo/.obavezaDesno su "display:contents" na desktopu (Prz1/Prz2 frejm - naziv,
          učestalost, iznos i značka su 4 ravnopravne kolone fiksne širine) i prave dve-kolone na
          telefonu (PhPrz1/PhPrz2 - naziv+učestalost levo, iznos+značka desno, svaka svoja stubačna
          grupa). Omotač postoji samo zbog ovog grupisanja na telefonu, ne menja desktop raspored. */}
      <span className={styles.obavezaLevo}>
        <span className={styles.obavezaNaziv} title={naziv}>
          {naziv}
        </span>
        <span className={styles.obavezaUcestalost}>Mesečno, {stavka.rok.getDate()}. u mesecu</span>
      </span>
      <span className={styles.obavezaDesno}>
        <span className={styles.obavezaIznos}>{formatNovacPuno(stavka.iznosMesecno, "RSD")}</span>
        <span className={styles.obavezaZnackaOmot}>
          <ZnackaObaveze placeno={stavka.placeno} />
        </span>
      </span>
    </div>
  );
}

export function PorezPregled({
  pregled,
  danas,
  prikaziMejlObavestenje,
}: {
  pregled: PoreskiPregled;
  danas: Date;
  // Korak 10e-10: nezavisno od "pregled" (koji je null bez TaxDecision za tekuću godinu) - mejl upload
  // koji čeka potvrdu može postojati i bez ijednog potvrđenog rešenja.
  prikaziMejlObavestenje: boolean;
}) {
  if (!pregled) {
    return (
      <div className={styles.sadrzaj}>
        {prikaziMejlObavestenje && <ObavestenjeMejl />}
        <div className={styles.praznoKartica}>
          <div className={styles.praznoRed}>
            <span className={styles.praznoIkona}>
              <IkonaFajl size={24} />
            </span>
            <div className={styles.praznoTekst}>
              <span className={styles.praznoNaslov}>Dodaj rešenje Poreske uprave</span>
              <span className={styles.praznoOpis}>Bez rešenja ne mogu da računam iznose ni rokove.</span>
            </div>
          </div>
          {/* Korak 10e-1: ulaz u tok uploada rešenja (spec 6.2 korak 1 - "Dodaj rešenje" vodi na upload,
              ručni unos je sad SPOREDAN link UNUTAR tog ekrana, ne primarni ulaz). Dugme "Dodaj rešenje" u
              zaglavlju stranice (page.tsx) NAMERNO se ne prikazuje u ovom (praznom) stanju - ono vodi na
              /porez/unos (isti tok kao "Dodaj novo rešenje" u kartici Rešenje ispod, koja ovde ne
              postoji), dok OVO dugme vodi na upload - dva različita toka sa istim imenom bi zbunila. */}
          <Link href="/porez/dodaj-resenje" className={dugmeLinkKlase("akcent")}>
            <IkonaUpload size={18} />
            Dodaj rešenje
          </Link>
        </div>
      </div>
    );
  }

  const [sledeca, ...rokoviOstalo] = pregled.sledeceUplate;
  const rokoviLista = [sledeca, ...rokoviOstalo];
  const napomenaRoka = tekstKasnjenjaRoka(sledeca.rok);
  // Korak 10b-3 (ispravka "uskladi sa okvirima"): frejm Prz1/Prz2 prikazuje "Rok {datum} · {status}" kao
  // OBIČAN tekst (bez pilule) - logika "Kasni"/"Treba platiti"/"Automatski iz banke" OSTAJE nepromenjena
  // (zadatak tačka 4 - status "Kasni" se ne briše, samo gubi svoj raniji pilula-stil U OVOM redu da bi
  // pratio frejm). automatskoPlacanje ima PRIORITET nad kasni (isti redosled kao ranije - Korak 10d-1: kad
  // je trajni nalog potvrđen, pilula je UVEK "Automatski iz banke", bez obzira da li je rok tog meseca već
  // prošao).
  const automatskoPlacanje = pregled.nacinPlacanja === "trajni_nalog";
  const kasni = !automatskoPlacanje && jeRokProsao(danas, sledeca.rok);

  return (
    <div className={styles.sadrzaj}>
      {prikaziMejlObavestenje && <ObavestenjeMejl />}
      <div className={styles.red1}>
        <div className={`${styles.kartica} ${styles.sledecaUplata}`}>
          <span className={styles.sledecaNaslov}>Sledeća uplata</span>
          <span className={styles.sledecaIznos}>{formatNovacPuno(sledeca.preostalo, "RSD")}</span>
          {/* "Akontacija za {mesec}" (postojeći podatak, frejm ga ne pokazuje ali ne narušava raspored
              kartice - zadatak tačka 4 princip) - koje service-mesec ova uplata pokriva. */}
          <span className={styles.sledecaRok}>Akontacija za {sledeca.nazivMesecaUsluge}</span>
          {/* "Kasni" (zadatak tačka 4) ostaje značka iz liste faktura kad je rok prošao - frejm ne crta to
              stanje, zato zadržava raniji vizuelni recept (StatusZnacka) umesto običnog teksta iznad. */}
          {kasni ? (
            <span className={styles.sledecaRok}>
              Rok {formatRokDatum(sledeca.rok)} · <StatusZnacka status="kasni" tekst="Kasni" />
            </span>
          ) : (
            <span className={styles.sledecaRok}>
              Rok {formatRokDatum(sledeca.rok)} · {automatskoPlacanje ? "Automatski iz banke" : "Treba platiti"}
            </span>
          )}
          {napomenaRoka && <span className={styles.sledecaRok}>{napomenaRoka}</span>}
          {/* Korak 10c-2: "Plati" vodi na ekran plaćanja za taj mesec. Korak 10d-1: dugme nestaje kad je
              trajni nalog potvrđen (frejm ga ne crta za to stanje - nema šta da se plati ručno, podaci su
              i dalje dostupni na tabu "Trajni nalog u banci" ekrana plaćanja). */}
          {!automatskoPlacanje && (
            <div className={styles.dugmePlatiRed}>
              <Link
                href={`/porez/placanje/${sledeca.kljucMeseca}`}
                className={`${dugmeLinkKlase("akcent")} ${styles.dugmePlati}`}
              >
                Plati
              </Link>
            </div>
          )}
        </div>

        <div className={`${styles.kartica} ${styles.resenje}`}>
          <div className={styles.karticaZaglavlje}>
            <span className={styles.karticaNaslov}>Rešenje</span>
          </div>
          {/* Korak 10e-8: po jedan red za SVAKI potvrđen dokument (originalni fajl je sačuvan, "Pogledaj"
              ga otvara u novom tabu) - redosled porez pa doprinosi (porez-pregled-db.ts, rangVrste). Bez
              potvrđenih dokumenata (ručni unos ili stara čuvanja kojima je fajl već obrisan pre ovog
              koraka) ostaje JEDAN red kao do sada, BEZ "Pogledaj" koji ne radi. */}
          {pregled.dokumenti.length > 0 ? (
            pregled.dokumenti.map((dokument) => (
              <div key={dokument.id} className={styles.fajlRed}>
                <span className={styles.fajlIkona}>
                  <IkonaFajl size={22} />
                </span>
                <div className={styles.fajlTekst}>
                  <span className={styles.fajlNaziv}>{dokument.fileName}</span>
                  <span className={styles.fajlPomoc}>Dodato {formatDatumDugiGenitiv(dokument.dodato)}.</span>
                </div>
                {/* "Pogledaj" ostaje dostupno na SVIM širinama (uključujući telefon) - frejm PhPrz1/PhPrz2
                    ga ne crta (samo "Dodaj novo rešenje"), ali uklanjanje bi oduzelo postojeću
                    funkcionalnost (pregled već otpremljenog fajla) koju zadatak ne traži da se ukloni -
                    izveštaj navodi ovo odstupanje. */}
                <a
                  href={`/api/porez/dokumenti/${dokument.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${dugmeLinkKlase("sekundarno")} ${styles.dugmePogledajRed}`}
                >
                  Pogledaj
                </a>
              </div>
            ))
          ) : (
            <div className={styles.fajlRed}>
              <span className={styles.fajlIkona}>
                <IkonaFajl size={22} />
              </span>
              <div className={styles.fajlTekst}>
                <span className={styles.fajlNaziv}>{pregled.fileName ?? "Uneto ručno"}</span>
                <span className={styles.fajlPomoc}>
                  {pregled.fileName
                    ? `Dodato ${formatDatumDugiGenitiv(pregled.dodatoDatum)}.`
                    : "Uneto ručno."}
                </span>
              </div>
            </div>
          )}
          <span className={styles.napomenaRoka}>Iznosi važe do novog rešenja, koje stiže u januaru.</span>
          <div className={styles.dugmad}>
            <Link href="/porez/unos" className={dugmeLinkKlase("sekundarno")}>
              <span className={styles.dodajNovoPuniTekst}>Dodaj novo rešenje</span>
              <span className={styles.dodajNovoKratakTekst}>Dodaj novo</span>
            </Link>
          </div>
        </div>
      </div>

      <div className={`${styles.kartica} ${styles.mesecneObaveze}`}>
        <div className={styles.mesecneObavezeZaglavlje}>
          <span className={styles.karticaNaslov}>Mesečne obaveze</span>
          <Link href="/kalendar" className={`${dugmeLinkKlase("sekundarno")} ${styles.dugmeKalendar}`}>
            Kalendar
          </Link>
        </div>
        <div>
          {pregled.stavke.map((s) => (
            <RedObaveze key={s.vrsta} stavka={{ ...s, rok: sledeca.rok }} />
          ))}
        </div>
        <div className={styles.ukupnoRed}>
          <span className={styles.ukupnoLabela}>Ukupno mesečno</span>
          <span className={styles.ukupnoIznos}>{formatNovacPuno(pregled.ukupnoMesecno, "RSD")}</span>
        </div>
      </div>

      {/* Kartica "Rokovi" (zadatak tačka 4) - nije u okvirima Prz1/Prz2/PhPrz1/PhPrz2 (frejm na tom mestu
          ima "Kako se podešava", koja po zadatku ne ide u kod), zato ostaje ISPOD kartice "Mesečne
          obaveze" (ne pored nje - u okvirima nema druge kartice tog para), nepromenjen sadržaj/logika. */}
      <div className={`${styles.kartica} ${styles.rokovi}`}>
        <div className={styles.karticaZaglavlje}>
          <span className={styles.karticaNaslov}>Rokovi</span>
          <Link href="/kalendar" className={styles.link}>
            Kalendar
          </Link>
        </div>
        <div>
          {rokoviLista.map((r, i) => (
            <div key={r.kljucMeseca} className={styles.rokRed}>
              <DatumPlocica datum={r.rok} dospeva={i === 0} />
              <div className={styles.rokSredina}>
                <span className={styles.rokNaziv}>Akontacija za {r.nazivMesecaUsluge}</span>
                <span className={styles.rokIznos}>{formatNovacPuno(r.ukupno, "RSD")}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
