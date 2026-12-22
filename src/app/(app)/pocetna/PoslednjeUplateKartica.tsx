// "Poslednje uplate" (Korak Početna v2, frejm Po1/PhPo1) - poslednje 3 uplate povezane sa fakturom.
// Frejm dodaje status-značku ("Proknjiženo"/"Čeka odobrenje"/"Poslato automatski") i UKLANJA avatar
// krug i referencu "Faktura X ·" iz v1 - ALI ta tri statusa dolaze iz mejlova banke (BankEmail), ne iz
// primljenog prihoda (PrihodRed, bez takvog polja) - veza između njih ne postoji u modelu podataka, pa bi
// prikaz pravog statusa zahtevao novu šemu/logiku van onoga što je zadatak tražio ("tanke linije", "dva
// reda na telefonu"). Pojednostavljeno: SVAKI red ovde je VEĆ upisan prihod, pa uvek nosi "Proknjiženo" -
// neslaganje (pojednostavljenje) prijavljeno u izveštaju.
import Link from "next/link";
import { formatNovacKompaktno, formatNovacBezDecimala } from "@/lib/money";
import type { UplataZaPrikaz } from "@/lib/pocetna-uplate";
import { formatDatumUplate } from "@/lib/pocetna-uplate";
import { IkonaInbox } from "@/components/ui/icons";
import styles from "./PoslednjeUplateKartica.module.css";

export function PoslednjeUplateKartica({ uplate, danas }: { uplate: UplataZaPrikaz[]; danas: Date }) {
  return (
    <div className={styles.kartica} data-testid="poslednje-uplate-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Poslednje uplate</span>
        <Link href="/knjiga-prihoda" className={styles.link}>
          Prikaži sve
        </Link>
      </div>
      {uplate.length === 0 ? (
        <div className={styles.prazno}>
          <span className={styles.praznoIkona}>
            <IkonaInbox size={26} />
          </span>
          <span className={styles.praznoNaslov}>Još nema uplata</span>
          <span className={styles.praznoOpis}>
            Čim stigne prvi mejl banke ili proknjižiš prvu fakturu, uplate se pojavljuju ovde.
          </span>
        </div>
      ) : (
        <div className={styles.lista}>
          {uplate.map((u) => (
            <div key={u.id} className={styles.red}>
              <div className={styles.gornjiRed}>
                <span className={styles.klijent}>{u.klijentIme}</span>
                <span className={styles.iznos}>
                  <span className={styles.iznosDesktop}>+ {formatNovacKompaktno(u.iznos, u.valuta)}</span>
                  <span className={styles.iznosMobilni}>+ {formatNovacBezDecimala(u.iznos, u.valuta)}</span>
                </span>
              </div>
              <div className={styles.donjiRed}>
                <span className={styles.datum}>{formatDatumUplate(u.datum, danas)}</span>
                <span className={styles.status}>Proknjiženo</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
