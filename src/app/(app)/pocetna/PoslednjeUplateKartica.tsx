// "Poslednje uplate" (frejm Poc2/Dash4_*, spec 7.2 tačka 4) - poslednje 3 uplate povezane sa fakturom.
import Link from "next/link";
import { formatNovacKompaktno } from "@/lib/money";
import type { UplataZaPrikaz } from "@/lib/pocetna-uplate";
import { formatDatumUplate, indeksBojeAvatara } from "@/lib/pocetna-uplate";
import styles from "./PoslednjeUplateKartica.module.css";

const BOJE_AVATARA = [styles.avatarA, styles.avatarB, styles.avatarC];

export function PoslednjeUplateKartica({ uplate, danas }: { uplate: UplataZaPrikaz[]; danas: Date }) {
  return (
    <div className={styles.kartica} data-testid="poslednje-uplate-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Poslednje uplate</span>
        <Link href="/knjiga-prihoda" className={styles.link}>
          Sve uplate
        </Link>
      </div>
      {uplate.length === 0 ? (
        <div className={styles.prazno}>
          <span className={styles.praznoIkona} />
          <span className={styles.praznoNaslov}>Još nema uplata</span>
          <span className={styles.praznoOpis}>
            Čim stigne prvi mejl banke ili proknjižiš prvu fakturu, uplate se pojavljuju ovde.
          </span>
        </div>
      ) : (
        <div className={styles.lista}>
          {uplate.map((u) => (
            <div key={u.id} className={styles.red}>
              <span className={`${styles.avatar} ${BOJE_AVATARA[indeksBojeAvatara(u.klijentId)]}`}>
                {u.klijentIme.charAt(0).toUpperCase()}
              </span>
              <div className={styles.tekst}>
                <span className={styles.klijent}>{u.klijentIme}</span>
                <span className={styles.referenca}>
                  <span className={styles.fakturaDeo}>Faktura {u.brojFakture} · </span>
                  {formatDatumUplate(u.datum, danas)}
                </span>
              </div>
              <div className={styles.iznosi}>
                <span className={styles.iznos}>{formatNovacKompaktno(u.iznos, u.valuta)}</span>
                {u.iznosRsd != null && u.valuta !== "RSD" && (
                  <span className={styles.iznosRsd}>{formatNovacKompaktno(u.iznosRsd, "RSD")}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
