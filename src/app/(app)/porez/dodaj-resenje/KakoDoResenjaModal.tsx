// Uputstvo "Kako do rešenja" (Korak 10e-5a) - link je od Koraka 10e-1 bio neaktivan tekst (frejm Rez2 ne
// pokazuje šta se dešava na klik, zadatak tada: "ne izmišljaj"). Sadržaj ovog modala je sada DOBIJEN
// direktno od korisnika (tačan tekst, nije frejm ni nagađanje) - isti Modal.tsx kao svuda u aplikaciji
// (naslov + dugme "Zatvori" u children, isti obrazac kao ObrisiPrihodDialog.tsx).
"use client";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import styles from "./KakoDoResenjaModal.module.css";

export function KakoDoResenjaModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal naslov="Kako do rešenja" onClose={onClose}>
      <ol className={styles.koraci}>
        <li>Otvori aplikaciju mPorezi, prijavi se i pritisni ePorezi.</li>
        <li>Izaberi poreskog obveznika koji je tvoja firma (preduzetnik), ako ih imaš više.</li>
        <li>Dole desno pritisni Poresko sanduče.</li>
        <li>
          Pronađi dva rešenja za godinu: &quot;Rešenje o utvrđivanju akontacija poreza na dohodak
          građana&quot; i &quot;Rešenje o utvrđivanju akontacija doprinosa za obavezno socijalno
          osiguranje&quot;.
        </li>
      </ol>
      <p className={styles.napomena}>
        Izveštaj o načinu utvrđivanja paušalnog prihoda ti ne treba. Na računaru isto možeš preko portala
        ePorezi, u poreskom sandučetu.
      </p>
      <div className={styles.dugmad}>
        <Button type="button" varijanta="sekundarno" onClick={onClose}>
          Zatvori
        </Button>
      </div>
    </Modal>
  );
}
