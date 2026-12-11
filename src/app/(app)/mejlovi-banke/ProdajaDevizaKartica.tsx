"use client";

// Korak 6d (i od Koraka 7a i za ručno odobravanje): kurs/dobijenoRsd su null DOK se čeka da banka javi
// kurs (uvek stanje odmah posle slanja, bilo automatskog bilo ručnog) - "Čeka banku" (prigušena boja),
// umesto da se vrednost izmisli ili sakrije ceo red.
//
// Korak 7c (Mb13/Mb14/Mb15): ISTA kartica menja REŽIM (zadatak: "postojeća kartica menja režim, nova
// kartica ne postoji") - čitava datoteka je "use client" (umesto samo dela) jer tri od četiri stanja
// (Mb13/Mb15, i implicitno Mb14 posle potvrde) trebaju useState/server akciju; stanje "Čeka banku"/"Kurs
// upisan" (bivši jedini sadržaj ove komponente) ostaje čisti prikaz, bez ponašanja.
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import dugmeStyles from "@/components/ui/Button.module.css";
import { IkonaKvacicaCista } from "@/components/ui/icons";
import { formatKursPuno, formatStigloMeta } from "@/lib/bank-emails";
import { formatNovacBrojSrpski, formatNovacPunoKod } from "@/lib/money";
import { parsirajIznosRucnogUnosa } from "@/lib/porez-resenje";
import { odrediStanjeProdajeDeviza, parsirajKursRucnogUnosa, type GreskePotvrdeKursa } from "@/lib/mejl-banke-potvrda-kursa";
import { potvrdiKursAction } from "./actions";
import kartice from "./DetaljKartice.module.css";
import styles from "./ProdajaDevizaKartica.module.css";

