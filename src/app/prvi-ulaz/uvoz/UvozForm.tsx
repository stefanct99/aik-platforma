"use client";

import { useRef, useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { IkonaFajl, IkonaKvacica, IkonaUpload, IkonaUpozorenje, IkonaX } from "@/components/ui/icons";
import { NavRow } from "../NavRow";
import { UvozKorak } from "./UvozKorak";
import { dodajFajlAction, nastaviNaPregledAction, ukloniFajlAction } from "./actions";
import prviUlazStyles from "../PrviUlaz.module.css";
import styles from "./Uvoz.module.css";

type FajlRed = {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: string; // "cita_se" | "procitano" | "greska"
  errorMessage: string | null;
};

const NAJVISE_FAJLOVA = 10;

function formatVelicinu(bajtova: number): string {
  const kb = bajtova / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}

// Ekran "ubacivanje fajlova" (BgIm11/12, PhBgIm11/12 - zadatak tačka 1). Svaki fajl se šalje u
// SOPSTVENOM pozivu servera (ne svi odjednom u jednom FormData-u) - isti razlog kao TaxDocumentUpload
// (DodajResenjeForm.tsx): granica tela zahteva (21mb) mora pokriti NAJVEĆI pojedinačan fajl (20MB), ne
// zbir više fajlova.
export function UvozForm({ batchId, pocetniFajlovi }: { batchId: string; pocetniFajlovi: FajlRed[] }) {
  const router = useRouter();
  const [fajlovi, setFajlovi] = useState<FajlRed[]>(pocetniFajlovi);
  const [prevlaci, setPrevlaci] = useState(false);
  const [greskaGranice, setGreskaGranice] = useState<string | null>(null);
  const [uToku, pokreni] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const bareJedanProcitan = fajlovi.some((f) => f.status === "procitano");

  async function posaljiFajlove(izabrani: File[]) {
    setGreskaGranice(null);
    if (fajlovi.length + izabrani.length > NAJVISE_FAJLOVA) {
      setGreskaGranice(`Najviše ${NAJVISE_FAJLOVA} fajlova odjednom.`);
      return;
    }
    for (const fajl of izabrani) {
      const privremeniId = `privremeno-${crypto.randomUUID()}`;
      setFajlovi((trenutni) => [
        ...trenutni,
        { id: privremeniId, fileName: fajl.name, sizeBytes: fajl.size, status: "cita_se", errorMessage: null },
      ]);
      const formData = new FormData();
      formData.set("file", fajl);
      const rezultat = await dodajFajlAction(batchId, formData);
      if (!rezultat.ok) {
        setFajlovi((trenutni) => trenutni.filter((f) => f.id !== privremeniId));
        setGreskaGranice(rezultat.razlog);
        continue;
      }
      setFajlovi((trenutni) => trenutni.map((f) => (f.id === privremeniId ? rezultat.fajl : f)));
    }
  }

  function onBiranjeFajlova(e: React.ChangeEvent<HTMLInputElement>) {
    const izabrani = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (izabrani.length > 0) void posaljiFajlove(izabrani);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setPrevlaci(false);
    const izabrani = Array.from(e.dataTransfer.files ?? []);
    if (izabrani.length > 0) void posaljiFajlove(izabrani);
  }

  async function ukloni(fileId: string) {
    setFajlovi((trenutni) => trenutni.filter((f) => f.id !== fileId));
    await ukloniFajlAction(batchId, fileId);
  }

  return (
    <UvozKorak
      naslov="Uvezi svoje podatke"
      podnaslov="Ubaci fakture, izvode iz banke ili staru knjigu prihoda. Ja pročitam sve što je iz ove godine."
    >
      <div
        className={`${styles.dropzona} ${prevlaci ? styles.dropzonaAktivna : ""}`}
        onDrop={onDrop}
        onDragOver={(e) => {
          e.preventDefault();
          setPrevlaci(true);
        }}
        onDragLeave={() => setPrevlaci(false)}
      >
        <span className={styles.dropzonaIkona}>
          <IkonaUpload size={26} />
        </span>
        <span className={styles.dropzonaNaslov}>Prevuci fajlove ovde ili izaberi</span>
        <span className={styles.dropzonaPomoc}>Excel, CSV ili PDF</span>
        <Button type="button" varijanta="sekundarno" onClick={() => inputRef.current?.click()}>
          Izaberi fajlove
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".xlsx,.csv,.pdf"
          className={styles.skrivenInput}
          onChange={onBiranjeFajlova}
        />
      </div>

      {greskaGranice && (
        <span className={prviUlazStyles.podnaslov} role="alert">
          <IkonaUpozorenje size={16} /> {greskaGranice}
        </span>
      )}

      {fajlovi.length > 0 && (
        <div className={styles.listaFajlova} data-testid="uvoz-lista-fajlova">
          {fajlovi.map((f) => (
            <div key={f.id} className={styles.redFajla} data-testid="uvoz-red-fajla">
              <IkonaFajl size={18} className={styles.redFajlaIkona} />
              <span className={styles.redFajlaInfo}>
                <span className={styles.redFajlaNaziv}>{f.fileName}</span>
                <span className={styles.redFajlaVelicina}>{formatVelicinu(f.sizeBytes)}</span>
              </span>
              <span className={styles.redFajlaStatus}>
                {f.status === "procitano" ? (
                  <>
                    <IkonaKvacica size={16} />
                    Pročitano
                  </>
                ) : f.status === "greska" ? (
                  <span className={styles.redFajlaStatusGreska}>
                    <IkonaUpozorenje size={16} />
                    {f.errorMessage ?? "Greška pri čitanju."}
                  </span>
                ) : (
                  <>
                    <div className={styles.redFajlaTrakaOmot}>
                      <div className={styles.redFajlaTraka} style={{ width: "60%" }} />
                    </div>
                    Čitam
                  </>
                )}
              </span>
              <button
                type="button"
                className={styles.redFajlaUkloni}
                aria-label={`Ukloni ${f.fileName}`}
                onClick={() => void ukloni(f.id)}
              >
                <IkonaX size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          pokreni(async () => nastaviNaPregledAction(batchId));
        }}
      >
        <NavRow onBack={() => router.push("/prvi-ulaz/pocetak")} loading={uToku} nextDisabled={!bareJedanProcitan} />
      </form>
    </UvozKorak>
  );
}
