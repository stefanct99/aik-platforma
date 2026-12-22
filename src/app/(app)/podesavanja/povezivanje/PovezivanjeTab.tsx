"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import { IkonaKopiraj, IkonaKvacica } from "@/components/ui/icons";
import { generisiNoviKalendarTokenAction, promeniKalendarSinhronizacijuAction } from "./actions";
import { PonistiUvozDialog } from "./PonistiUvozDialog";
import { porukaUvozOd, type KarticaUvozaPodataka } from "@/lib/uvoz-podataka/uvoz-ponisti-tekst";
import styles from "./PovezivanjeTab.module.css";

function KopirajDugme({ vrednost }: { vrednost: string }) {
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
    <button type="button" className={styles.kopirajIkonica} onClick={kopiraj} aria-label="Kopiraj">
      {kopirano ? <IkonaKvacica size={18} /> : <IkonaKopiraj size={18} />}
    </button>
  );
}

export function PovezivanjeTab({
  adresaZaPrijem,
  kalendarUrl: pocetniKalendarUrl,
  kalendarSyncEnabled,
  karticaUvoza,
}: {
  adresaZaPrijem: string;
  kalendarUrl: string;
  kalendarSyncEnabled: boolean;
  karticaUvoza: KarticaUvozaPodataka | null;
}) {
  const [kalendarUrl, setKalendarUrl] = useState(pocetniKalendarUrl);
  const [sinhronizacija, setSinhronizacija] = useState(kalendarSyncEnabled);
  const [, pokreni] = useTransition();
  const [generisanjeUToku, setGenerisanjeUToku] = useState(false);
  // ID uvoza umesto golog boolean-a (bag otkriven e2e testom): "Poništi uvoz" (izvrsiPonistavanjeUvozaAction)
  // revalidira OVU stranicu preko revalidatePath, pa server posle uspešnog zahteva vrati NOVU karticaUvoza
  // (null - batch više nije "zavrsen") PRE nego što PonistiUvozDialog stigne da prikaže prozor rezultata.
  // Da dijalog ne bi nestao zajedno sa karticom (uslov bi tad bio "dijalogOtvoren && karticaUvoza", a
  // karticaUvoza je već null), ID se pamti ODVOJENO, u trenutku otvaranja - dijalog ostaje montiran sve
  // dok ga sam ne zatvori (dugme "U redu"), bez obzira na kasniju promenu karticaUvoza.
  const [otvorenImportBatchId, setOtvorenImportBatchId] = useState<string | null>(null);

  function generisiNoviToken() {
    setGenerisanjeUToku(true);
    pokreni(async () => {
      const noviToken = await generisiNoviKalendarTokenAction();
      const bazniUrl = kalendarUrl.slice(0, kalendarUrl.lastIndexOf("/") + 1);
      setKalendarUrl(bazniUrl + noviToken);
      setGenerisanjeUToku(false);
    });
  }

  function promeniSinhronizaciju(vrednost: boolean) {
    setSinhronizacija(vrednost);
    pokreni(async () => {
      await promeniKalendarSinhronizacijuAction(vrednost);
    });
  }

  return (
    <div className={styles.forma}>
      <div className={styles.kartica}>
        <div className={styles.zaglavljeKartice}>
          <div>
            <div className={styles.naslov}>Mejlovi banke</div>
            <div className={styles.opis}>Banka šalje obaveštenja o prilivima na ovu adresu.</div>
          </div>
          {/* Frejm Pd5 prikazuje "Povezano", ali prijem mejlova banke stvarno još ne postoji (nema mail
              servisa koji bi ga potvrdio) - zato je ovde stanje čekanja, isto kao OnbO7/OnbO8 u
              onboardingu, ne lažno "Povezano". Videti izveštaj. */}
          <span className={styles.pilulaNeutralna}>Čeka prvi mejl</span>
        </div>
        <div className={styles.red}>
          <span className={styles.redTekst}>{adresaZaPrijem}</span>
          <KopirajDugme vrednost={adresaZaPrijem} />
        </div>
        <a href="/mejlovi-banke" className={styles.link}>
          Podešavanja slanja
        </a>
      </div>

      <div className={styles.kartica}>
        <div className={styles.zaglavljeKartice}>
          <div>
            <div className={styles.naslov}>Kalendar</div>
            <div className={styles.opis}>Rokovi i podsetnici u tvom Google ili Apple kalendaru.</div>
          </div>
          <Toggle on={sinhronizacija} onChange={promeniSinhronizaciju} label="Sinhronizacija kalendara" />
        </div>
        <span className={styles.opis}>Link za pretplatu na kalendar</span>
        <div className={styles.red}>
          <span className={styles.redTekst}>{kalendarUrl}</span>
          <KopirajDugme vrednost={kalendarUrl} />
        </div>
        <div>
          <Button varijanta="sekundarno" disabled={generisanjeUToku} onClick={generisiNoviToken}>
            {generisanjeUToku ? "Generišem..." : "Generiši novi"}
          </Button>
        </div>
      </div>

      <div className={styles.kartica}>
        <div className={styles.zaglavljeKartice}>
          <div>
            <div className={styles.naslov}>Izvoz podataka</div>
            <div className={styles.opis}>Sve fakture, prihode i dokumenta u jednom paketu.</div>
          </div>
          <a href="/api/izvoz-podataka">
            <Button varijanta="sekundarno">Preuzmi</Button>
          </a>
        </div>
      </div>

      {karticaUvoza && (
        <div className={styles.kartica}>
          <div className={styles.zaglavljeKartice}>
            <div>
              <div className={styles.naslov}>Uvoz podataka</div>
              <div className={styles.opis}>Fakture i uplate uvezene pri prvom ulazu.</div>
            </div>
            <Button
              varijanta="sekundarno"
              className={styles.samoDesktop}
              onClick={() => setOtvorenImportBatchId(karticaUvoza.importBatchId)}
            >
              Poništi uvoz
            </Button>
          </div>
          <span className={styles.opis}>
            {porukaUvozOd(karticaUvoza.datumZavrsetka, karticaUvoza.brojFajlova)}
          </span>
          <div className={styles.listaBrojeva}>
            <div className={styles.redBroja}>
              <span>Fakture</span>
              <span className={styles.redBrojaVrednost}>{karticaUvoza.upisano.fakture}</span>
            </div>
            <div className={styles.redBroja}>
              <span>Uplate</span>
              <span className={styles.redBrojaVrednost}>{karticaUvoza.upisano.uplate}</span>
            </div>
            <div className={styles.redBroja}>
              <span>Ponavljajuće fakture</span>
              <span className={styles.redBrojaVrednost}>{karticaUvoza.upisano.ponavljajuce}</span>
            </div>
          </div>
          <Button
            varijanta="sekundarno"
            puniRed
            className={styles.samoTelefon}
            onClick={() => setOtvorenImportBatchId(karticaUvoza.importBatchId)}
          >
            Poništi uvoz
          </Button>
        </div>
      )}

      {otvorenImportBatchId && (
        <PonistiUvozDialog
          importBatchId={otvorenImportBatchId}
          onClose={() => setOtvorenImportBatchId(null)}
        />
      )}
    </div>
  );
}
