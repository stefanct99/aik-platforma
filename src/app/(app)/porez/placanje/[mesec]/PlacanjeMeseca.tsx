// Plaćanje za mesec (Korak 10c-2/10c-3/10d-1, frejm Pay1-Pay3/PhPay1-PhPay3) - šifra plaćanja je deo
// payload-a (porez-ips-qr.ts), ne prikazuje se posebno na ekranu. "use client": tabovi, kopiranje u
// clipboard, preuzimanje QR slike, označi/poništi plaćeno i potvrda trajnog naloga su svi interaktivni
// (isti "router.refresh() posle server akcije" obrazac kao PrihodPanel.tsx/DodajPrihodPanel.tsx). Desktop/
// telefon razlike (kraći tekst taba, dugme "Označi kao plaćeno" koje na telefonu uopšte ne postoji, dugme
// "Sačuvaj QR" koje postoji SAMO na telefonu, kraći tekstovi na tabu "Trajni nalog") su SAMO CSS
// (display:none na odgovarajućoj širini) - NE JS/matchMedia, isti obrazac kao PorezPregled.module.css
// (.dodajNovoPuniTekst/.dodajNovoKratakTekst) - izbegava bljesak pri hidraciji (server bi morao da pogodi
// širinu unapred).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Mrvice } from "@/components/ui/Mrvice";
import {
  IkonaKopiraj,
  IkonaKvacica,
  IkonaPreuzmi,
  IkonaSparkle,
} from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import { NAZIV_PRIMAOCA } from "@/lib/porez-ips-qr";
import { tekstKasnjenjaRoka } from "@/lib/porez-rokovi";
import { formatirajRacunPrimaoca } from "@/lib/racun-primaoca";
import type { PodaciPlacanja, StavkaPlacanja } from "@/lib/porez-placanje-db";
import {
  oznaciStavkuPlacenomAction,
  ponistiStavkuPlacenuAction,
  postaviTrajniNalogAction,
} from "./actions";
import styles from "./PlacanjeMeseca.module.css";

