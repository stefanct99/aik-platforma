// Detalj "Porez i doprinosi" (ispravka 10f-2, Kl4 drawer / PhKl4 donji list) - sadržaj dele desktop i
// telefon (isti podaci, "vrsta" bira samo zaglavlje/podnožje - drawer ih ima, list nema, videti
// PanelDetalja.tsx). "Označi kao plaćeno" (Korak 10f-3) je sad PRAVA radnja (DugmeOznaciMesecPlacenim) -
// posle uspeha zatvara panel (zatvoriHref), isto kao ostala dugmad u ovom panelu.
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import dugmeStyles from "@/components/ui/Button.module.css";
import { KopirajPolje } from "@/components/ui/KopirajPolje";
import { IkonaX, IkonaKvacica } from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import { datumPun } from "@/lib/kalendar";
import { NAZIV_PRIMAOCA } from "@/lib/porez-ips-qr";
import { formatirajRacunPrimaoca } from "@/lib/racun-primaoca";
import type { DetaljDrzave } from "@/lib/kalendar-db";
import { DugmeOznaciMesecPlacenim } from "./DugmeOznaciMesecPlacenim";
import styles from "./DetaljPoreza.module.css";

// "Svrha" (red ispod) koristi NAZIV STAVKE direktno (porez-resenje.ts, već pun/opisan - "Porez na
// prihod od samostalne delatnosti") - ne generičko "Porez i doprinosi" iz primera u zadatku, koje bi
// bilo netačno za 3 od 4 stavke (videti izveštaj).
function GrupaStavke({ naziv, iznosPara, racun, poziv, qrDataUrl, qrMalo, vrsta }: {
  naziv: string;
  iznosPara: number;
  racun: string;
  poziv: string;
  qrDataUrl: string | null;
  qrMalo: boolean;
  vrsta: "drawer" | "sheet";
}) {
  const racunFormatiran = formatirajRacunPrimaoca(racun);
  // Ispravka: ikona kopiranja i u Primalac/Svrha (frejm), ne samo Račun/Poziv na broj. "Svrha" na telefonu
  // (vrsta==="sheet") NE sme da se seče tačkicama - ako je predugačka, labela "pada" u red iznad vrednosti
  // samog tog reda (flex-wrap na toj jednoj kombinaciji klasa, videti .redSvrha u CSS-u), ne na desktopu
  // (drawer ima dovoljno prostora, nije prijavljeno kao problem tamo).
  const svrhaRedKlasa = vrsta === "sheet" ? `${styles.red} ${styles.redSvrha}` : styles.red;
  const svrhaVrednostKlasa = vrsta === "sheet" ? `${styles.redVrednost} ${styles.redVrednostSvrha}` : styles.redVrednost;
  const svrhaTekstKlasa =
    vrsta === "sheet" ? `${styles.redVrednostTekst} ${styles.redVrednostTekstSvrha}` : styles.redVrednostTekst;
  return (
    <div className={styles.grupaStavke}>
      <span className={styles.nazivStavke}>
        {naziv} — {formatNovacPuno(iznosPara, "RSD")}
      </span>
      <div className={styles.red}>
        <span className={styles.redLabela}>Primalac</span>
        <span className={styles.redVrednost}>
          <span className={styles.redVrednostTekst}>{NAZIV_PRIMAOCA}</span>
          <KopirajPolje vrednost={NAZIV_PRIMAOCA} />
        </span>
      </div>
      <div className={styles.red}>
        <span className={styles.redLabela}>Račun</span>
        <span className={styles.redVrednost}>
          <span className={styles.redVrednostTekst}>{racunFormatiran}</span>
          <KopirajPolje vrednost={racunFormatiran} />
        </span>
      </div>
      <div className={styles.red}>
        <span className={styles.redLabela}>Poziv na broj</span>
        <span className={styles.redVrednost}>
          <span className={styles.redVrednostTekst}>{poziv}</span>
          <KopirajPolje vrednost={poziv} />
        </span>
      </div>
      <div className={svrhaRedKlasa}>
        <span className={styles.redLabela}>Svrha</span>
        <span className={svrhaVrednostKlasa}>
          <span className={svrhaTekstKlasa}>{naziv}</span>
          <KopirajPolje vrednost={naziv} />
        </span>
      </div>
      {qrDataUrl && (
        <div className={styles.karticaQr}>
          {/* eslint-disable-next-line @next/next/no-img-element -- slika već generisana na serveru (data URL), isto kao /porez/placanje. */}
          <img
            src={qrDataUrl}
            alt={`IPS QR kod za uplatu: ${naziv}`}
            className={`${styles.qrSlika} ${qrMalo ? styles.qrSlikaMala : ""}`}
          />
          <div className={styles.qrTekst}>
            <span className={styles.qrNaslov}>Plati preko mobilnog bankarstva</span>
            <span className={styles.qrOpis}>Skeniraj kod i uplatnica je popunjena.</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function DetaljPoreza({
  detalj,
  vrsta,
  zatvoriHref,
  mesec,
}: {
  detalj: DetaljDrzave;
  vrsta: "drawer" | "sheet";
  zatvoriHref: string;
  mesec: string;
}) {
  const stavkeSaPodacima = detalj.stavke.filter(
    (s): s is typeof s & { racun: string; poziv: string } => s.racun != null && s.poziv != null,
  );
  const jeTrajniNalog = detalj.nacinPlacanja === "trajni_nalog";
  // Dugme "Označi kao plaćeno" se NE prikazuje za trajni nalog (10f-2) NI za mesec koji je VEĆ u celosti
  // plaćen (10f-3, zadatak) - ovaj drugi slučaj je u praksi dostupan samo preko direktnog/ranije
  // otvorenog URL-a (mesec koji je potpuno plaćen više NE pravi "drzava" događaj, pa nema klika kroz
  // normalnu navigaciju koji bi ponovo otvorio ovaj panel - videti izveštaj).
  const prikaziDugme = !jeTrajniNalog && !detalj.placeno;

  return (
    <>
      {vrsta === "drawer" && (
        <div className={styles.zaglavlje}>
          <h2 className={styles.naslov}>Porez i doprinosi</h2>
          <Link href={zatvoriHref} className={styles.dugmeX} aria-label="Zatvori">
            <IkonaX size={18} />
          </Link>
        </div>
      )}
      <div className={vrsta === "drawer" ? styles.telo : `${styles.telo} ${styles.teloList}`}>
        <div className={styles.gornjiRed}>
          <div className={styles.gornjiOznakaRed}>
            <span className={`${styles.sitanTekst} ${styles.oznakaLabela}`}>
              Porez i doprinosi za {detalj.mesecUslugeNaziv}
            </span>
            {detalj.placeno ? (
              // Stil IDENTIČAN pilula "Plaćeno" sa /porez/placanje (--color-icon-chip-bg/-ink, zadatak:
              // "u istom stilu kao u /porez") - obična <span>, ne <Badge> (Badge dodaje tačku ispred
              // teksta preko ::before, koje /porez pilula nema - isti princip kao .znackaKasni u
              // DetaljFakture.tsx, bespoke klasa kad se tokeni/oblik ne poklapaju sa generičkim Badge-om).
              <span className={`${styles.znackaNowrap} ${styles.znackaPlaceno}`}>
                <IkonaKvacica size={12} />
                Plaćeno
              </span>
            ) : (
              <Badge varijanta="upozorenje" className={styles.znackaNowrap}>
                Čeka plaćanje
              </Badge>
            )}
          </div>
          <span className={styles.iznosVeliki}>{formatNovacPuno(detalj.ukupnoPara, "RSD")}</span>
          <span className={styles.sitanTekst}>Rok {datumPun(detalj.rok)}</span>
        </div>
        <hr className={styles.linija} />
        {jeTrajniNalog ? (
          <span className={styles.sitanTekst}>
            Ovaj mesec se plaća trajnim nalogom u banci — nema potrebe za ručnom uplatom ni QR kodom.
          </span>
        ) : stavkeSaPodacima.length === 0 ? (
          <span className={styles.sitanTekst}>
            Nema unetih podataka o računu/pozivu na broj.{" "}
            <Link href="/porez/unos">Unesi ih na /porez/unos</Link>.
          </span>
        ) : (
          stavkeSaPodacima.map((s) => (
            <GrupaStavke
              key={s.vrsta}
              naziv={s.naziv}
              iznosPara={s.iznosPara}
              racun={s.racun}
              poziv={s.poziv}
              qrDataUrl={s.qrDataUrl}
              qrMalo={vrsta === "sheet"}
              vrsta={vrsta}
            />
          ))
        )}
        {vrsta === "sheet" && prikaziDugme && (
          <DugmeOznaciMesecPlacenim
            mesec={mesec}
            mesecUslugeNaziv={detalj.mesecUslugeNaziv}
            iznosPara={detalj.ukupnoPara}
            prikaz="telefon"
            className={styles.dugmePunaSirina}
            zatvoriHref={zatvoriHref}
          />
        )}
      </div>
      {vrsta === "drawer" && (
        <div className={styles.podnozje}>
          <Link href={zatvoriHref} className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}>
            Zatvori
          </Link>
          {prikaziDugme && (
            <DugmeOznaciMesecPlacenim
              mesec={mesec}
              mesecUslugeNaziv={detalj.mesecUslugeNaziv}
              iznosPara={detalj.ukupnoPara}
              prikaz="desktop"
              zatvoriHref={zatvoriHref}
            />
          )}
        </div>
      )}
    </>
  );
}
