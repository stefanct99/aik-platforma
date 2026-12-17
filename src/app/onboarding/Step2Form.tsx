"use client";

import { useActionState, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { Tema } from "@/lib/theme";
import { Button } from "@/components/ui/Button";
import { IkonaUpload } from "@/components/auth-shell/auth-icons";
import { goBackAction, sacuvajLogoAction, saveStep2Action, ukloniLogoAction, type Step2Stanje } from "./actions";
import { OnboardingShell } from "./OnboardingShell";
import { NavRow } from "./NavRow";
import { PoljeOnb } from "./PoljeOnb";
import styles from "./OnboardingBits.module.css";

export function Step2Form({
  initial,
  tema,
  logoPostoji: logoPostojiPocetno,
}: {
  initial: Step2Stanje["values"];
  tema: Tema;
  logoPostoji: boolean;
}) {
  const [stanje, action, uToku] = useActionState<Step2Stanje, FormData>(saveStep2Action, {
    errors: {},
    values: initial,
  });

  // "Popravka: ne radi otpremanje slike" - isti princip kao ProfilFirmaForm.tsx (Podešavanja), logo se čuva
  // ODMAH, ne čeka se "Nastavi" dugme ovog koraka.
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoPostoji, setLogoPostoji] = useState(logoPostojiPocetno);
  const [logoVerzija, setLogoVerzija] = useState(0);
  const [greskaLogo, setGreskaLogo] = useState<string | null>(null);
  const [logoUToku, setLogoUToku] = useState(false);

  async function otpremiLogo(fajl: File) {
    setLogoUToku(true);
    setGreskaLogo(null);
    const formData = new FormData();
    formData.set("logo", fajl);
    const rezultat = await sacuvajLogoAction(formData);
    setLogoUToku(false);
    if (!rezultat.sacuvano) {
      setGreskaLogo(rezultat.greska ?? "Nije uspelo, pokušaj ponovo.");
      return;
    }
    setLogoPostoji(true);
    setLogoVerzija((v) => v + 1);
  }

  function onBiranjeLogoFajla(dogadjaj: ChangeEvent<HTMLInputElement>) {
    const fajl = dogadjaj.target.files?.[0];
    dogadjaj.target.value = "";
    if (fajl) void otpremiLogo(fajl);
  }

  function onIspustiLogoFajl(dogadjaj: DragEvent<HTMLDivElement>) {
    dogadjaj.preventDefault();
    const fajl = dogadjaj.dataTransfer.files?.[0];
    if (fajl) void otpremiLogo(fajl);
  }

  async function ukloniLogo() {
    setLogoUToku(true);
    setGreskaLogo(null);
    const rezultat = await ukloniLogoAction();
    setLogoUToku(false);
    if (!rezultat.sacuvano) {
      setGreskaLogo(rezultat.greska ?? "Nije uspelo, pokušaj ponovo.");
      return;
    }
    setLogoPostoji(false);
    setLogoVerzija((v) => v + 1);
  }

  return (
    <OnboardingShell
      korak={2}
      naslov="Podaci za fakture"
      podnaslov="Ovo se pojavljuje na svakoj fakturi koju pošalješ."
      tema={tema}
    >
      <form action={action} className={styles.forma}>
        <PoljeOnb
          label="Ulica i broj"
          name="street"
          placeholder="Ulica i broj"
          defaultValue={stanje.values.street}
          error={stanje.errors.street}
          disabled={uToku}
        />
        <div className={styles.parRed}>
          <PoljeOnb
            label="Mesto"
            name="city"
            placeholder="Mesto"
            defaultValue={stanje.values.city}
            error={stanje.errors.city}
            disabled={uToku}
          />
          <PoljeOnb
            label="Poštanski broj"
            name="zip"
            placeholder="5 cifara"
            maxLength={5}
            inputMode="numeric"
            defaultValue={stanje.values.zip}
            error={stanje.errors.zip}
            disabled={uToku}
          />
        </div>
        <div>
          <label style={{ display: "block", fontSize: "0.875rem", marginBottom: 8 }}>
            Logo (nije obavezno)
          </label>
          {logoPostoji ? (
            <div className={styles.logoAkcije}>
              <span className={styles.logoPregled}>
                {/* eslint-disable-next-line @next/next/no-img-element -- slika sa autentifikovane rute
                    (no-store), ne next/image optimizovana statička slika. */}
                <img src={`/api/podesavanja/logo?v=${logoVerzija}`} alt="Logo firme" />
              </span>
              <Button
                type="button"
                varijanta="sekundarno"
                onClick={() => logoInputRef.current?.click()}
                disabled={logoUToku}
              >
                Promeni
              </Button>
              <Button type="button" varijanta="sekundarno" onClick={() => void ukloniLogo()} disabled={logoUToku}>
                {logoUToku ? "Uklanjam..." : "Ukloni"}
              </Button>
            </div>
          ) : (
            <div className={styles.dropzone} onDragOver={(e) => e.preventDefault()} onDrop={onIspustiLogoFajl}>
              <span className={styles.dropzoneIkona}>
                <IkonaUpload size={24} />
              </span>
              <span className={styles.dropzoneTekst}>
                Prevuci logo ovde ili{" "}
                <button
                  type="button"
                  className={styles.dropzoneLink}
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoUToku}
                >
                  izaberi fajl
                </button>
              </span>
              <span className={styles.dropzonePomoc}>
                PNG ili SVG, do 2 MB. Možeš ga dodati i kasnije.
              </span>
            </div>
          )}
          <input
            ref={logoInputRef}
            type="file"
            accept=".png,.svg,image/png,image/svg+xml"
            className={styles.skrivenInput}
            onChange={onBiranjeLogoFajla}
          />
          {greskaLogo && (
            <p className={styles.greska} role="alert">
              {greskaLogo}
            </p>
          )}
        </div>
        <NavRow onBack={() => void goBackAction(2)} loading={uToku} loadingLabel="Čuvam podatke..." />
      </form>
    </OnboardingShell>
  );
}
