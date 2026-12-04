// Kartica "kasna faktura" (Kl1/PhKl1, ispravka 10f-1; dugmad povezana u 10f-2) - deljena između desktop i
// telefon prikaza (zadatak: "iste kao desktop, pune širine"). "Pošalji podsetnik" otvara POSTOJEĆI
// dijalog (PodsetnikDialog), "Otvori" otvara drawer/list detalja fakture (Kl5/PhKl5) - "mesec" treba samo
// da sastavi href (nema potrebe za "dan", drawer radi nezavisno od izabranog dana - ova faktura možda i
// NIJE u prikazanom mesecu, "trenutnoKasneFakture" je globalno, zadatak).
import Link from "next/link";
import { IkonaUpozorenje } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { formatNovacPuno } from "@/lib/money";
import { tekstBrojFakturaKasni, type KalendarDogadjaj } from "@/lib/kalendar";
import { DugmePodsetnik } from "./DugmePodsetnik";
import styles from "./KarticaKasneFakture.module.css";

export function KarticaKasneFakture({
  trenutnoKasneFakture,
  mesec,
  prefiksId,
}: {
  trenutnoKasneFakture: KalendarDogadjaj[];
  mesec: string;
  /** "desktop"/"telefon" - kartica postoji ISTOVREMENO u oba stabla (CSS bira koje se vidi), zato "id"
      dugmeta "Otvori" mora biti različit po stablu (dva ista id-a u istom dokumentu bi pokvarila fokus-
      vraćanje PanelDetalja.tsx posle zatvaranja panela). */
  prefiksId: string;
}) {
  if (trenutnoKasneFakture.length === 0) return null;
  const najkasnija = trenutnoKasneFakture[0];
  const invoiceId = najkasnija.kljuc.replace("faktura-", "");
  const hrefOtvori = `/kalendar?mesec=${mesec}&pogled=mesec&detalj=faktura-${invoiceId}`;

  return (
    <div className={styles.kartica}>
      <div className={styles.zaglavlje}>
        <IkonaUpozorenje size={18} className={styles.ikona} />
        <span className={styles.naslov}>{tekstBrojFakturaKasni(trenutnoKasneFakture.length)}</span>
      </div>
      <div className={styles.red}>
        <span className={styles.klijent}>{najkasnija.naslov}</span>
        <span className={styles.iznos}>{formatNovacPuno(najkasnija.iznosPara ?? 0, najkasnija.valuta)}</span>
      </div>
      <span className={styles.detalj}>
        {najkasnija.brojFakture}, {najkasnija.tipLabela.replace(/^Dospelo \d{2}\.\d{2}\., /, "")}
      </span>
      <div className={styles.dugmad}>
        <DugmePodsetnik
          invoiceId={invoiceId}
          broj={najkasnija.brojFakture ?? ""}
          billingEmail={najkasnija.billingEmail}
          jezik={najkasnija.jezik ?? "sr"}
          tekst="Pošalji podsetnik"
          varijanta="primarno"
        />
        <Link
          id={`${prefiksId}-otvori-faktura-${invoiceId}`}
          href={hrefOtvori}
          className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.linkDugme}`}
        >
          Otvori
        </Link>
      </div>
    </div>
  );
}
