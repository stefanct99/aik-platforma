"use client";

import { useState } from "react";
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { KopirajPolje } from "@/components/ui/KopirajPolje";
import type { ProsledjivanjeTab } from "./ProsledjivanjeEkran";
import styles from "./ProsledjivanjeDesktop.module.css";

// Mb34 "Kopiraj kod" - isto dugme kao "Otvori uputstvo" (sekundarno), samo sa klik-za-kopiranje
// povratnom informacijom (isti obrazac kao KopirajPolje/KopirajLink, ovde tekst dugmeta, ne ikona/link).
function KopirajKodDugme({ kod }: { kod: string }) {
  const [kopirano, setKopirano] = useState(false);
  function kopiraj() {
    navigator.clipboard
      .writeText(kod)
      .then(() => {
        setKopirano(true);
        setTimeout(() => setKopirano(false), 1800);
      })
      .catch(() => {});
  }
  return (
    <button type="button" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`} onClick={kopiraj}>
      {kopirano ? "Kopirano" : "Kopiraj kod"}
    </button>
  );
}

export function ProsledjivanjeDesktop({
  adresa,
  aktivanTab,
  onTabChange,
  kod,
}: {
  adresa: string;
  aktivanTab: ProsledjivanjeTab;
  onTabChange: (tab: ProsledjivanjeTab) => void;
  kod: string | null;
}) {
  return (
    <div className={styles.desktop} data-testid="prosledjivanje-desktop">
      <div className={styles.zaglavljeRed}>
        <div className={styles.naslovBlok}>
          <h1 className={styles.naslov}>Mejlovi banke</h1>
          <p className={styles.opis}>Banka mi šalje obrasce, ja ih popunim i vratim.</p>
        </div>
        <Link href="/mejlovi-banke" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}>
          Nazad na mejlove banke
        </Link>
      </div>

      <div className={styles.okvir}>
        <div className={styles.kolona}>
          <div className={styles.naslovBlok}>
            <h2 className={styles.naslov2}>Automatsko prosleđivanje</h2>
            <p className={styles.opis}>Mejlovi banke i dalje stižu tebi, a kopija se automatski šalje meni.</p>
          </div>

          <div className={styles.tabRed}>
            <button
              type="button"
              className={`${styles.tab} ${aktivanTab === "gmail" ? styles.tabAktivan : ""}`}
              onClick={() => onTabChange("gmail")}
            >
              Gmail
            </button>
            <button
              type="button"
              className={`${styles.tab} ${aktivanTab === "outlook" ? styles.tabAktivan : ""}`}
              onClick={() => onTabChange("outlook")}
            >
              Outlook
            </button>
          </div>

          <div className={styles.korak}>
            <span className={styles.brojKrug}>1</span>
            <div className={styles.korakSadrzaj}>
              <span className={styles.korakNaslov}>Kopiraj našu adresu</span>
              <span className={styles.korakOpis}>Ovo je adresa na koju banka treba da šalje.</span>
              <div className={styles.adresaBox}>
                <span className={styles.adresaTekst}>{adresa}</span>
                <KopirajPolje vrednost={adresa} />
              </div>
            </div>
          </div>

          {aktivanTab === "gmail" ? (
            <>
              <div className={styles.korak}>
                <span className={styles.brojKrug}>2</span>
                <div className={styles.korakSadrzaj}>
                  <span className={styles.korakNaslov}>Dodaj adresu za prosleđivanje</span>
                  <span className={styles.korakOpis}>
                    U Gmailu: Podešavanja, Prosleđivanje i POP/IMAP, Dodaj adresu za prosleđivanje. Nalepi
                    našu adresu.
                  </span>
                </div>
              </div>
              <div className={styles.korak}>
                <span className={styles.brojKrug}>3</span>
                <div className={styles.korakSadrzaj}>
                  <span className={styles.korakNaslov}>Upiši potvrdni kod</span>
                  {kod ? (
                    <>
                      <span className={styles.korakOpis}>
                        Stigao je kod od Gmaila. Upiši ga u Gmail da potvrdiš adresu.
                      </span>
                      <div className={styles.kodBox}>
                        <span className={styles.kodTekst}>{kod}</span>
                        <KopirajKodDugme kod={kod} />
                      </div>
                    </>
                  ) : (
                    <>
                      <span className={styles.korakOpis}>
                        Gmail šalje kod na našu adresu. Čim stigne, prikazaću ga ovde.
                      </span>
                      <div className={styles.cekanje}>
                        <span className={styles.cekanjeTacka} />
                        Čekam kod od Gmaila
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className={styles.korak}>
                <span className={styles.brojKrug}>4</span>
                <div className={styles.korakSadrzaj}>
                  <span className={styles.korakNaslov}>Napravi filter za banku</span>
                  <span className={styles.korakOpis}>
                    Podešavanja, Filteri i blokirane adrese, Napravi novi filter. U polje Od upiši domen
                    banke (na primer erstebank.rs), pa izaberi Prosledi na našu adresu.
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className={styles.korak}>
                <span className={styles.brojKrug}>2</span>
                <div className={styles.korakSadrzaj}>
                  <span className={styles.korakNaslov}>Napravi pravilo</span>
                  <span className={styles.korakOpis}>
                    U Outlooku: Podešavanja, Pošta, Pravila, Dodaj novo pravilo. Uslov: Od je domen banke (na
                    primer erstebank.rs). Radnja: Prosledi na našu adresu.
                  </span>
                </div>
              </div>
              <div className={styles.korak}>
                <span className={styles.brojKrug}>3</span>
                <div className={styles.korakSadrzaj}>
                  <span className={styles.korakNaslov}>Ako ne radi</span>
                  <span className={styles.korakOpis}>
                    Kod firmskih Microsoft naloga administrator može da zabrani prosleđivanje van firme.
                    Tada izaberi Podesi u banci.
                  </span>
                  <span>
                    <Link href="/mejlovi-banke/uputstvo/podesi-u-banci" className={styles.link}>
                      Otvori Podesi u banci
                    </Link>
                  </span>
                </div>
              </div>
            </>
          )}

          <div className={styles.napomena}>
            Prosleđuj samo automatski preko filtera. Ako mejl banke ručno proslediš (Prosledi), ne mogu da
            ga prepoznam kao mejl banke.
          </div>
        </div>
      </div>
    </div>
  );
}
