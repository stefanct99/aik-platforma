"use client";

// Mejlovi banke, Korak 6a ("Podešavanja slanja", PhMb8) - telefon grana. Sopstveno useActionState i
// sopstveni useId() (isti razlog kao Desktop varijanta - desktop i telefon su UVEK oba u DOM-u). Redosled
// kartica (PhMb8 raw HTML): Šta radim -> Devizni priliv -> Izuzeci po klijentu -> Adresa za prijem -
// RAZLIKUJE se od desktop dvokolonskog raspora (levo: Šta radim/Izuzeci, desno: Devizni priliv/Adresa).
// "Sačuvaj" je ODMAH ispod naslova/opisa, PRE svih kartica (potvrđeno u frejmu).
import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { IkonaStrelicaDesno } from "@/components/ui/icons";
import type { PodesavanjaSlanjaPodaci } from "@/lib/bank-emails-podesavanja-db";
import type { AutoSendMode, FxMode } from "@/lib/mejl-banke-podesavanja";
import { sacuvajPodesavanjaSlanjaAction, type PodesavanjaSlanjaStanje } from "./actions";
import { OpstiIzborPolja } from "./OpstiIzborPolja";
import { DevizniPrilivPolja } from "./DevizniPrilivPolja";
import { IzuzeciPoKlijentuKartica } from "./IzuzeciPoKlijentuKartica";
import { AdresaZaPrijemKartica } from "./AdresaZaPrijemKartica";
import { ObrasciZaBankuKartica } from "./ObrasciZaBankuKartica";
import kartice from "../DetaljKartice.module.css";
import styles from "./PodesavanjaSlanjaTelefon.module.css";

const PODRAZUMEVANI_PROCENAT = 50;

export function PodesavanjaSlanjaTelefon({ podaci }: { podaci: PodesavanjaSlanjaPodaci }) {
  const radioGroupId = useId();
  const router = useRouter();
  const pocetnoStanje: PodesavanjaSlanjaStanje = { greske: {}, sacuvano: false };
  const [stanje, action, uToku] = useActionState(sacuvajPodesavanjaSlanjaAction, pocetnoStanje);

  const [autoSendMode, setAutoSendMode] = useState<AutoSendMode>(podaci.autoSendMode);
  const [fxMode, setFxMode] = useState<FxMode>(podaci.fxMode);
  const [fxSellPercent, setFxSellPercent] = useState<number>(podaci.fxSellPercent ?? PODRAZUMEVANI_PROCENAT);
  const [sifraOsnova, setSifraOsnova] = useState(podaci.sifraOsnova);
  const [klijenti, setKlijenti] = useState(podaci.klijenti);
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
    <div className={styles.telefon} data-testid="podesavanja-slanja-telefon">
      <Link href="/mejlovi-banke" className={styles.nazad}>
        <span className={styles.strelica}>
          <IkonaStrelicaDesno size={16} />
        </span>
        Mejlovi banke
      </Link>

      <form action={action} className={styles.forma}>
        <div className={styles.zaglavljeTekst}>
          <h1 className={styles.naslov}>Podešavanja slanja</h1>
          <p className={styles.opis}>Kako da postupam sa mejlovima banke.</p>
        </div>

        <Button
          type="submit"
          varijanta="primarno"
          puniRed
          disabled={uToku}
          data-testid="sacuvaj-podesavanja"
          className={styles.sacuvajDugme}
        >
          {uToku ? "Čuvam..." : "Sačuvaj"}
        </Button>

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

        <div className={styles.kartice}>
          <div className={kartice.kartica}>
            <div className={kartice.naslovRed}>
              <span className={kartice.naslov}>Šta radim kad stigne mejl banke</span>
            </div>
            <OpstiIzborPolja vrednost={autoSendMode} onChange={setAutoSendMode} radioGroupId={radioGroupId} />
          </div>

          <div className={kartice.kartica}>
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

          <div className={kartice.kartica}>
            <IzuzeciPoKlijentuKartica klijenti={klijenti} onToggle={naPromenuIzuzetka} />
          </div>

          <div className={kartice.kartica}>
            <AdresaZaPrijemKartica adresa={podaci.adresa} />
          </div>

          <div className={kartice.kartica}>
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
      </form>
    </div>
  );
}
