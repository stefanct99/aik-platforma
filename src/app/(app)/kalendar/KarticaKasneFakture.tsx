// Kartica "Kasne fakture" (Kal1/Kal2/PhKal1/PhKal2, zadatak "uskladi Kalendar sa okvirima" tačka 1) -
// deljena između desktop i telefon prikaza. Red je ceo klikabilan <Link> na detalj fakture (umesto
// ranijih dugmadi "Pošalji podsetnik"/"Otvori" - okvir ne prikazuje nijedno dugme u ovom redu, samo ikonu
// upozorenja + naslov/podnaslov + značku "Kasni X dana"). "Pošalji podsetnik" je i dalje dostupno iz
// drawer-a koji se ovde otvara (DetaljFakture.tsx već ima "Pregledaj podsetnik") - funkcija nije
// izgubljena, samo premeštena, videti izveštaj.
import Link from "next/link";
import { IkonaUpozorenje } from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import type { KalendarDogadjaj } from "@/lib/kalendar";
import styles from "./KarticaKasneFakture.module.css";

export function KarticaKasneFakture({
  trenutnoKasneFakture,
  mesec,
  prefiksId,
}: {
  trenutnoKasneFakture: KalendarDogadjaj[];
  mesec: string;
  /** Kartica postoji ISTOVREMENO u oba stabla (CSS bira koje se vidi), zato "id" reda mora biti
      različit po stablu (dva ista id-a u istom dokumentu bi pokvarila fokus-vraćanje PanelDetalja.tsx
      posle zatvaranja panela); "telefon" takođe bira kraći tekst značke ("Kasni", bez broja dana -
      zadatak tačka 1: "na telefonu samo 'Kasni'"). */
  prefiksId: "desktop" | "telefon";
}) {
  if (trenutnoKasneFakture.length === 0) return null;
  const najkasnija = trenutnoKasneFakture[0];
  const invoiceId = najkasnija.kljuc.replace("faktura-", "");
  const hrefOtvori = `/kalendar?mesec=${mesec}&pogled=mesec&detalj=faktura-${invoiceId}`;
  // Ispravka (unapred-postojeća greška, ne ova runda): značka je greškom koristila "mobilniPodnaslov"
  // (ime klijenta + status, npr. "Northwind Ltd. · Kasni 7 dana") umesto kratkog "tipLabela" (samo
  // "Kasni 7 dana") - ime klijenta je VEĆ u .redPodnaslov ispod naslova, pa je dupliranje širilo značku
  // preko pola reda i teralo naslov/podnaslov da se prelamaju (okvir Kal1/Kal2: značka je kratka, bez
  // imena klijenta).
  const znacka = prefiksId === "telefon" ? "Kasni" : najkasnija.tipLabela;

  return (
    <div className={styles.kartica}>
      <span className={styles.naslov}>Kasne fakture</span>
      <Link id={`${prefiksId}-otvori-faktura-${invoiceId}`} href={hrefOtvori} className={styles.red}>
        <span className={styles.ikonaKrug}>
          <IkonaUpozorenje size={20} className={styles.ikona} />
        </span>
        <span className={styles.tekst}>
          <span className={styles.redNaslov}>{najkasnija.brojFakture ? `Faktura ${najkasnija.brojFakture}` : najkasnija.naslov}</span>
          <span className={styles.redPodnaslov}>
            {najkasnija.naslov} · {formatNovacPuno(najkasnija.iznosPara ?? 0, najkasnija.valuta)}
          </span>
        </span>
        <span className={styles.znacka}>{znacka}</span>
      </Link>
    </div>
  );
}
