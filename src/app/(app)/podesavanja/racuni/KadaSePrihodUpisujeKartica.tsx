// "Kada se prihod upisuje" (zadatak "Prihod na čekanju" tačka 6, frejm PnR1/PnR2) - Podešavanja > Računi.
// Isti useActionState obrazac kao PodesavanjaSlanjaDesktop.tsx (lokalno stanje + skriveni input, "Sačuvaj"
// na dnu). Radio-tekstovi doslovno iz frejma (raw HTML, pikselski pročitano).
"use client";

import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { IkonaInfoKrug } from "@/components/ui/icons";
import type { RezimUpisivanjaPrihoda } from "@/lib/business";
import { sacuvajPrihodUpisivanjeAction, type PrihodUpisivanjeStanje } from "./actions";
import styles from "./KadaSePrihodUpisujeKartica.module.css";

const OPCIJE: { kljuc: RezimUpisivanjaPrihoda; naslov: string; opis: string; znacka?: string }[] = [
  { kljuc: "rucno", naslov: "Ručno", opis: "Prihod upisuješ sam, kad uplata stigne." },
  {
    kljuc: "na_cekanju",
    naslov: "Na čekanju",
    znacka: "Preporučeno",
    opis: "Kad pošalješ fakturu, prihod se upisuje kao „Na čekanju“. U limit ulazi tek kad potvrdiš da je uplata stigla. Oko roka te podsetim.",
  },
  { kljuc: "odmah", naslov: "Odmah kao plaćeno", opis: "Prihod ulazi u knjigu prihoda i u limit čim pošalješ fakturu." },
];

export function KadaSePrihodUpisujeKartica({ pocetniRezim }: { pocetniRezim: RezimUpisivanjaPrihoda }) {
  const radioGroupId = useId();
  const pocetnoStanje: PrihodUpisivanjeStanje = { sacuvano: false };
  const [stanje, action, uToku] = useActionState(sacuvajPrihodUpisivanjeAction, pocetnoStanje);
  const [rezim, setRezim] = useState<RezimUpisivanjaPrihoda>(pocetniRezim);

  return (
    <form action={action} className={styles.kartica} data-testid="kada-se-prihod-upisuje-kartica">
      <div className={styles.glavaTekst}>
        <span className={styles.naslov}>Kada se prihod upisuje</span>
        <span className={styles.opis}>
          Važi za fakture u devizama. Određuje kada uplata ulazi u knjigu prihoda i u obračun limita.
        </span>
      </div>

      <input type="hidden" name="prihodUpisivanjeMode" value={rezim} />

      <div className={styles.opcije}>
        {OPCIJE.map((op) => {
          const izabrano = rezim === op.kljuc;
          return (
            <label
              key={op.kljuc}
              className={`${styles.opcija} ${izabrano ? styles.opcijaIzabrana : ""}`}
              data-testid={`prihod-upisivanje-${op.kljuc}`}
            >
              <span style={{ position: "relative" }}>
                <input
                  type="radio"
                  name={`prihodUpisivanjeMode-${radioGroupId}`}
                  className={styles.unos}
                  checked={izabrano}
                  onChange={() => setRezim(op.kljuc)}
                />
                <span className={`${styles.radioOmot} ${izabrano ? styles.radioOmotIzabran : ""}`}>
                  {izabrano && <span className={styles.radioTacka} />}
                </span>
              </span>
              <span className={styles.sadrzaj}>
                <span className={styles.naslovRed}>
                  <span className={styles.naslovOpcije}>{op.naslov}</span>
                  {op.znacka && <span className={styles.znacka}>{op.znacka}</span>}
                </span>
                <span className={styles.opisOpcije}>{op.opis}</span>
                {op.kljuc === "odmah" && (
                  <span className={styles.upozorenje}>
                    <span className={styles.upozorenjeIkona}>
                      <IkonaInfoKrug size={16} />
                    </span>
                    <span>
                      Ako uplata ne stigne, prihod ostaje upisan i računa se u limit dok ga sam ne obrišeš.
                      Proveri sa knjigovođom.
                    </span>
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>

      {stanje.greska && <p className={styles.uspeh}>{stanje.greska}</p>}
      {stanje.sacuvano && (
        <p className={styles.uspeh} role="status">
          Sačuvano.
        </p>
      )}

      <div className={styles.dno}>
        <Button type="submit" varijanta="primarno" disabled={uToku} data-testid="sacuvaj-prihod-upisivanje">
          {uToku ? "Čuvam..." : "Sačuvaj"}
        </Button>
      </div>
    </form>
  );
}