export function ProdajaDevizaKartica({
  mejlId,
  prodatoAmount,
  prodatoValuta,
  kurs,
  dobijenoRsd,
  procitaniKurs,
  procitanoDinari,
  mejlOdgovoraId,
  bankaOdgovorilaAt,
}: {
  mejlId: string;
  prodatoAmount: number;
  prodatoValuta: string;
  kurs: number | null;
  dobijenoRsd: number | null;
  procitaniKurs: number | null;
  procitanoDinari: number | null;
  mejlOdgovoraId: string | null;
  bankaOdgovorilaAt: string | null;
}) {
  const stanje = odrediStanjeProdajeDeviza({
    fxKurs: kurs,
    procitaniKurs,
    procitanoDinari,
    bankaOdgovorilaAt,
  });

  // Mb11/Mb14 (bez promene u odnosu na pre Koraka 7c, osim formatKurs -> formatKursPuno zbog do 4
  // decimale) i "Čeka banku" (Korak 6d, nepromenjeno) - čist prikaz, bez forme.
  if (stanje === "ceka_banku" || stanje === "upisano") {
    return (
      <div className={kartice.kartica}>
        <span className={kartice.naslov}>Prodaja deviza</span>
        <div>
          <div className={kartice.kvRed}>
            <span className={kartice.kvKljuc}>Prodato</span>
            <span className={kartice.kvVrednost}>{formatNovacPunoKod(prodatoAmount, prodatoValuta)}</span>
          </div>
          <div className={kartice.kvRed}>
            <span className={kartice.kvKljuc}>Kurs</span>
            <span className={kurs == null ? styles.cekaBanku : kartice.kvVrednost}>
              {kurs == null ? "Čeka banku" : formatKursPuno(kurs)}
            </span>
          </div>
          <div className={kartice.kvRed}>
            <span className={kartice.kvKljuc}>Dobijeno u dinarima</span>
            <span className={dobijenoRsd == null ? styles.cekaBanku : kartice.kvVrednost}>
              {dobijenoRsd == null ? "Čeka banku" : formatNovacPunoKod(dobijenoRsd, "RSD")}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Mb13 (stanje === "ceka_potvrdu_citano") / Mb15 (stanje === "ceka_potvrdu_rucno") - ISTA forma, razlika
  // je samo u početnim vrednostima polja (pročitano vs. prazno+placeholder) i opisnom tekstu.
  return (
    <FormaPotvrdeKursa
      mejlId={mejlId}
      prodatoAmount={prodatoAmount}
      prodatoValuta={prodatoValuta}
      procitaniKurs={procitaniKurs}
      procitanoDinari={procitanoDinari}
      mejlOdgovoraId={mejlOdgovoraId}
      bankaOdgovorilaAt={bankaOdgovorilaAt}
      procitanoUspesno={stanje === "ceka_potvrdu_citano"}
    />
  );
}

function FormaPotvrdeKursa({
  mejlId,
  prodatoAmount,
  prodatoValuta,
  procitaniKurs,
  procitanoDinari,
  mejlOdgovoraId,
  bankaOdgovorilaAt,
  procitanoUspesno,
}: {
  mejlId: string;
  prodatoAmount: number;
  prodatoValuta: string;
  procitaniKurs: number | null;
  procitanoDinari: number | null;
  mejlOdgovoraId: string | null;
  bankaOdgovorilaAt: string | null;
  procitanoUspesno: boolean;
}) {
  const router = useRouter();
  // ISTI razlog kao StaDaUradimKartica.tsx (radioGroupId): ova kartica se renderuje DVA PUTA istovremeno
  // (desktop i telefon grana, CSS prekidač na 1280px) - useId daje svakom primerku SVOJE id-jeve polja.
  const idBase = useId();
  const idKurs = `${idBase}-kurs`;
  const idDinari = `${idBase}-dinari`;
  const dinariRef = useRef<HTMLInputElement>(null);

  const [kursTekst, setKursTekst] = useState(procitaniKurs != null ? formatKursPuno(procitaniKurs) : "");
  const [dinariTekst, setDinariTekst] = useState(procitanoDinari != null ? formatNovacBrojSrpski(procitanoDinari) : "");
  const [greske, setGreske] = useState<GreskePotvrdeKursa>({});
  const [uToku, setUToku] = useState(false);

  // Dugme "Potvrdi i upiši" neaktivno dok oba polja nisu validna (zadatak tačka 3, Mb15) - provera je ISTI
  // parser kao server (mejl-banke-potvrda-kursa.ts), ne samo "nije prazno".
  const obaValidna = parsirajKursRucnogUnosa(kursTekst).ok && parsirajIznosRucnogUnosa(dinariTekst).ok;

  async function naPotvrdi() {
    setGreske({});
    setUToku(true);
    try {
      const rezultat = await potvrdiKursAction(mejlId, kursTekst, dinariTekst);
      if (!rezultat.ok) {
        setGreske("errors" in rezultat ? rezultat.errors : { doslednost: rezultat.opstaGreska });
        return;
      }
      router.refresh();
    } finally {
      setUToku(false);
    }
  }

  return (
    <div className={kartice.kartica}>
      <div className={kartice.naslovRed}>
        <span className={kartice.naslov}>Prodaja deviza</span>
        <span className={styles.badge}>Čeka potvrdu</span>
      </div>
      <span className={styles.opis}>
        {`Iz odgovora banke od ${bankaOdgovorilaAt ? formatStigloMeta(new Date(bankaOdgovorilaAt)) : ""} `}
        {procitanoUspesno
          ? "pročitao sam kurs i iznos u dinarima. Proveri ih pre upisa."
          : "nisam uspeo da pročitam kurs. Upiši ga ručno."}
      </span>
      <div className={styles.prodatoRed}>
        <span className={kartice.kvKljuc}>Prodato</span>
        <span>{formatNovacPunoKod(prodatoAmount, prodatoValuta)}</span>
      </div>
      <div className={styles.poljaRed}>
        <div className={styles.poljeOmot}>
          <label className={styles.poljeLabela} htmlFor={idKurs}>
            Kurs
          </label>
          <input
            id={idKurs}
            type="text"
            inputMode="decimal"
            className={styles.polje}
            placeholder="Na primer 117,20"
            value={kursTekst}
            onChange={(e) => setKursTekst(e.target.value)}
            data-testid="polje-kurs"
          />
          {greske.kurs && <span className={styles.greska}>{greske.kurs}</span>}
        </div>
        <div className={styles.poljeOmot}>
          <label className={styles.poljeLabela} htmlFor={idDinari}>
            Dobijeno u dinarima
          </label>
          {/* Sufiks " RSD" je poseban span odmah iza unosa (zadatak, ispravka posle 7c) - mirror span
              (visibility hidden) grid-overlay-uje unos preko njega da unos auto-širi SAMO do sadržaja,
              pa sufiks sedi odmah iza broja umesto na kraju celog okvira. Vrednost koja se parsira/šalje
              (dinariTekst) ostaje čist broj, sufiks je čisto vizuelan i nije deo value-a. */}
          <div className={styles.poljeOkvir} onClick={() => dinariRef.current?.focus()}>
            <div className={styles.poljeMera}>
              <span className={styles.poljeOgledalo} aria-hidden="true">
                {dinariTekst || "Na primer 281.280,00 RSD"}
              </span>
              <input
                id={idDinari}
                ref={dinariRef}
                type="text"
                inputMode="decimal"
                size={1}
                className={styles.poljeUnos}
                placeholder="Na primer 281.280,00 RSD"
                value={dinariTekst}
                onChange={(e) => setDinariTekst(e.target.value)}
                data-testid="polje-dinari"
              />
            </div>
            {dinariTekst && (
              <span className={styles.poljeSufiks} data-testid="polje-dinari-sufiks">
                RSD
              </span>
            )}
          </div>
          {greske.dinari && <span className={styles.greska}>{greske.dinari}</span>}
        </div>
      </div>
      {greske.doslednost && <span className={styles.greska}>{greske.doslednost}</span>}
      <div className={styles.dugmaRed}>
        <Button
          type="button"
          varijanta="primarno"
          className={styles.dugme}
          disabled={!obaValidna || uToku}
          onClick={naPotvrdi}
          data-testid="potvrdi-kurs"
        >
          <IkonaKvacicaCista size={18} />
          {uToku ? "Upisujem..." : "Potvrdi i upiši"}
        </Button>
        {mejlOdgovoraId && (
          <Link
            href={`/mejlovi-banke/${mejlOdgovoraId}`}
            className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugme}`}
          >
            Pogledaj mejl banke
          </Link>
        )}
      </div>
    </div>
  );
}
