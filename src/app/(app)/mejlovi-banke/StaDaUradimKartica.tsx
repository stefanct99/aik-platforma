"use client";

// "Šta da uradim?" (Mb6/PhMb6, Korak "Mejlovi banke 5", zadatak tačka A) - tri opcije za priliv koji AI
// nije mogao da poveže sa fakturom. Opcija 2 (polje "Faktura") NIJE u frejmu - izvedena je iz opcije 1
// (isti stil), prijavljeno korisniku u izveštaju.
import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { IkonaChevronDole, IkonaUpozorenje } from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import type { OtvorenaFakturaZaPovezivanje } from "@/lib/invoices";
import { rasporediFaktureZaPovezivanje, type OznakaPoklapanja } from "@/lib/povezivanje-priliva";
import { kreirajKlijentaIzMejlaAction, ignorisiMejlAction, poveziSaPostojecomFakturomAction } from "./actions";
import kartice from "./DetaljKartice.module.css";
import styles from "./StaDaUradimKartica.module.css";

type Opcija = "faktura" | "postojeca" | "ignorisano";

const NOVI_KLIJENT = "__novi__";

// Oznaka uz red (zadatak tačka 3, Mb20-23) - tekst po vrednosti OznakaPoklapanja (povezivanje-priliva.ts).
const NAZIV_OZNAKE: Record<Exclude<OznakaPoklapanja, null>, string> = {
  "druga-valuta": "Druga valuta",
  "isti-iznos": "Isti iznos",
  "isti-klijent": "Isti klijent",
};

// Valuta u lokativu (zadatak tačka 3: "Faktura je u dolarima, a priliv je u evrima") - samo valute koje
// aplikacija danas nudi na fakturi (InvoiceEditor.tsx: EUR/USD/RSD + GBP/CHF iz prihodi-db.ts); ako
// valuta nema naziv ovde, zadatak izričito dozvoljava oznaku valute ("u USD").
const NAZIV_VALUTE_U: Record<string, string> = {
  EUR: "evrima",
  USD: "dolarima",
  RSD: "dinarima",
  GBP: "funtama",
  CHF: "francima",
};

function uValuti(valuta: string): string {
  const naziv = NAZIV_VALUTE_U[valuta.trim().toUpperCase()];
  return naziv ? `u ${naziv}` : `u ${valuta}`;
}

export function StaDaUradimKartica({
  mejlId,
  amount,
  currency,
  posiljalac,
  klijenti,
  fakture,
  telefon = false,
}: {
  mejlId: string;
  amount: number;
  currency: string;
  posiljalac: string;
  klijenti: { id: string; name: string }[];
  fakture: OtvorenaFakturaZaPovezivanje[];
  // Korak 8e: raspored reda u listi faktura se razlikuje desktop/telefon (ne samo CSS, videti
  // StaDaUradimKartica.module.css) - roditelj (DetaljMejlaDesktop/DetaljMejlaTelefon) kaže koji.
  telefon?: boolean;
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
  // Mb20: ništa nije izabrano u listi dok korisnik ne klikne red (za razliku od starog <select>, koji je
  // podrazumevano birao prvu fakturu).
  const [fakturaId, setFakturaId] = useState("");
  const [uToku, setUToku] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  const poredjaneFakture = useMemo(
    () => rasporediFaktureZaPovezivanje({ amount, currency, posiljalac }, fakture),
    [fakture, amount, currency, posiljalac],
  );
  const izabranaFaktura = poredjaneFakture.find((f) => f.id === fakturaId);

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
          {opcija === "postojeca" &&
            (poredjaneFakture.length > 0 ? (
              <div className={styles.listaFaktura} data-testid="lista-faktura">
                {poredjaneFakture.map((f) => {
                  const izabrano = f.id === fakturaId;
                  return (
                    // div, ne label (ugnježdeni <label> u <label> opcije "Poveži sa postojećom fakturom" bi
                    // bio nevažeći HTML i nepouzdano menjao OBA radija na klik) - klik bilo gde u redu ipak
                    // bira fakturu preko onClick-a ovde, radio ostaje tastaturno dostupan.
                    <div
                      key={f.id}
                      className={`${telefon ? styles.redFaktureTelefon : styles.redFaktureDesktop} ${izabrano ? styles.redFaktureIzabran : ""}`}
                      data-testid={`faktura-red-${f.id}`}
                      onClick={() => setFakturaId(f.id)}
                    >
                      <input
                        type="radio"
                        name={`faktura-${radioGroupId}`}
                        className={styles.radio}
                        checked={izabrano}
                        onChange={() => setFakturaId(f.id)}
                      />
                      {telefon ? (
                        <div className={styles.sadrzajTelefon}>
                          <div className={styles.redTelefonGore}>
                            <span>{f.number}</span>
                            <span>{formatNovacPuno(f.amount, f.currency)}</span>
                          </div>
                          <div className={styles.redTelefonDole}>
                            <span className={styles.klijentReda}>{f.clientName}</span>
                            {f.oznaka && (
                              <span
                                className={`${styles.oznaka} ${f.oznaka === "druga-valuta" ? styles.oznakaUpozorenje : styles.oznakaNeutralna}`}
                              >
                                {NAZIV_OZNAKE[f.oznaka]}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className={styles.sadrzajDesktop}>
                          <span className={styles.brojIKlijent}>
                            {f.number} · {f.clientName}
                          </span>
                          {f.oznaka && (
                            <span
                              className={`${styles.oznaka} ${f.oznaka === "druga-valuta" ? styles.oznakaUpozorenje : styles.oznakaNeutralna}`}
                            >
                              {NAZIV_OZNAKE[f.oznaka]}
                            </span>
                          )}
                          <span className={styles.iznosReda}>{formatNovacPuno(f.amount, f.currency)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
                {izabranaFaktura &&
                  (izabranaFaktura.oznaka === "druga-valuta" ? (
                    <div className={styles.upozorenjeValuta} data-testid="upozorenje-druga-valuta">
                      <span className={styles.upozorenjeValutaIkona}>
                        <IkonaUpozorenje size={18} />
                      </span>
                      <span className={styles.upozorenjeValutaTekst}>
                        Faktura je {uValuti(izabranaFaktura.currency)}, a priliv je {uValuti(currency)}. Proveri da li
                        je to prava faktura.
                      </span>
                    </div>
                  ) : (
                    <span className={styles.opisOpcije} data-testid="recenica-povezivanje">
                      Priliv od {formatNovacPuno(amount, currency)} knjižim uz fakturu {izabranaFaktura.number} i
                      označavam je kao plaćenu.
                    </span>
                  ))}
              </div>
            ) : (
              <span className={styles.opisOpcije}>
                Nemaš nijednu fakturu koja čeka uplatu. Izaberi &quot;Napravi fakturu za ovaj priliv&quot;.
              </span>
            ))}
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
          disabled={uToku || (opcija === "postojeca" && !fakturaId)}
          onClick={naNastavi}
          data-testid="nastavi-pomoc"
        >
          {uToku ? "Sačekaj..." : "Nastavi"}
        </Button>
      </div>
    </div>
  );
}
