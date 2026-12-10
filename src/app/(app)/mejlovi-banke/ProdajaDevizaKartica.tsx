import { formatKurs } from "@/lib/bank-emails";
import { formatNovacPunoKod } from "@/lib/money";
import kartice from "./DetaljKartice.module.css";
import styles from "./ProdajaDevizaKartica.module.css";

// Korak 6d (i od Koraka 7a i za ručno odobravanje): kurs/dobijenoRsd su null DOK se čeka da banka javi
// kurs (uvek stanje odmah posle slanja, bilo automatskog bilo ručnog) - "Čeka banku" (prigušena boja),
// umesto da se vrednost izmisli ili sakrije ceo red.
export function ProdajaDevizaKartica({
  prodatoAmount,
  prodatoValuta,
  kurs,
  dobijenoRsd,
}: {
  prodatoAmount: number;
  prodatoValuta: string;
  kurs: number | null;
  dobijenoRsd: number | null;
}) {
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
            {kurs == null ? "Čeka banku" : formatKurs(kurs)}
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
