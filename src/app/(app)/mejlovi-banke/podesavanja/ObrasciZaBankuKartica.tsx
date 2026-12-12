"use client";

// "Obrasci za banku" (Mb16/PhMb16, Korak 8f šifra osnova + Korak 8d potpis) - deljeno između Desktop/
// Telefon (isti princip kao IzuzeciPoKlijentuKartica/AdresaZaPrijemKartica), CSS-only prelom na 1280px
// (ObrasciZaBankuKartica.module.css), ne odvojene komponente.
//
// Šifra osnova se čuva ISTIM dugmetom "Sačuvaj" kao ostatak Mb8 ekrana (zadatak tačka 1) - vrednost/
// greška dolaze odozgo (PodesavanjaSlanjaDesktop/Telefon.tsx), kao i ostala polja te forme. Potpis se čuva
// ODMAH (sopstvene akcije u modalu/dugmetu "Ukloni", zadatak tačka 2) - posle uspeha poziva onPotpisPromenjen
// (router.refresh() + lokalni "verzija" brojač za <img> keš-bastovanje, vidi pozivaoca).
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ukloniPotpisAction } from "./actions";
import { PotpisModal } from "./PotpisModal";
import kartice from "../DetaljKartice.module.css";
import styles from "./ObrasciZaBankuKartica.module.css";

export function ObrasciZaBankuKartica({
  sifraOsnova,
  onChangeSifraOsnova,
  greskaSifraOsnova,
  potpisDodat,
  potpisVerzija,
  podrazumevanoImePotpisa,
  onPotpisPromenjen,
}: {
  sifraOsnova: string;
  onChangeSifraOsnova: (vrednost: string) => void;
  greskaSifraOsnova?: string;
  potpisDodat: boolean;
  potpisVerzija: number;
  podrazumevanoImePotpisa: string;
  onPotpisPromenjen: () => void;
}) {
  const [modalOtvoren, setModalOtvoren] = useState(false);
  const [uklanjanjeUToku, setUklanjanjeUToku] = useState(false);
  const [greskaUklanjanja, setGreskaUklanjanja] = useState<string | null>(null);

  async function ukloni() {
    setUklanjanjeUToku(true);
    setGreskaUklanjanja(null);
    const rezultat = await ukloniPotpisAction();
    setUklanjanjeUToku(false);
    if (!rezultat.sacuvano) {
      setGreskaUklanjanja(rezultat.greska ?? "Nije uspelo, pokušaj ponovo.");
      return;
    }
    onPotpisPromenjen();
  }

  return (
    <>
      <div className={kartice.naslovRed}>
        <span className={kartice.naslov}>Obrasci za banku</span>
      </div>
      <div className={styles.lista}>
        <div className={styles.red}>
          <div className={styles.redTekst}>
            <span>Šifra osnova</span>
            <span className={styles.podnaslov}>Upisujem je u obaveštenje o prilivu</span>
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={3}
            className={styles.sifraInput}
            value={sifraOsnova}
            onChange={(dogadjaj) => onChangeSifraOsnova(dogadjaj.target.value.replace(/\D/g, "").slice(0, 3))}
            data-testid="sifra-osnova"
            aria-label="Šifra osnova"
          />
        </div>
        {greskaSifraOsnova && (
          <p className={styles.greska} role="alert">
            {greskaSifraOsnova}
          </p>
        )}

        <div className={styles.red}>
          <div className={styles.redTekst}>
            <span>Potpis</span>
            <span className={styles.podnaslov}>{potpisDodat ? "Za obrasce banke" : "Još nije dodat"}</span>
          </div>
          {potpisDodat ? (
            <div className={styles.potpisAkcije}>
              <span className={styles.potpisPregled}>
                {/* eslint-disable-next-line @next/next/no-img-element -- providan PNG sa autentifikovane
                    rute (no-store), ne next/image optimizovana statička slika. */}
                <img src={`/api/mejlovi-banke/potpis?v=${potpisVerzija}`} alt="Tvoj potpis" />
              </span>
              <Button
                type="button"
                varijanta="sekundarno"
                className={styles.dugmeMalo}
                onClick={() => setModalOtvoren(true)}
                data-testid="potpis-promeni"
              >
                Promeni
              </Button>
              <Button
                type="button"
                varijanta="sekundarno"
                className={styles.dugmeMalo}
                disabled={uklanjanjeUToku}
                onClick={() => void ukloni()}
                data-testid="potpis-ukloni"
              >
                {uklanjanjeUToku ? "Uklanjam..." : "Ukloni"}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              varijanta="sekundarno"
              className={styles.dugmeMalo}
              onClick={() => setModalOtvoren(true)}
              data-testid="potpis-dodaj"
            >
              Dodaj potpis
            </Button>
          )}
        </div>
        {greskaUklanjanja && (
          <p className={styles.greska} role="alert">
            {greskaUklanjanja}
          </p>
        )}
      </div>

      {modalOtvoren && (
        <PotpisModal
          podrazumevanoIme={podrazumevanoImePotpisa}
          onClose={() => setModalOtvoren(false)}
          onSaved={() => {
            setModalOtvoren(false);
            onPotpisPromenjen();
          }}
        />
      )}
    </>
  );
}
