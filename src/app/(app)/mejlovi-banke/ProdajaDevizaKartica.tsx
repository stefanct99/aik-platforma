import { formatKurs } from "@/lib/bank-emails";
import { formatNovacPunoKod } from "@/lib/money";
import kartice from "./DetaljKartice.module.css";

export function ProdajaDevizaKartica({
  prodatoAmount,
  prodatoValuta,
  kurs,
  dobijenoRsd,
}: {
  prodatoAmount: number;
  prodatoValuta: string;
  kurs: number;
  dobijenoRsd: number;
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
          <span className={kartice.kvVrednost}>{formatKurs(kurs)}</span>
        </div>
        <div className={kartice.kvRed}>
          <span className={kartice.kvKljuc}>Dobijeno u dinarima</span>
          <span className={kartice.kvVrednost}>{formatNovacPunoKod(dobijenoRsd, "RSD")}</span>
        </div>
      </div>
    </div>
  );
}
