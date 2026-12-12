"use client";

// Mejlovi banke, Korak 6a ("Podešavanja slanja", Mb8) - desktop grana. Isti obrazac useActionState kao
// src/app/(app)/podesavanja/jezik-i-izgled/JezikIIzgledForm.tsx (lokalno stanje + skriveni inputi), isti
// razlog za useId() kao StaDaUradimKartica.tsx (desktop i telefon su UVEK oba u DOM-u, name mora biti
// jedinstven po montiranom primerku). SAMO čuva (tačka 4 zadatka) - forma ne šalje mejlove.
import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { PodesavanjaSlanjaPodaci } from "@/lib/bank-emails-podesavanja-db";
import type { AutoSendMode, FxMode } from "@/lib/mejl-banke-podesavanja";
import { sacuvajPodesavanjaSlanjaAction, type PodesavanjaSlanjaStanje } from "./actions";
import { OpstiIzborPolja } from "./OpstiIzborPolja";
import { DevizniPrilivPolja } from "./DevizniPrilivPolja";
import { IzuzeciPoKlijentuKartica } from "./IzuzeciPoKlijentuKartica";
import { AdresaZaPrijemKartica } from "./AdresaZaPrijemKartica";
import { ObrasciZaBankuKartica } from "./ObrasciZaBankuKartica";
import kartice from "../DetaljKartice.module.css";
import styles from "./PodesavanjaSlanjaDesktop.module.css";

// Frejm (Mb8) nema unapred izabran procenat kad se prvi put prebaci na "Prodaj deo priliva" - ovo je
// NAŠ izbor podrazumevane vrednosti (frejm prikazuje samo statičan tekst, ne stvarnu formu, tačka
// prijavljena u izveštaju).
const PODRAZUMEVANI_PROCENAT = 50;

export function PodesavanjaSlanjaDesktop({ podaci }: { podaci: PodesavanjaSlanjaPodaci }) {
  const radioGroupId = useId();
  const router = useRouter();
  const pocetnoStanje: PodesavanjaSlanjaStanje = { greske: {}, sacuvano: false };
  const [stanje, action, uToku] = useActionState(sacuvajPodesavanjaSlanjaAction, pocetnoStanje);

  const [autoSendMode, setAutoSendMode] = useState<AutoSendMode>(podaci.autoSendMode);
  const [fxMode, setFxMode] = useState<FxMode>(podaci.fxMode);
  const [fxSellPercent, setFxSellPercent] = useState<number>(podaci.fxSellPercent ?? PODRAZUMEVANI_PROCENAT);
  const [sifraOsnova, setSifraOsnova] = useState(podaci.sifraOsnova);
  const [klijenti, setKlijenti] = useState(podaci.klijenti);
  // Korak 8d: "verzija" samo za keš-bastovanje <img src="/api/mejlovi-banke/potpis?v=...">  - ruta sama
  // šalje Cache-Control:no-store, ali bez ovoga bi <img> zadržao STARU sliku u memoriji dok se komponenta
  // ne razmontira (browser ne zna da je POST/DELETE promenio ono što GET vraća na isti URL).
  const [potpisVerzija, setPotpisVerzija] = useState(0);

  function naPromenuIzuzetka(clientId: string, ukljuceno: boolean) {
    setKlijenti((prethodno) => prethodno.map((k) => (k.id === clientId ? { ...k, efektivnoUkljuceno: ukljuceno } : k)));
  }

  function naPromenuPotpisa() {
    setPotpisVerzija((v) => v + 1);
    router.refresh();
  }

  const izuzeciJson = JSON.stringify(klijenti.map((k) => ({ clientId: k.id, auto: k.efektivnoUkljuceno })));

  return (
    <div className={styles.desktop} data-testid="podesavanja-slanja-desktop">
      <div className={styles.mrvice}>
        <Link href="/mejlovi-banke">Mejlovi banke</Link>
        <span>/</span>
        <span className={styles.mrvicaAktivna}>Podešavanja slanja</span>
      </div>

      <form action={action} className={styles.forma}>
        <div className={styles.glava}>
          <div className={styles.glavaTekst}>
            <h1 className={styles.naslov}>Podešavanja slanja</h1>
            <p className={styles.opis}>Kako da postupam sa mejlovima banke.</p>
          </div>
          <div className={styles.akcije}>
            <Button type="submit" varijanta="primarno" disabled={uToku} data-testid="sacuvaj-podesavanja">
              {uToku ? "Čuvam..." : "Sačuvaj"}
            </Button>
          </div>
        </div>

        {stanje.sacuvano && (
          <p className={styles.uspeh} role="status">
            Sačuvano.
          </p>
        )}

        <input type="hidden" name="autoSendMode" value={autoSendMode} />
        <input type="hidden" name="fxMode" value={fxMode} />
        <input type="hidden" name="fxSellPercent" value={fxMode === "prodaj_deo" ? fxSellPercent : ""} />
        <input type="hidden" name="izuzeci" value={izuzeciJson} />
        <input type="hidden" name="sifraOsnova" value={sifraOsnova} />

        <div className={styles.telo}>
          <div className={styles.levo}>
            <div className={`${kartice.kartica} ${styles.kartica}`}>
              <div className={kartice.naslovRed}>
                <span className={kartice.naslov}>Šta radim kad stigne mejl banke</span>
              </div>
              <OpstiIzborPolja vrednost={autoSendMode} onChange={setAutoSendMode} radioGroupId={radioGroupId} />
            </div>

            <div className={`${kartice.kartica} ${styles.kartica}`}>
              <IzuzeciPoKlijentuKartica klijenti={klijenti} onToggle={naPromenuIzuzetka} />
            </div>

            <div className={`${kartice.kartica} ${styles.kartica}`}>
              <ObrasciZaBankuKartica
                sifraOsnova={sifraOsnova}
                onChangeSifraOsnova={setSifraOsnova}
                greskaSifraOsnova={stanje.greske.sifraOsnova}
                potpisDodat={podaci.potpisDodat}
                potpisVerzija={potpisVerzija}
                podrazumevanoImePotpisa={podaci.ownerName}
                onPotpisPromenjen={naPromenuPotpisa}
              />
            </div>
          </div>

          <div className={styles.desno}>
            <div className={`${kartice.kartica} ${styles.kartica}`}>
              <div className={kartice.naslovRed}>
                <span className={kartice.naslov}>Devizni priliv: šta radim sa novcem</span>
              </div>
              <DevizniPrilivPolja
                fxMode={fxMode}
                fxSellPercent={fxSellPercent}
                onChangeFxMode={setFxMode}
                onChangePercent={setFxSellPercent}
                radioGroupId={radioGroupId}
                greskaProcenat={stanje.greske.fxSellPercent}
              />
            </div>

            <div className={`${kartice.kartica} ${styles.kartica}`}>
              <AdresaZaPrijemKartica adresa={podaci.adresa} />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
