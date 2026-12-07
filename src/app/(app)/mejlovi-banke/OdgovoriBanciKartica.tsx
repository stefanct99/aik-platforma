"use client";

// "Odgovori banci" (Mb7/PhMb7, Korak "Mejlovi banke 5", zadatak tačka B) - prilog i tekst, adresa dolazi
// SAMO sa servera (replyTo je prikazan, ne i menjan ovde - "korisnik je ne menja i ne šalje je iz forme").
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { IkonaFajl, IkonaKanta, IkonaUpload } from "@/components/ui/icons";
import { useAutoResizeTextarea } from "@/app/mejlovi-banke/[id]/odobri/useAutoResizeTextarea";
import { NAJVECA_VELICINA_PRILOGA, NAJVECI_BROJ_PRILOGA } from "@/lib/mejl-banke-pomoc";
import { posaljiOdgovorBanciAction } from "./actions";
import kartice from "./DetaljKartice.module.css";
import styles from "./OdgovoriBanciKartica.module.css";

export function OdgovoriBanciKartica({
  mejlId,
  replyTo,
  podrazumevaniTekst,
}: {
  mejlId: string;
  replyTo: string;
  podrazumevaniTekst: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [tekst, setTekst] = useState(podrazumevaniTekst);
  const [fajlovi, setFajlovi] = useState<File[]>([]);
  const [greskaTeksta, setGreskaTekstaState] = useState<string | null>(null);
  const [greskaPriloga, setGreskaPriloga] = useState<string | null>(null);
  const [opstaGreska, setOpstaGreska] = useState<string | null>(null);
  const [uToku, setUToku] = useState(false);

  const porukaRef = useAutoResizeTextarea(tekst);

  function dodajFajlove(novi: FileList | null) {
    if (!novi || novi.length === 0) return;
    setGreskaPriloga(null);
    const preostalo = NAJVECI_BROJ_PRILOGA - fajlovi.length;
    if (preostalo <= 0) {
      setGreskaPriloga(`Najviše ${NAJVECI_BROJ_PRILOGA} priloga po odgovoru.`);
      return;
    }
    const svi = Array.from(novi);
    const preveliki = svi.find((f) => f.size > NAJVECA_VELICINA_PRILOGA);
    if (preveliki) {
      setGreskaPriloga(`"${preveliki.name}" je preko 10 MB, nije dodat.`);
      return;
    }
    setFajlovi((trenutni) => [...trenutni, ...svi.slice(0, preostalo)]);
    if (svi.length > preostalo) setGreskaPriloga(`Najviše ${NAJVECI_BROJ_PRILOGA} priloga po odgovoru.`);
  }

  function ukloniFajl(i: number) {
    setFajlovi((trenutni) => trenutni.filter((_, idx) => idx !== i));
    setGreskaPriloga(null);
  }

  async function naPosalji() {
    setGreskaTekstaState(null);
    setGreskaPriloga(null);
    setOpstaGreska(null);
    setUToku(true);
    try {
      const fd = new FormData();
      fd.set("tekst", tekst);
      for (const f of fajlovi) fd.append("prilog", f);

      const rezultat = await posaljiOdgovorBanciAction(mejlId, fd);
      if (!rezultat.ok) {
        if ("errors" in rezultat) {
          setGreskaTekstaState(rezultat.errors.tekst ?? null);
          setGreskaPriloga(rezultat.errors.prilozi ?? null);
        } else {
          setOpstaGreska(rezultat.opstaGreska);
        }
        return;
      }
      router.refresh();
    } finally {
      setUToku(false);
    }
  }

  return (
    <div className={kartice.kartica} data-testid="odgovori-banci-kartica">
      <div className={kartice.naslovRed}>
        <span className={kartice.naslov}>Odgovori banci</span>
      </div>

      {opstaGreska && <span className={styles.greska}>{opstaGreska}</span>}

      <label className={styles.dropzone}>
        <input
          ref={inputRef}
          type="file"
          className={styles.inputFajl}
          accept=".pdf,.jpg,.jpeg,.png"
          multiple
          data-testid="unos-priloga"
          onChange={(e) => {
            dodajFajlove(e.target.files);
            e.target.value = "";
          }}
        />
        <span className={styles.dropzoneIkona}>
          <IkonaUpload size={22} />
        </span>
        Priloži dokument
        <span className={styles.dropzonePomocni}>Na primer ugovor ili faktura</span>
      </label>
      {greskaPriloga && <span className={styles.greska}>{greskaPriloga}</span>}

      {fajlovi.map((f, i) => (
        <div key={`${f.name}-${i}`} className={styles.prilogRed} data-testid="prilog-red">
          <span className={styles.prilogIkona}>
            <IkonaFajl size={18} />
          </span>
          <span className={styles.prilogNaziv}>{f.name}</span>
          <button type="button" className={styles.ukloniDugme} onClick={() => ukloniFajl(i)} aria-label={`Ukloni ${f.name}`}>
            <IkonaKanta size={16} />
          </button>
        </div>
      ))}

      <div className={styles.poljeOmot}>
        <span className={styles.labela}>Odgovor banci</span>
        <textarea
          ref={porukaRef}
          className={styles.tekstualnoPolje}
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          data-testid="tekst-odgovora"
        />
        {greskaTeksta && <span className={styles.greska}>{greskaTeksta}</span>}
        <span className={styles.pomocniTekst}>Odgovor šaljem na {replyTo}, kako piše u mejlu.</span>
      </div>

      <div className={styles.podnozje}>
        <Button
          type="button"
          varijanta="primarno"
          className={styles.dugmePosalji}
          disabled={uToku}
          onClick={naPosalji}
          data-testid="posalji-odgovor"
        >
          {uToku ? "Šaljem..." : "Pošalji odgovor"}
        </Button>
      </div>
    </div>
  );
}
