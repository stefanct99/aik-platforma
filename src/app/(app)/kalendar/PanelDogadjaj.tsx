// Panel "Dodaj događaj"/"Izmeni događaj" (Korak 10f-6, zadatak C) - isti PanelDetalja kao Podsetnici
// (desktop bočni panel, telefon donji list; scrim/Esc/fokus/URL su već rešeni tamo). ZA RAZLIKU od
// PanelPodsetnici.tsx (plain async + router.push), ovde se koristi useActionState + <form action> sa
// redirect() NA SERVERU (actions.ts) - isti razlog kao DijalogOznaciMesecPlacenom/oznaciMesecPlacenimAction
// (bug iz 10f-3b): datum događaja se MOŽE promeniti pri izmeni, pa se mesec/dan na koji se vraćamo računa
// tek POSLE snimanja, iz sačuvanog datuma - klijentski router.push u useEffect-u bi mogao da zakasni za
// revalidatePath (ista trka kao u tom bagu).
"use client";

import { useActionState, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import dugmeStyles from "@/components/ui/Button.module.css";
import { Polje } from "@/components/ui/Polje";
import { IkonaX, IkonaKalendar, IkonaUpozorenje } from "@/components/ui/icons";
import { formatDatumSrpski } from "@/lib/datum";
import { NASLOV_MAX_DUZINA, NAPOMENA_MAX_DUZINA } from "@/lib/kalendar";
import { kreirajDogadjajAction, izmeniDogadjajAction, type DogadjajFormStanje } from "./actions";
import { DijalogObrisiDogadjaj } from "./DijalogObrisiDogadjaj";
import type { Pogled, ListaFilter } from "./KalendarEkran";
import styles from "./PanelDogadjaj.module.css";

const POCETNO_STANJE: DogadjajFormStanje = { greska: null };

export function PanelDogadjaj({
  vrsta,
  rezim,
  zatvoriHref,
  pogled,
  filter,
  podaci,
  podrazumevaniDatum,
}: {
  vrsta: "drawer" | "sheet";
  rezim: "dodaj" | "izmeni";
  zatvoriHref: string;
  pogled: Pogled;
  filter: ListaFilter;
  /** Postojeći događaj (rezim "izmeni") - naslov/datum/napomena za prefil. */
  podaci?: { id: string; naslov: string; datum: Date; napomena: string | null };
  /** Podrazumevani datum (rezim "dodaj") - izabrani dan u kalendaru, ili današnji (zadatak). */
  podrazumevaniDatum?: Date;
}) {
  const action =
    rezim === "izmeni"
      ? izmeniDogadjajAction.bind(null, podaci!.id, pogled, filter)
      : kreirajDogadjajAction.bind(null, pogled, filter);
  const [stanje, formAction, uToku] = useActionState(action, POCETNO_STANJE);

  const [naslov, setNaslov] = useState(podaci?.naslov ?? "");
  const [datumTekst, setDatumTekst] = useState(formatDatumSrpski(podaci?.datum ?? podrazumevaniDatum ?? new Date()));
  const [napomena, setNapomena] = useState(podaci?.napomena ?? "");
  const [obrisiOtvoreno, setObrisiOtvoreno] = useState(false);

  const greskaElement = stanje.greska && (
    <span className={styles.greska}>
      <IkonaUpozorenje size={14} />
      {stanje.greska}
    </span>
  );

  const polja = (
    <>
      <Polje
        label="Naslov"
        id={`${vrsta}-naslov-dogadjaj`}
        name="naslov"
        value={naslov}
        onChange={(dogadjaj: ChangeEvent<HTMLInputElement>) => setNaslov(dogadjaj.target.value)}
        placeholder="Npr. Sastanak sa knjigovođom"
        maxLength={NASLOV_MAX_DUZINA}
        className={styles.poljeDogadjaja}
        disabled={uToku}
      />
      <Polje
        label="Datum"
        id={`${vrsta}-datum-dogadjaj`}
        name="datum"
        type="text"
        inputMode="numeric"
        value={datumTekst}
        onChange={(dogadjaj: ChangeEvent<HTMLInputElement>) =>
          setDatumTekst(dogadjaj.target.value.replace(/[^0-9.]/g, ""))
        }
        placeholder="dd.mm.gggg."
        desno={<IkonaKalendar size={20} />}
        className={styles.poljeDogadjaja}
        disabled={uToku}
      />
      <div className={styles.poljeNapomena}>
        <label htmlFor={`${vrsta}-napomena-dogadjaj`}>Napomena (neobavezno)</label>
        <textarea
          id={`${vrsta}-napomena-dogadjaj`}
          name="napomena"
          value={napomena}
          onChange={(dogadjaj) => setNapomena(dogadjaj.target.value)}
          maxLength={NAPOMENA_MAX_DUZINA}
          className={vrsta === "drawer" ? styles.textarea : `${styles.textarea} ${styles.textareaTelefon}`}
          disabled={uToku}
        />
      </div>
    </>
  );

  return (
    <>
      {vrsta === "drawer" && (
        <div className={styles.zaglavlje}>
          <h2 className={styles.naslov}>{rezim === "izmeni" ? "Izmeni događaj" : "Dodaj događaj"}</h2>
          <Link href={zatvoriHref} className={styles.dugmeX} aria-label="Zatvori">
            <IkonaX size={18} />
          </Link>
        </div>
      )}
      <form action={formAction} className={styles.formaCelina}>
        <div className={vrsta === "drawer" ? styles.telo : `${styles.telo} ${styles.teloList}`}>
          {vrsta === "sheet" && (
            <h2 className={styles.naslovList}>{rezim === "izmeni" ? "Izmeni događaj" : "Dodaj događaj"}</h2>
          )}
          {polja}
          {vrsta === "sheet" && (
            <>
              {greskaElement}
              <Button type="submit" varijanta="primarno" className={styles.dugmePunaSirina} disabled={uToku}>
                {uToku ? "Čuvam..." : "Sačuvaj"}
              </Button>
              {rezim === "izmeni" && (
                <button
                  type="button"
                  className={styles.obrisiLink}
                  onClick={() => setObrisiOtvoreno(true)}
                  disabled={uToku}
                >
                  Obriši događaj
                </button>
              )}
            </>
          )}
        </div>
        {vrsta === "drawer" && (
          <div className={styles.podnozje}>
            {greskaElement}
            <Link
              href={zatvoriHref}
              className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugmeMali} ${styles.linkDugme}`}
            >
              Odustani
            </Link>
            <Button type="submit" varijanta="primarno" className={styles.dugmeMali} disabled={uToku}>
              {uToku ? "Čuvam..." : "Sačuvaj"}
            </Button>
          </div>
        )}
      </form>
      {obrisiOtvoreno && podaci && (
        <DijalogObrisiDogadjaj
          id={podaci.id}
          naslov={podaci.naslov}
          zatvoriHref={zatvoriHref}
          onClose={() => setObrisiOtvoreno(false)}
        />
      )}
    </>
  );
}
