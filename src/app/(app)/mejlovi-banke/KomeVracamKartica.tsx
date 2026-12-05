import { IkonaUpozorenje } from "@/components/ui/icons";
import { razlikujuSeAdrese } from "@/lib/bank-emails";
import { LinkUskoro } from "./LinkUskoro";
import kartice from "./DetaljKartice.module.css";
import styles from "./KomeVracamKartica.module.css";

// "Izmeni" nema stvarnu funkciju još (zadatak tačka 3) - DugmeUskoro je napravljen za dugmad (Button),
// ovo je link stila, zato LinkUskoro (isti princip, drugačiji HTML element).
// Ispravka (korisnikova prijava, Korak "Mejlovi banke 2" tačka 5): upozorenje se prikazuje SAMO kad se
// replyTo STVARNO razlikuje od senderEmail (razlikujuSeAdrese, bank-emails.ts) - ranije se prikazivalo
// uvek, čak i kad je adresa za odgovor ISTA kao pošiljalac (podrazumevana vrednost kad AI ne prepozna
// drugu adresu, mejl-banke-obrada-db.ts). Polje sa adresom i "Izmeni" ostaju prikazani u oba slučaja.
export function KomeVracamKartica({ replyTo, senderEmail }: { replyTo: string; senderEmail: string }) {
  const drugaAdresa = razlikujuSeAdrese(replyTo, senderEmail);
  return (
    <div className={kartice.kartica}>
      <span className={kartice.naslov}>Kome vraćam</span>
      <div className={styles.adresaBlok}>
        <span className={styles.labela}>Adresa za odgovor</span>
        <div className={styles.adresaBox}>
          <span className={styles.adresaTekst}>{replyTo}</span>
          <LinkUskoro>Izmeni</LinkUskoro>
        </div>
      </div>
      {drugaAdresa && (
        <div className={styles.napomena}>
          <span className={styles.napomenaIkona}>
            <IkonaUpozorenje size={16} />
          </span>
          <span>
            Našao sam je u tekstu mejla. Pošiljalac je {senderEmail}, ali banka traži da se dokumenta
            pošalju na ovu drugu adresu.
          </span>
        </div>
      )}
    </div>
  );
}
