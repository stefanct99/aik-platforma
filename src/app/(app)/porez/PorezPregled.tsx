// Glavni ekran "Porez i rokovi" (Korak 10b-2, frejm PorH desktop / PhPorH telefon) - čisto prikazna
// komponenta (nema sopstvenog stanja, zato bez "use client" - cela stranica ostaje server-rendered).
// Sva dugmad (uključujući "Plati", od Koraka 10c-2) samo NAVIGIRAJU, zato su Next.js <Link> sa klasama iz
// Button.module.css (ne sâm <Button>, koji ne ume da bude link) - vizuelno identično pravom dugmetu, bez
// potrebe za klijentskom komponentom.
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { StatusZnacka } from "@/components/fakture/StatusZnacka";
import { IkonaFajl, IkonaKvacica, IkonaUpload } from "@/components/ui/icons";
import { formatDatumDugiGenitiv } from "@/lib/datum";
import { formatNovacPuno } from "@/lib/money";
import { jeRokProsao, MESECI_SR, tekstKasnjenjaRoka } from "@/lib/porez-rokovi";
import type { PoreskiPregled } from "@/lib/porez-pregled-db";
import { ObavestenjeMejl } from "./ObavestenjeMejl";
import styles from "./PorezPregled.module.css";

function dugmeLinkKlase(varijanta: "primarno" | "sekundarno" | "tiho"): string {
  // Button.module.css klase su pisane za <button> (nema podvlačenja po podrazumevanom ponašanju
  // pregledača) - ovde idu na <a> (next/link), zato .dugmeLink dodaje "text-decoration:none" lokalno.
  return `${dugmeStyles.dugme} ${dugmeStyles[varijanta]} ${styles.dugmeLink}`;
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
              ručni unos je sad SPOREDAN link UNUTAR tog ekrana, ne primarni ulaz). "Dodaj novo rešenje"
              niže (kad rešenje već postoji) NAMERNO ostaje na /porez/unos - nijedan frejm ne pokazuje da
              i taj put treba da vodi na upload (videti izveštaj). */}
          <Link href="/porez/dodaj-resenje" className={dugmeLinkKlase("primarno")}>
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
  // Korak 10b-3: pilula se menja u "Kasni" (isti stil kao lista faktura, StatusZnacka) kad rok prođe - do
  // sâmog dana roka (uključujući ga) ostaje "Treba platiti". Pozadina/obrub kartice, napomena o roku i
  // dugme "Plati" (onemogućeno) se NE menjaju - samo pilula.
  const kasni = jeRokProsao(danas, sledeca.rok);
  // Trajni nalog (Korak 10d-1, frejm PorH) - kad je potvrđen (tab "Trajni nalog u banci"), "Treba
  // platiti"/"Kasni" i dugme "Plati" se zamenjuju pilulom "Automatski iz banke"; nema frejma za OVO
  // konkretno stanje kartice (PorH ga ne crta), pilula zato preuzima isti vizuelni recept kao postojeća
  // "Plaćeno" pilula u PlacanjeMeseca.module.css (--color-icon-chip-bg/ink, ista "uspešno/gotovo" boja).
  const automatskoPlacanje = pregled.nacinPlacanja === "trajni_nalog";

  return (
    <div className={styles.sadrzaj}>
      {prikaziMejlObavestenje && <ObavestenjeMejl />}
      {/* .red1/.red2 su "display:contents" na telefonu (CSS) - redosled kartica tamo prati isključivo
          "order" na svakoj kartici (sledecaUplata/mesecneObaveze/resenje/rokovi), ne mesto u ovom stablu
          (koje prati DESKTOP parove iz frejma PorH: red1 = Sledeća uplata + Rešenje, red2 = Mesečne
          obaveze + Rokovi). */}
      <div className={styles.red1}>
        <div className={`${styles.kartica} ${styles.sledecaUplata}`}>
          <div className={styles.karticaZaglavlje}>
            <span className={styles.karticaNaslov}>Sledeća uplata</span>
            {/* "Trajni nalozi" (desktop, frejm PorH) - ne postoji još ruta za taj ekran (dolazi kasnije),
                zato ostaje neinteraktivan tekst, ne izmišljena ruta - isti princip kao "Kako do rešenja"
                u UnosIznosaForma.tsx. Na telefonu frejm PhPorH ovaj link uopšte nema (CSS ispod). */}
            <span className={`${styles.link} ${styles.trajniNalozi}`}>Trajni nalozi</span>
          </div>
          <div className={styles.dospece}>
            <div className={styles.dospeceGornjiRed}>
              <DatumPlocica datum={sledeca.rok} dospeva />
              <div className={styles.dospeceSredina}>
                <span className={styles.dospeceNaziv}>Akontacija za {sledeca.nazivMesecaUsluge}</span>
                <span className={styles.dospeceIznosRed}>
                  {formatNovacPuno(sledeca.ukupno, "RSD")}
                  {automatskoPlacanje ? (
                    <span className={styles.pilulaAutomatski}>
                      <IkonaKvacica size={12} />
                      Automatski iz banke
                    </span>
                  ) : kasni ? (
                    <StatusZnacka status="kasni" tekst="Kasni" />
                  ) : (
                    <span className={styles.pilulaTrebaPlatiti}>Treba platiti</span>
                  )}
                </span>
              </div>
            </div>
            {/* Korak 10c-2: "Plati" sad vodi na ekran plaćanja za taj mesec (ranije uvek onemogućeno).
                Korak 10d-1: dugme nestaje kad je trajni nalog potvrđen (frejm PorH) - nema šta da se
                plati ručno, podaci su i dalje dostupni na tabu "Trajni nalog u banci" ekrana plaćanja. */}
            {!automatskoPlacanje && (
              <Link
                href={`/porez/placanje/${sledeca.kljucMeseca}`}
                className={`${dugmeLinkKlase("primarno")} ${styles.dugmePlati}`}
              >
                Plati
              </Link>
            )}
          </div>
          {napomenaRoka && <span className={styles.napomenaRoka}>{napomenaRoka}</span>}
        </div>

        <div className={`${styles.kartica} ${styles.resenje}`}>
          <div className={styles.karticaZaglavlje}>
            <span className={styles.karticaNaslov}>Rešenje</span>
          </div>
          {/* Korak 10e-8: po jedan red za SVAKI potvrđen dokument (originalni fajl je sačuvan, "Pogledaj"
              ga otvara u novom tabu) - redosled porez pa doprinosi (porez-pregled-db.ts, rangVrste). Bez
              potvrđenih dokumenata (ručni unos ili stara čuvanja kojima je fajl već obrisan pre ovog
              koraka) ostaje JEDAN red kao do sada (fileName/dodatoDatum sa TaxDecision), BEZ "Pogledaj"
              koji ne radi - taj mrtav <span> je ovde uklonjen, zadatak tačka 3. */}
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
          <span className={styles.napomenaRoka}>
            Iznosi važe do novog rešenja, koje stiže u januaru.
          </span>
          <div className={styles.dugmad}>
            <Link href="/porez/unos" className={dugmeLinkKlase("sekundarno")}>
              <span className={styles.dodajNovoPuniTekst}>Dodaj novo rešenje</span>
              <span className={styles.dodajNovoKratakTekst}>Dodaj novo</span>
            </Link>
          </div>
        </div>
      </div>

      <div className={styles.red2}>
        <div className={`${styles.kartica} ${styles.mesecneObaveze}`}>
          <div className={styles.karticaZaglavljeMobilno}>
            <span className={styles.karticaNaslov}>Mesečne obaveze</span>
            <span className={styles.godinaPilula}>Iz rešenja za {pregled.godina}.</span>
          </div>
          <div>
            {pregled.stavke.map((s) => (
              <div key={s.vrsta} className={styles.obavezaRed}>
                <span title={s.naziv}>{s.naziv}</span>
                <span>{formatNovacPuno(s.iznosMesecno, "RSD")}</span>
              </div>
            ))}
          </div>
          <div className={styles.ukupnoKartica}>
            <span className={styles.ukupnoLabela}>Ukupno mesečno</span>
            <span className={styles.ukupnoIznos}>{formatNovacPuno(pregled.ukupnoMesecno, "RSD")}</span>
          </div>
        </div>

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
    </div>
  );
}
