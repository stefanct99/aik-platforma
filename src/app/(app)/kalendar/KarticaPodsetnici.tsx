// Kartica "Podsetnici" (Kal1/Kal2/PhKal1/PhKal2, zadatak "uskladi Kalendar sa okvirima" tačka 3/4) - treća
// kartica desne kolone (desktop)/kartica ispod kalendara (telefon). "Dodaj" otvara POSTOJEĆI panel
// podešavanja obaveštenja (PanelPodsetnici - isti href/trigerId kao staro dugme "Podsetnici" u zaglavlju,
// koje je ZATO uklonjeno - ovo dugme u potpunosti zamenjuje njegovu funkciju, zadatak). Aplikacija nema
// pojedinačne "podsetnik" stavke (PanelPodsetnici je čisto podešavanje/prekidači, ne lista konkretnih
// podsetnika) - zato je "Nema predstojećih podsetnika." uvek prikazan tekst, dosledno i samom okviru koji
// u svom primeru takođe prikazuje samo ovaj tekst.
//
// Druga runda - "Dodaj događaj" (desktop): zadatak tačka 1 traži da se dugme iz zaglavlja premesti "na
// mesto gde ne remeti okvir (npr. u karticu 'Podsetnici'...)" - ovo JE taj premešten dugme, ISTI id
// ("desktop-otvori-novi-dogadjaj") kao staro dugme u zaglavlju (fokus-povratak PanelDogadjaj-a već cilja
// taj id, nema potrebe da se menja). Telefon nema ovaj prop - header na telefonu nikad nije imao ovo
// dugme (10f-1), pa nema šta da se premešta tamo (videti izveštaj).
//
// Treća runda (ispravka preklapanja) - oba dugmeta u zaglavlju ("Dodaj događaj" + "Dodaj") su na 1440px i
// užim širinama izlazila van desne ivice kartice. Okvir (Kal1/Kal2) uopšte ne prikazuje "Dodaj događaj" u
// ovoj kartici (ima samo "Dodaj") - zadatak eksplicitno traži da se "Dodaj događaj" prebaci u ZASEBAN red
// ISPOD teksta "Nema predstojećih podsetnika.", uz levu ivicu (svesno odstupanje od okvira, po eksplicitnoj
// instrukciji - videti izveštaj). Zaglavlje sad ima samo JEDNO dugme ("Dodaj"), isti stil kao pre.
import Link from "next/link";
import { IkonaPlus } from "@/components/ui/icons";
import styles from "./KarticaPodsetnici.module.css";

export function KarticaPodsetnici({
  hrefDodaj,
  hrefNoviDogadjaj,
  prefiksId,
}: {
  hrefDodaj: string;
  hrefNoviDogadjaj?: string;
  prefiksId: "desktop" | "telefon";
}) {
  return (
    <div className={styles.kartica}>
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Podsetnici</span>
        <Link id={`${prefiksId}-otvori-podsetnici`} href={hrefDodaj} className={styles.dugmeDodaj}>
          <IkonaPlus size={18} />
          Dodaj
        </Link>
      </div>
      <span className={styles.prazno}>Nema predstojećih podsetnika.</span>
      {hrefNoviDogadjaj && (
        <Link
          id="desktop-otvori-novi-dogadjaj"
          href={hrefNoviDogadjaj}
          className={`${styles.dugmeDodaj} ${styles.dugmeNoviDogadjaj}`}
        >
          <IkonaPlus size={18} />
          Dodaj događaj
        </Link>
      )}
    </div>
  );
}
