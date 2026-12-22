// Poništavanje uvoza (zadatak "Poništavanje uvoza podataka") - prozori PovP (potvrda) i PovR (rezultat)
// iz referenca/povezivanje-uvoz/dizajn/, kao JEDAN dijalog sa unutrašnjim korakom ("potvrda" -> "rezultat")
// - isti Modal ostaje otvoren (frame ih crta kao dva odvojena snimka, ali iz zadatka: "Dugme 'U redu'
// osvežava stranicu" posle potvrde - nema razloga da se dijalog zatvara i ponovo otvara između koraka).
// Dugme se onemogućava dok zahtev traje (zadatak) preko useTransition, isti princip kao
// generisiNoviToken/promeniSinhronizaciju u PovezivanjeTab.tsx (nema polja forme ovde, zato useTransition
// umesto useActionState - taj obrazac je za formu sa greškama po polju, kao OznaciPlacenomDialog).
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { IkonaKvacica } from "@/components/ui/icons";
import { pregledajPonistavanjeUvozaAction, izvrsiPonistavanjeUvozaAction } from "./actions";
import {
  porukaUvozOdKratko,
  porukaObrisano,
  porukaOstalo,
  type PregledPonistavanjaUvoza,
  type RezultatPonistavanjaUvoza,
} from "@/lib/uvoz-podataka/uvoz-ponisti-tekst";
import styles from "./PonistiUvozDialog.module.css";

type PregledSpreman = Extract<PregledPonistavanjaUvoza, { ok: true; vecPonisteno: false }>;
type RezultatUspesan = Extract<RezultatPonistavanjaUvoza, { ok: true; vecPonisteno: false }>;

export function PonistiUvozDialog({ importBatchId, onClose }: { importBatchId: string; onClose: () => void }) {
  const router = useRouter();
  const [pregled, setPregled] = useState<PregledSpreman | null>(null);
  const [rezultat, setRezultat] = useState<RezultatUspesan | null>(null);
  const [greska, setGreska] = useState<string | null>(null);
  const [izvrsavanje, pokreni] = useTransition();

  useEffect(() => {
    let otkazano = false;
    pregledajPonistavanjeUvozaAction(importBatchId).then((r) => {
      if (otkazano) return;
      if (!r.ok) {
        setGreska(r.razlog);
      } else if (r.vecPonisteno) {
        // Dupli klik/druga kartica - uvoz je u međuvremenu već poništen, nema šta da se potvrdi.
        onClose();
        router.refresh();
      } else {
        setPregled(r);
      }
    });
    return () => {
      otkazano = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importBatchId]);

  function potvrdi() {
    pokreni(async () => {
      const r = await izvrsiPonistavanjeUvozaAction(importBatchId);
      if (!r.ok) {
        setGreska(r.razlog);
      } else if (r.vecPonisteno) {
        onClose();
        router.refresh();
      } else {
        setRezultat(r);
      }
    });
  }

  function zatvoriPosleRezultata() {
    onClose();
    router.refresh();
  }

  if (greska) {
    return (
      <Modal naslov="Poništavanje nije uspelo" onClose={onClose} sirina={560} radijus={20} padding={32}>
        <div className={styles.telo}>
          <p className={styles.tekst}>{greska}</p>
          <div className={styles.dugmadJedno}>
            <Button varijanta="primarno" onClick={onClose}>
              U redu
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  if (rezultat) {
    const drugaRecenica = porukaOstalo(rezultat.ostaloBrojStavki);
    return (
      <Modal
        naslov={
          <span className={styles.naslovSaIkonicom}>
            <span className={styles.ikonicaKrug}>
              <IkonaKvacica size={20} />
            </span>
            Uvoz je poništen
          </span>
        }
        onClose={zatvoriPosleRezultata}
        sirina={560}
        radijus={20}
        padding={32}
      >
        <div className={styles.telo}>
          <p className={styles.tekst}>{porukaObrisano(rezultat.obrisano)}</p>
          {drugaRecenica && <p className={styles.tekstPriguseno}>{drugaRecenica}</p>}
          <div className={styles.dugmadJedno}>
            <Button varijanta="primarno" onClick={zatvoriPosleRezultata}>
              U redu
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal naslov="Poništiti uvoz?" onClose={onClose} sirina={560} radijus={20} padding={32}>
      <div className={styles.telo}>
        {!pregled ? (
          <p className={styles.tekst}>Učitavam...</p>
        ) : (
          <>
            <p className={styles.tekst}>
              {porukaUvozOdKratko(pregled.datumZavrsetka)} Brišem samo ono što nisi menjao posle uvoza.
            </p>
            <div className={styles.grupa}>
              <span className={styles.grupaNaslov}>Biće obrisano</span>
              <div className={styles.listaBrojeva}>
                <div className={styles.redBroja}>
                  <span>Fakture</span>
                  <span className={styles.redBrojaVrednost}>{pregled.biceObrisano.fakture}</span>
                </div>
                <div className={styles.redBroja}>
                  <span>Uplate i prihodi iz njih</span>
                  <span className={styles.redBrojaVrednost}>{pregled.biceObrisano.uplate}</span>
                </div>
                <div className={styles.redBroja}>
                  <span>Ponavljajuće fakture</span>
                  <span className={styles.redBrojaVrednost}>{pregled.biceObrisano.ponavljajuce}</span>
                </div>
              </div>
            </div>
            {pregled.ostaje.length > 0 && (
              <div className={styles.grupa}>
                <span className={styles.grupaNaslov}>Ostaje, jer si ih menjao</span>
                <div className={styles.listaBrojeva}>
                  {pregled.ostaje.map((stavka) => (
                    <div className={styles.redBroja} key={stavka.razlog}>
                      <span>{stavka.razlog}</span>
                      <span className={styles.redBrojaVrednost}>{stavka.broj}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <p className={styles.tekstPriguseno}>
              Obrisane uplate nestaju i iz knjige prihoda i iz obračuna limita.
            </p>
          </>
        )}
        <div className={styles.dugmad}>
          <Button varijanta="sekundarno" disabled={izvrsavanje} onClick={onClose}>
            Odustani
          </Button>
          <Button varijanta="primarno" disabled={!pregled || izvrsavanje} onClick={potvrdi}>
            {izvrsavanje ? "Poništavam..." : "Poništi uvoz"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
