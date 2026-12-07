"use client";

// "Šta da uradim?" (Mb6/PhMb6, Korak "Mejlovi banke 5", zadatak tačka A) - tri opcije za priliv koji AI
// nije mogao da poveže sa fakturom. Opcija 2 (polje "Faktura") NIJE u frejmu - izvedena je iz opcije 1
// (isti stil), prijavljeno korisniku u izveštaju.
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { IkonaChevronDole } from "@/components/ui/icons";
import { formatNovacPunoKod } from "@/lib/money";
import { kreirajKlijentaIzMejlaAction, ignorisiMejlAction, poveziSaPostojecomFakturomAction } from "./actions";
import kartice from "./DetaljKartice.module.css";
import styles from "./StaDaUradimKartica.module.css";

export type FakturaZaIzbor = { id: string; number: string; clientName: string; amount: number };

type Opcija = "faktura" | "postojeca" | "ignorisano";

const NOVI_KLIJENT = "__novi__";

export function StaDaUradimKartica({
  mejlId,
  currency,
  posiljalac,
  klijenti,
  fakture,
}: {
  mejlId: string;
  currency: string;
  posiljalac: string;
  klijenti: { id: string; name: string }[];
  fakture: FakturaZaIzbor[];
}) {
  const router = useRouter();
  // Ispravka (novootkriveni bag, tačka 3): ova kartica se renderuje DVA PUTA istovremeno (desktop i
  // telefon, isti princip kao ostatak koraka - vidljivost preko CSS @media), svaka sa svojim useState. Fiksni
  // name="staDaUradim" je pravio JEDNU nativnu radio-grupu preko oba primerka (name grupiše po celom
  // dokumentu, ne po React komponenti), pa je klik u vidljivom primerku nativno raskidao .checked u
  // nevidljivom i obrnuto - mejlId je isti za oba primerka (ISTI mejl), ne pomaže. useId() daje stabilan
  // string JEDINSTVEN po montiranom primerku (SSR-bezbedan), name ispod se pravi od njega.
  const radioGroupId = useId();
  const postojeciKlijent = klijenti.find((k) => k.name.trim().toLowerCase() === posiljalac.trim().toLowerCase());
  const opcijeKlijenta = postojeciKlijent
    ? klijenti
    : [{ id: NOVI_KLIJENT, name: `${posiljalac} (novi klijent)` }, ...klijenti];

  const [opcija, setOpcija] = useState<Opcija>("faktura");
  const [klijentId, setKlijentId] = useState(postojeciKlijent?.id ?? NOVI_KLIJENT);
  const [fakturaId, setFakturaId] = useState(fakture[0]?.id ?? "");
  const [uToku, setUToku] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  async function naNastavi() {
    setGreska(null);
    setUToku(true);
    try {
      if (opcija === "faktura") {
        if (klijentId === NOVI_KLIJENT) {
          const rezultat = await kreirajKlijentaIzMejlaAction(mejlId, posiljalac);
          if (!rezultat.ok) {
            setGreska(rezultat.greska);
            return;
          }
          router.push(`/fakture/nova?mejlBanke=${mejlId}&klijent=${rezultat.clientId}`);
        } else {
          router.push(`/fakture/nova?mejlBanke=${mejlId}&klijent=${klijentId}`);
        }
        return;
      }
      if (opcija === "postojeca") {
        if (!fakturaId) {
          setGreska("Izaberi fakturu.");
          return;
        }
        const rezultat = await poveziSaPostojecomFakturomAction(mejlId, fakturaId);
        if (!rezultat.ok) {
          setGreska(rezultat.greska);
          return;
        }
        router.refresh();
        return;
      }
      const rezultat = await ignorisiMejlAction(mejlId);
      if (!rezultat.ok) {
        setGreska(rezultat.greska);
        return;
      }
      router.refresh();
    } finally {
      setUToku(false);
    }
  }

  return (
    <div className={kartice.kartica} data-testid="sta-da-uradim-kartica">
      <div className={kartice.naslovRed}>
        <span className={kartice.naslov}>Šta da uradim?</span>
      </div>

      <label
        className={`${styles.opcija} ${opcija === "faktura" ? styles.opcijaIzabrana : ""}`}
        data-testid="opcija-faktura"
      >
        <input
          type="radio"
          name={`staDaUradim-${radioGroupId}`}
          className={styles.radio}
          checked={opcija === "faktura"}
          onChange={() => setOpcija("faktura")}
        />
        <div className={styles.sadrzaj}>
          <span className={styles.naslovOpcije}>Napravi fakturu za ovaj priliv</span>
          <span className={styles.opisOpcije}>Izaberi klijenta, a ostalo popunjavam iz njegovog profila.</span>
          {opcija === "faktura" && (
            <div className={styles.poljeOmot}>
              <span className={styles.labela}>Klijent</span>
              <div className={styles.selectOmot}>
                <select
                  className={styles.select}
                  data-testid="izbor-klijenta"
                  value={klijentId}
                  onChange={(e) => setKlijentId(e.target.value)}
                >
                  {opcijeKlijenta.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
                <span className={styles.selectStrelica}>
                  <IkonaChevronDole size={16} />
                </span>
              </div>
            </div>
          )}
        </div>
      </label>

      <label
        className={`${styles.opcija} ${opcija === "postojeca" ? styles.opcijaIzabrana : ""}`}
        data-testid="opcija-postojeca"
      >
        <input
          type="radio"
          name={`staDaUradim-${radioGroupId}`}
          className={styles.radio}
          checked={opcija === "postojeca"}
          onChange={() => setOpcija("postojeca")}
        />
        <div className={styles.sadrzaj}>
          <span className={styles.naslovOpcije}>Poveži sa postojećom fakturom</span>
          <span className={styles.opisOpcije}>Izaberi neku od faktura koje čekaju uplatu.</span>
          {opcija === "postojeca" && (
            <div className={styles.poljeOmot}>
              <span className={styles.labela}>Faktura</span>
              {fakture.length > 0 ? (
                <div className={styles.selectOmot}>
                  <select
                    className={styles.select}
                    data-testid="izbor-fakture"
                    value={fakturaId}
                    onChange={(e) => setFakturaId(e.target.value)}
                  >
                    {fakture.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.number} · {f.clientName} · {formatNovacPunoKod(f.amount, currency)}
                      </option>
                    ))}
                  </select>
                  <span className={styles.selectStrelica}>
                    <IkonaChevronDole size={16} />
                  </span>
                </div>
              ) : (
                <span className={styles.napomena}>Nema faktura u ovoj valuti koje čekaju uplatu.</span>
              )}
            </div>
          )}
        </div>
      </label>

      <label
        className={`${styles.opcija} ${opcija === "ignorisano" ? styles.opcijaIzabrana : ""}`}
        data-testid="opcija-ignorisano"
      >
        <input
          type="radio"
          name={`staDaUradim-${radioGroupId}`}
          className={styles.radio}
          checked={opcija === "ignorisano"}
          onChange={() => setOpcija("ignorisano")}
        />
        <div className={styles.sadrzaj}>
          <span className={styles.naslovOpcije}>Nije moj priliv</span>
          <span className={styles.opisOpcije}>Ignorišem mejl i ne šaljem ništa banci.</span>
        </div>
      </label>

      {greska && <span className={styles.greska}>{greska}</span>}

      <div className={styles.podnozje}>
        <Button
          type="button"
          varijanta="primarno"
          className={styles.dugmeNastavi}
          disabled={uToku}
          onClick={naNastavi}
          data-testid="nastavi-pomoc"
        >
          {uToku ? "Sačekaj..." : "Nastavi"}
        </Button>
      </div>
    </div>
  );
}
