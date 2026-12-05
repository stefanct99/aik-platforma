import { IkonaFajl } from "@/components/ui/icons";
import { formatStigloMeta, istakniAdresuUTekstu } from "@/lib/bank-emails";
import kartice from "./DetaljKartice.module.css";
import styles from "./MejlBankeKartica.module.css";

export function MejlBankeKartica({
  senderName,
  senderEmail,
  receivedAt,
  subject,
  body,
  replyTo,
  attachments,
}: {
  senderName: string;
  senderEmail: string;
  receivedAt: Date;
  subject: string;
  body: string;
  replyTo: string;
  attachments: { id: string; naziv: string }[];
}) {
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Mejl banke</span>
      <div className={styles.meta}>
        <span>
          Od: {senderName} &lt;{senderEmail}&gt;
        </span>
        <span>Stiglo: {formatStigloMeta(receivedAt)}</span>
      </div>
      <span className={styles.subjekat}>{subject}</span>
      <div className={styles.telo}>
        {istakniAdresuUTekstu(body, replyTo).map((deo, i) =>
          deo.istaknuto ? (
            <mark key={i} className={styles.istaknuto}>
              {deo.tekst}
            </mark>
          ) : (
            <span key={i}>{deo.tekst}</span>
          ),
        )}
      </div>
      {attachments.length > 0 && (
        <div className={styles.prilozi}>
          {attachments.map((a) => (
            <span key={a.id} className={styles.prilog}>
              <IkonaFajl size={16} />
              {a.naziv}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
