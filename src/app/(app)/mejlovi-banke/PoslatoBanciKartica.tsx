import { formatStigloMeta } from "@/lib/bank-emails";
import kartice from "./DetaljKartice.module.css";
import styles from "./PoslatoBanciKartica.module.css";

// "Prilog" (Mb10 raw HTML: "Faktura 25-26-09.pdf") - JEDAN red po stvarno priloženom fajlu (Korak 6d:
// automatsko slanje može priložiti i "Raspored priliva.pdf"/"Prodaja deviza.pdf", ne samo fakturu - Mb10
// frejm pojednostavljuje na jedan red, ovde su svi stvarni prilozi prikazani, videti izveštaj).
export function PoslatoBanciKartica({
  replyTo,
  prilozi,
  sentAt,
}: {
  replyTo: string;
  prilozi: string[];
  sentAt: Date;
}) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Poslato banci</span>
      <div>
        <div className={`${kartice.kvRed} ${styles.red}`}>
          <span className={kartice.kvKljuc}>Na adresu</span>
          <span className={`${kartice.kvVrednost} ${styles.vrednost}`}>{replyTo}</span>
        </div>
        {prilozi.map((naziv) => (
          <div key={naziv} className={`${kartice.kvRed} ${styles.red}`}>
            <span className={kartice.kvKljuc}>Prilog</span>
            <span className={`${kartice.kvVrednost} ${styles.vrednost}`}>{naziv}</span>
          </div>
        ))}
        <div className={`${kartice.kvRed} ${styles.red}`}>
          <span className={kartice.kvKljuc}>Poslato</span>
          <span className={`${kartice.kvVrednost} ${styles.vrednost}`}>{formatStigloMeta(sentAt)}</span>
        </div>
      </div>
    </div>
  );
}