// Preuzimanje PNG-a iz data URL-a (nema zaseban fajl na serveru da se fetch-uje - slika je već u celosti
// u memoriji) - isti princip kao IzveziDialog.tsx (privremeni <a download>, klik, ukloni), samo bez fetch-a.
function sacuvajQrSliku(qrDataUrl: string, vrsta: string, mesec: string) {
  const link = document.createElement("a");
  link.href = qrDataUrl;
  link.download = `ips-qr-${vrsta}-${mesec}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function KopirajDugme({ racun, poziv }: { racun: string; poziv: string }) {
  const [kopirano, setKopirano] = useState(false);
  function kopiraj() {
    const tekst = `Račun primaoca: ${formatirajRacunPrimaoca(racun)}\nPoziv na broj: ${poziv}`;
    navigator.clipboard
      .writeText(tekst)
      .then(() => {
        setKopirano(true);
        setTimeout(() => setKopirano(false), 1800);
      })
      .catch(() => {});
  }
  return (
    <Button type="button" varijanta="sekundarno" onClick={kopiraj}>
      {kopirano ? <IkonaKvacica size={16} /> : <IkonaKopiraj size={16} />}
      <span className={styles.tekstPuno}>{kopirano ? "Kopirano" : "Kopiraj podatke"}</span>
      <span className={styles.tekstKratko}>{kopirano ? "Kopirano" : "Kopiraj"}</span>
    </Button>
  );
}

function KarticaStavke({ stavka, mesec }: { stavka: StavkaPlacanja; mesec: string }) {
  const router = useRouter();
  const [uToku, setUToku] = useState(false);
  const imaPodatke = stavka.racun != null && stavka.poziv != null;

  async function promeniStatus() {
    setUToku(true);
    if (stavka.placeno) {
      await ponistiStavkuPlacenuAction(stavka.obligationId, mesec);
    } else {
      await oznaciStavkuPlacenomAction(stavka.obligationId, mesec);
    }
    router.refresh();
    setUToku(false);
  }

  const pilula = stavka.placeno ? (
    <>
      <IkonaKvacica size={12} />
      Plaćeno
    </>
  ) : (
    "Neplaćeno"
  );

  return (
    <div className={styles.kartica}>
      <div className={styles.karticaZaglavlje}>
        <span className={styles.karticaNaziv}>{stavka.naziv}</span>
        {/* Pilula je UVEK pravo dugme (dodirljivo/tastatura), ne samo na telefonu - frejm je na
            desktopu crta kao običan tekst, ali ništa ne sprečava da i tamo bude klikabilna (zadatak traži
            da ta funkcija postoji SVUDA, telefon je samo mesto gde je ONA JEDINA kontrola za to). */}
        <button
          type="button"
          className={`${stavka.placeno ? styles.pilulaPlaceno : styles.pilulaNeplaceno} ${styles.pilulaDodirljiva}`}
          onClick={promeniStatus}
          disabled={uToku}
          aria-label={stavka.placeno ? "Poništi plaćeno" : "Označi kao plaćeno"}
        >
          {pilula}
        </button>
      </div>
      <div className={styles.redDetalja}>
        <span
          className={
            stavka.qrDataUrl ? `${styles.qrMesto} ${styles.qrMestoSlika}` : styles.qrMesto
          }
        >
          {stavka.qrDataUrl ? (
            // Data URL (slika već generisana na serveru) - next/image ne donosi ništa ovde (nema šta
            // dodatno da optimizuje/učita sa mreže).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={stavka.qrDataUrl}
              alt={`IPS QR kod za uplatu: ${stavka.naziv}`}
              className={styles.qrSlika}
            />
          ) : (
            <Badge varijanta="info">Dolazi uskoro</Badge>
          )}
        </span>
        <div className={styles.detalji}>
          <span className={styles.detaljRed}>
            <span className={styles.detaljLabela}>Iznos</span>
            <span className={styles.detaljVrednost}>{formatNovacPuno(stavka.iznos, "RSD")}</span>
          </span>
          {imaPodatke ? (
            <>
              <span className={styles.detaljRed}>
                <span className={styles.detaljLabela}>Račun primaoca</span>
                <span className={styles.detaljVrednost}>
                  {formatirajRacunPrimaoca(stavka.racun!)}
                </span>
              </span>
              <span className={styles.detaljRed}>
                <span className={styles.detaljLabela}>Poziv na broj</span>
                <span className={styles.detaljVrednost}>{stavka.poziv}</span>
              </span>
            </>
          ) : (
            <Link href="/porez/unos" className={styles.dodajPodatke}>
              Dodaj podatke
            </Link>
          )}
        </div>
      </div>
      <div className={styles.dugmad}>
        {imaPodatke && <KopirajDugme racun={stavka.racun!} poziv={stavka.poziv!} />}
        {/* "Sačuvaj QR" - SAMO na telefonu (frejm PhPay1/PhPay2, zadatak Korak 10c-3), samo kad postoji
            prava QR slika za ovu stavku (nema šta da se preuzme kad nedostaju račun/poziv). */}
        {stavka.qrDataUrl && (
          <Button
            type="button"
            varijanta="sekundarno"
            onClick={() => sacuvajQrSliku(stavka.qrDataUrl!, stavka.vrsta, mesec)}
            className={styles.dugmeSacuvajQr}
          >
            <IkonaPreuzmi size={16} />
            Sačuvaj QR
          </Button>
        )}
        {/* "Označi kao plaćeno"/"Poništi" - frejm PhPay1/PhPay2 nema ovo dugme na telefonu uopšte (CSS
            ispod sakriva .dugmeOznaciPlaceno do 767px) - na telefonu je pilula iznad jedina kontrola. */}
        <Button
          type="button"
          varijanta="tiho"
          onClick={promeniStatus}
          disabled={uToku}
          className={styles.dugmeOznaciPlaceno}
        >
          {stavka.placeno ? "Poništi" : "Označi kao plaćeno"}
        </Button>
      </div>
    </div>
  );
}

// "Trajni nalog u banci" (Korak 10d-1, frejm Pay3/PhPay3) - dugme kopiraj PO POLJU (ne kombinovano kao
// KopirajDugme iznad): kopira TAČNO tu jednu vrednost, prikazanu kao na ekranu (formatiran račun, poziv
// kako je sačuvan). Povratna informacija je inline kvačica na dugmetu (isti obrazac kao KopirajDugme),
// zadatak eksplicitno traži da NE uvodim toast mehanizam (frejm/prototip koristi toast, kog aplikacija
// nema).
function KopirajPolje({ vrednost }: { vrednost: string }) {
  const [kopirano, setKopirano] = useState(false);
  function kopiraj() {
    navigator.clipboard
      .writeText(vrednost)
      .then(() => {
        setKopirano(true);
        setTimeout(() => setKopirano(false), 1800);
      })
      .catch(() => {});
  }
  return (
    <button
      type="button"
      className={styles.kopirajPolje}
      onClick={kopiraj}
      aria-label={kopirano ? "Kopirano" : "Kopiraj"}
    >
      {kopirano ? <IkonaKvacica size={16} /> : <IkonaKopiraj size={16} />}
    </button>
  );
}

// Red "Račun primaoca"/"Poziv na broj" sa sopstvenim dugmetom kopiraj - frejm Pay3 nema statusnu pilulu
// ni "Označi kao plaćeno" po stavci (to ostaje isključivo na tabu "Skeniraj QR kod", ISTA obaveza/mesec -
// korisnik se tamo vraća da označi plaćeno, ovaj tab je čisto informativan za podešavanje trajnog naloga).
function RedPodatka({ stavka }: { stavka: StavkaPlacanja }) {
  const imaPodatke = stavka.racun != null && stavka.poziv != null;
  return (
    <div className={styles.trajniStavka}>
      <div className={styles.trajniNazivRed}>
        <span>{stavka.naziv}</span>
        <span>{formatNovacPuno(stavka.iznos, "RSD")}</span>
      </div>
      {imaPodatke ? (
        <>
          <div className={styles.trajniPolje}>
            <span className={styles.detaljLabela}>
              <span className={styles.tekstPuno}>Račun primaoca</span>
              <span className={styles.tekstKratko}>Račun</span>
            </span>
            <span className={styles.trajniVrednost}>
              <span className={styles.trajniVrednostTekst}>
                {formatirajRacunPrimaoca(stavka.racun!)}
              </span>
              <KopirajPolje vrednost={formatirajRacunPrimaoca(stavka.racun!)} />
            </span>
          </div>
          <div className={styles.trajniPolje}>
            <span className={styles.detaljLabela}>Poziv na broj</span>
            <span className={styles.trajniVrednost}>
              <span className={styles.trajniVrednostTekst}>{stavka.poziv}</span>
              <KopirajPolje vrednost={stavka.poziv!} />
            </span>
          </div>
        </>
      ) : (
        <Link href="/porez/unos" className={styles.dodajPodatke}>
          Dodaj podatke
        </Link>
      )}
    </div>
  );
}

function TrajniNalogSadrzaj({
  podaci,
  mesec,
}: {
  podaci: NonNullable<PodaciPlacanja>;
  mesec: string;
}) {
  const router = useRouter();
  const [uToku, setUToku] = useState(false);
  const podeseno = podaci.nacinPlacanja === "trajni_nalog";

  async function podesiTrajniNalog() {
    setUToku(true);
    await postaviTrajniNalogAction(mesec);
    router.refresh();
    setUToku(false);
  }

  return (
    <div className={styles.trajniSadrzaj}>
      <div className={styles.trajniBaner}>
        <span className={styles.trajniBanerIkona}>
          <IkonaKvacica size={20} />
        </span>
        <span>Podesi jednom, do sledećeg rešenja ne moraš da brineš o uplatama.</span>
      </div>
      <div className={styles.trajniKartice}>
        <div className={`${styles.kartica} ${styles.trajniPodaciKartica}`}>
          <div className={styles.trajniPodaciZaglavlje}>
            <span className={styles.trajniNaslov}>
              <span className={styles.tekstPuno}>Podaci za četiri trajna naloga</span>
              <span className={styles.tekstKratko}>Podaci za četiri naloga</span>
            </span>
            <span className={styles.mesecnaPilula}>Mesečno, 10. u mesecu</span>
          </div>
          <div>
            {/* "Primalac" - JEDNOM na vrhu kartice (zadatak), ne po stavci (primalac je isti za sve
                četiri). Isti stil reda kao "Račun primaoca"/"Poziv na broj" ispod, ali BEZ dugmeta
                kopiraj - frejm nema ovaj red uopšte (ni on ni dugme), ovo je jedina razumna pretpostavka
                dok se ne potvrdi drugačije. */}
            <div className={styles.trajniPolje}>
              <span className={styles.detaljLabela}>Primalac</span>
              <span className={styles.trajniVrednost}>
                <span className={styles.trajniVrednostTekst}>{NAZIV_PRIMAOCA}</span>
              </span>
            </div>
            {podaci.stavke.map((s) => (
              <RedPodatka key={s.vrsta} stavka={s} />
            ))}
          </div>
        </div>
        <div className={`${styles.kartica} ${styles.trajniUputstvoKartica}`}>
          <span className={styles.trajniNaslov}>Kako se podešava</span>
          <div className={styles.trajniKorak}>
            <span className={styles.trajniZnacka}>1</span>
            <div className={styles.trajniKorakTekst}>
              <span>
                <span className={styles.tekstPuno}>Otvori aplikaciju svoje banke</span>
                <span className={styles.tekstKratko}>Otvori aplikaciju banke</span>
              </span>
              <span className={styles.trajniKorakOpis}>
                <span className={styles.tekstPuno}>
                  Nađi odeljak za plaćanja ili trajne naloge.
                </span>
                <span className={styles.tekstKratko}>Nađi odeljak za trajne naloge.</span>
              </span>
            </div>
          </div>
          <div className={styles.trajniKorak}>
            <span className={styles.trajniZnacka}>2</span>
            <div className={styles.trajniKorakTekst}>
              <span>Napravi novi trajni nalog</span>
              <span className={styles.trajniKorakOpis}>
                <span className={styles.tekstPuno}>
                  Izaberi nalog za prenos, učestalost mesečno i dan u mesecu.
                </span>
                <span className={styles.tekstKratko}>Mesečno, na izabrani dan u mesecu.</span>
              </span>
            </div>
          </div>
          <div className={styles.trajniKorak}>
            <span className={styles.trajniZnacka}>3</span>
            <div className={styles.trajniKorakTekst}>
              <span>
                <span className={styles.tekstPuno}>Prepiši podatke sa leve strane</span>
                <span className={styles.tekstKratko}>Prepiši podatke odozgo</span>
              </span>
              <span className={styles.trajniKorakOpis}>
                Primalac, račun, iznos i poziv na broj. Ponovi za sva četiri.
              </span>
            </div>
          </div>
          <div className={styles.trajniDugmad}>
            {/* "Pitaj AI knjigovođu za svoju banku" - izgleda tačno kao u okviru, ali tab AI knjigovođa
                još ne postoji (zadatak): nema onClick-a, dugme ne radi ništa kad se klikne. */}
            <Button type="button" varijanta="sekundarno">
              <IkonaSparkle size={16} />
              <span className={styles.tekstPuno}>Pitaj AI knjigovođu za svoju banku</span>
              <span className={styles.tekstKratko}>Pitaj AI za svoju banku</span>
            </Button>
            <Button
              type="button"
              varijanta="primarno"
              onClick={podesiTrajniNalog}
              disabled={uToku || podeseno}
            >
              {podeseno ? "Podešeno" : "Podesio sam trajne naloge"}
            </Button>
          </div>
          <span className={styles.trajniNapomena}>
            Iznosi važe do sledećeg rešenja, u januaru. Tada te podsetim da ih ažuriraš.
          </span>
        </div>
      </div>
    </div>
  );
}

export function PlacanjeMeseca({ mesec, podaci }: { mesec: string; podaci: PodaciPlacanja }) {
  const [tab, setTab] = useState<"qr" | "trajni">("qr");

  if (!podaci) return null; // page.tsx već radi redirect na /porez kad je null - odbrambeno.

  const napomena = tekstKasnjenjaRoka(podaci.rok);
  const brojStavki = podaci.stavke.length;

  return (
    <div className={styles.sadrzaj}>
      <Mrvice
        stavke={[
          { naziv: "Porez i rokovi", href: "/porez" },
          { naziv: `Plaćanje za ${podaci.nazivMesecaUsluge}` },
        ]}
      />
      <div className={styles.zaglavljeRed}>
        <div className={styles.naslovBlok}>
          <h1 className={styles.naslov}>Plaćanje za {podaci.nazivMesecaUsluge}</h1>
          {napomena && <p className={styles.napomena}>{napomena}</p>}
        </div>
        {tab === "qr" && (
          <div className={styles.ukupnoBlok}>
            <span className={styles.ukupnoLabela}>Ukupno za {podaci.nazivMesecaUsluge}</span>
            <span className={styles.ukupnoIznos}>{formatNovacPuno(podaci.ukupno, "RSD")}</span>
          </div>
        )}
      </div>

      <div className={styles.tabovi}>
        <button
          type="button"
          className={tab === "qr" ? styles.tabAktivan : styles.tab}
          onClick={() => setTab("qr")}
        >
          <span className={styles.tekstPuno}>Skeniraj QR kod</span>
          <span className={styles.tekstKratko}>QR kod</span>
        </button>
        <button
          type="button"
          className={tab === "trajni" ? styles.tabAktivan : styles.tab}
          onClick={() => setTab("trajni")}
        >
          <span className={styles.tekstPuno}>Trajni nalog u banci</span>
          <span className={styles.tekstKratko}>Trajni nalog</span>
        </button>
      </div>

      {tab === "trajni" ? (
        <TrajniNalogSadrzaj podaci={podaci} mesec={mesec} />
      ) : (
        <>
          {podaci.brojPlacenih > 0 && (
            <div className={styles.trakaNapretka}>
              <div className={styles.trakaTekst}>
                <span>
                  Plaćeno {podaci.brojPlacenih} od {brojStavki} uplate
                </span>
                <div className={styles.trakaPut}>
                  <div
                    className={styles.trakaPopuna}
                    style={{ width: `${(podaci.brojPlacenih / brojStavki) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          )}
          <div className={styles.kartice}>
            {[0, 2].map((pocetak) => (
              <div key={pocetak} className={styles.red2x2}>
                {podaci.stavke.slice(pocetak, pocetak + 2).map((stavka) => (
                  <KarticaStavke key={stavka.vrsta} stavka={stavka} mesec={mesec} />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
