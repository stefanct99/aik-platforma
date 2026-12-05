import { formatStigloMeta } from "@/lib/bank-emails";
import kartice from "./DetaljKartice.module.css";

// "Prilog" (Mb10 raw HTML: "Faktura 25-26-09.pdf") - naziv izveden iz broja povezane fakture (jedini
// stvarni podatak koji postoji za "šta je poslato banci" u ovom koraku - slanje samo nema pravu funkciju
// još, zadatak tačka 3).
export function PoslatoBanciKartica({
  replyTo,
  invoiceNumber,
  sentAt,
}: {
  replyTo: string;
  invoiceNumber: string | null;
  sentAt: Date;
}) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Poslato banci</span>
      <div>
        <div className={kartice.kvRed}>
          <span className={kartice.kvKljuc}>Na adresu</span>
          <span className={kartice.kvVrednost}>{replyTo}</span>
        </div>
        {invoiceNumber && (
          <div className={kartice.kvRed}>
            <span className={kartice.kvKljuc}>Prilog</span>
            <span className={kartice.kvVrednost}>Faktura {invoiceNumber.replace(/\//g, "-")}.pdf</span>
          </div>
        )}
        <div className={kartice.kvRed}>
          <span className={kartice.kvKljuc}>Poslato</span>
          <span className={kartice.kvVrednost}>{formatStigloMeta(sentAt)}</span>
        </div>
      </div>
    </div>
  );
}
