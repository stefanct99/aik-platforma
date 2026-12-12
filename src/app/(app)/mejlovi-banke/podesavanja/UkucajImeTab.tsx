"use client";

// "Dodaj potpis" -> "Ukucaj ime" (Mb17/PhMb17, Korak 8d) - 4 stila u mreži 2x2 (desktop) / jedan ispod
// drugog (telefon, PhMb17) - ISTI radio obrazac kao RadioKartica.module.css (opcija/opcijaIzabrana/radio),
// ponovo upotrebljen ovde. Pregled stila koristi next/font/local (fontovi-klijent.ts) - ISTI fajlovi kao
// server (generisi-potpis.ts), bez Google Fonts poziva u radu aplikacije (zadatak).
import { useActionState, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { KLASA_FONTA_PO_STILU } from "@/lib/potpis/fontovi-klijent";
import { NAZIV_FONTA_PO_STILU, PODRAZUMEVANI_STIL_POTPISA, STILOVI_POTPISA, type StilPotpisa } from "@/lib/potpis/stilovi";
import { sacuvajPotpisUkucavanjemAction, type PotpisStanje } from "./actions";
import radioStyles from "./RadioKartica.module.css";
import styles from "./PotpisModal.module.css";

const POCETNO_STANJE: PotpisStanje = { sacuvano: false };

export function UkucajImeTab({
  podrazumevanoIme,
  onClose,
  onSaved,
}: {
  podrazumevanoIme: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const imeId = useId();
  const radioGroupId = useId();
  const [stanje, action, uToku] = useActionState(sacuvajPotpisUkucavanjemAction, POCETNO_STANJE);
  const [ime, setIme] = useState(podrazumevanoIme);
  const [stil, setStil] = useState<StilPotpisa>(PODRAZUMEVANI_STIL_POTPISA);

  useEffect(() => {
    if (stanje.sacuvano) onSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stanje.sacuvano]);

  return (
    <form action={action} className={styles.sadrzaj}>
      {stanje.greska && (
        <p className={styles.greska} role="alert">
          {stanje.greska}
        </p>
      )}

      <div className={styles.polje}>
        <label htmlFor={imeId} className={styles.poljeLabela}>
          Ime i prezime
        </label>
        <input
          id={imeId}
          name="ime"
          className={styles.imeInput}
          value={ime}
          onChange={(dogadjaj) => setIme(dogadjaj.target.value)}
          disabled={uToku}
          data-testid="potpis-ime"
        />
      </div>

      <input type="hidden" name="stil" value={stil} />

      <div className={styles.stilovi}>
        <span className={styles.poljeLabela}>Izaberi stil</span>
        <div className={styles.stilovaRed}>
          {STILOVI_POTPISA.slice(0, 2).map((s) => (
            <StilOpcija key={s} stil={s} izabran={stil === s} onChange={setStil} radioGroupId={radioGroupId} ime={ime} />
          ))}
        </div>
        <div className={styles.stilovaRed}>
          {STILOVI_POTPISA.slice(2, 4).map((s) => (
            <StilOpcija key={s} stil={s} izabran={stil === s} onChange={setStil} radioGroupId={radioGroupId} ime={ime} />
          ))}
        </div>
      </div>

      <div className={styles.dugmadTelefon}>
        <Button type="submit" varijanta="primarno" puniRed disabled={uToku} className={styles.dugmeTelefon} data-testid="potpis-sacuvaj">
          {uToku ? "Čuvam..." : "Sačuvaj potpis"}
        </Button>
        <Button type="button" varijanta="sekundarno" puniRed disabled={uToku} className={styles.dugmeTelefon} onClick={onClose}>
          Otkaži
        </Button>
      </div>
      <div className={styles.dugmadDesktop}>
        <Button type="submit" varijanta="primarno" disabled={uToku} data-testid="potpis-sacuvaj-desktop">
          {uToku ? "Čuvam..." : "Sačuvaj potpis"}
        </Button>
        <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={onClose}>
          Otkaži
        </Button>
      </div>
    </form>
  );
}

function StilOpcija({
  stil,
  izabran,
  onChange,
  radioGroupId,
  ime,
}: {
  stil: StilPotpisa;
  izabran: boolean;
  onChange: (stil: StilPotpisa) => void;
  radioGroupId: string;
  ime: string;
}) {
  return (
    <label
      className={`${radioStyles.opcija} ${izabran ? radioStyles.opcijaIzabrana : ""}`}
      data-testid={`potpis-stil-${stil}`}
      style={{ flex: 1, minWidth: 0 }}
    >
      <input type="radio" name={`potpisStil-${radioGroupId}`} className={radioStyles.radio} checked={izabran} onChange={() => onChange(stil)} />
      <span style={{ flex: 1, minWidth: 0 }} className={styles.pregledStila}>
        <span className={`${styles.pregledStilaTekst} ${KLASA_FONTA_PO_STILU[stil]}`}>
          {ime.trim() || NAZIV_FONTA_PO_STILU[stil]}
        </span>
      </span>
    </label>
  );
}
