import { formatKurs } from "@/lib/bank-emails";
import { formatNovacPunoKod } from "@/lib/money";
import kartice from "./DetaljKartice.module.css";
import styles from "./ProdajaDevizaKartica.module.css";

// Korak 6d: kurs/dobijenoRsd su null DOK automatsko slanje čeka da banka javi kurs (uvek stanje odmah
// posle slanja u ovom koraku) - "Čeka banku" (prigušena boja), umesto da se vrednost izmisli ili sakrije
// ceo red. Ručno odobravanje i dalje UVEK prosleđuje oba broja (kurs se tamo upisuje odmah), pa za taj
// poziv ovo ponaša se identično kao pre.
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
