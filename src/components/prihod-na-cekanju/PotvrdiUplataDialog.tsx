// Dijalog "Stigla je uplata?" (zadatak "Prihod na čekanju", frejmovi PnD1/PnD2/PhPnD1/PhPnD2) - JEDNA
// deljena komponenta, otvara se identično sa Početne ("Šta čeka tebe"), iz zvonca i iz Knjige prihoda
// (zadatak tačka 3: "Klik na 'Potvrdi'... otvara isti dijalog"). Datum uplate je tekstualno polje
// ("dd.mm.gggg.", isti obrazac kao OznaciPlacenomDialog/Polje) - kurs/preostalo se ponovo učitavaju sa
// servera svaki put kad korisnik promeni datum (pregledPotvrdeUplateAction), nikad se ne računaju na
// klijentu (iznos/kurs nikad ne dolaze od klijenta ka serveru pri potvrdi - samo datum, server sve ostalo
// učitava sam iz baze/NBS).
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Polje } from "@/components/ui/Polje";
import { IkonaKalendar } from "@/components/ui/icons";
import { formatDatumSrpski } from "@/lib/datum";
import {
  pregledPotvrdeUplateAction,
  potvrdiUplatuAction,
} from "@/app/(app)/actions";
import type { PregledPotvrdeUplate } from "@/lib/prihod-na-cekanju-db";
import styles from "./PotvrdiUplataDialog.module.css";

export function PotvrdiUplataDialog({
  incomeId,
  onClose,
  onConfirmed,
}: {
  incomeId: string;
  onClose: () => void;
  onConfirmed?: () => void;
}) {
  const router = useRouter();
  const [datumTekst, setDatumTekst] = useState(() => formatDatumSrpski(new Date()));
  // Pregled vezan za KLJUČ (incomeId+datum) koji ga je učitao - umesto odvojenog "ucitava" bool-a koji bi
  // se sinhrono postavljao u efektu (react-hooks/set-state-in-effect), "da li se učitava" se IZVODI
  // upoređivanjem trenutnog ključa sa ključem poslednjeg učitanog rezultata.
  const [stanje, setStanje] = useState<{ kljuc: string; pregled: PregledPotvrdeUplate } | null>(null);
  const [potvrdjujem, setPotvrdjujem] = useState(false);
  const [greskaPotvrde, setGreskaPotvrde] = useState<string | null>(null);

  const trenutniKljuc = `${incomeId}|${datumTekst}`;
  const ucitava = stanje?.kljuc !== trenutniKljuc;
  const pregled = stanje?.kljuc === trenutniKljuc ? stanje.pregled : null;

  useEffect(() => {
    let otkazano = false;
    void pregledPotvrdeUplateAction(incomeId, datumTekst).then((rezultat) => {
      if (otkazano) return;
      setStanje({ kljuc: `${incomeId}|${datumTekst}`, pregled: rezultat });
    });
    return () => {
      otkazano = true;
    };
  }, [incomeId, datumTekst]);

  async function potvrdi() {
    setPotvrdjujem(true);
    setGreskaPotvrde(null);
    const rezultat = await potvrdiUplatuAction(incomeId, datumTekst);
    if (!rezultat.ok) {
      setGreskaPotvrde(rezultat.razlog);
      setPotvrdjujem(false);
      return;
    }
    onConfirmed?.();
    router.refresh();
    onClose();
  }

  const podaci = pregled?.ok ? pregled.podaci : null;
  const pregledGreska = pregled && !pregled.ok ? pregled.razlog : null;

  return (
    <Modal
      naslov="Stigla je uplata?"
      onClose={potvrdjujem ? undefined : onClose}
      sirina={560}
      radijus={20}
      padding="32px 32px 28px"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        <p className={styles.opis}>Potvrdi i upisujem je u knjigu prihoda. Tek tada ulazi u limit.</p>

        {podaci && (
          <div className={styles.kartica}>
            <div className={styles.red}>
              <span className={styles.redLabela}>Faktura</span>
              <span className={styles.redVrednost}>{podaci.brojFakture ?? "–"}</span>
            </div>
            <div className={styles.red}>
              <span className={styles.redLabela}>Klijent</span>
              <span className={styles.redVrednost}>{podaci.klijentIme}</span>
            </div>
            <div className={styles.red}>
              <span className={styles.redLabela}>Iznos</span>
              <span className={styles.redVrednost}>{podaci.iznosFormatiran}</span>
            </div>
          </div>
        )}

        <Polje
          label="Datum uplate"
          name="datumUplate"
          value={datumTekst}
          onChange={(dogadjaj) => setDatumTekst(dogadjaj.target.value)}
          placeholder="dd.mm.gggg."
          disabled={potvrdjujem}
          desno={<IkonaKalendar size={18} style={{ color: "var(--color-text-muted)" }} />}
        />

        {podaci && (
          <div className={styles.kartica}>
            <div className={styles.red}>
              <span className={styles.redLabela}>Srednji kurs NBS na taj dan</span>
              <span className={styles.redVrednost}>{podaci.kursFormatiran ?? "–"}</span>
            </div>
            <div className={styles.red}>
              <span className={styles.redLabela}>U dinarima</span>
              <span className={styles.redVrednost}>{podaci.dinariFormatiran ?? "–"}</span>
            </div>
          </div>
        )}

        {podaci && (
          <p className={styles.preostalo}>Posle potvrde do limita ostaje {podaci.preostaloFormatiran}.</p>
        )}

        {pregledGreska && !ucitava && <p className={styles.greska}>{pregledGreska}</p>}
        {greskaPotvrde && <p className={styles.greska}>{greskaPotvrde}</p>}

        <div className={styles.dugmad}>
          <Button type="button" varijanta="sekundarno" disabled={potvrdjujem} onClick={onClose}>
            Još nije stigla
          </Button>
          <Button type="button" varijanta="primarno" disabled={potvrdjujem || ucitava} onClick={() => void potvrdi()}>
            {potvrdjujem ? "Potvrđujem..." : "Potvrdi uplatu"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
