// "Izmeni"/"Obriši" dugmad za "Moj događaj" (Korak 10f-6, zadatak D) - deljeno između kartice izabranog
// dana i reda Liste (desktop, OBA mesta imaju identičan par dugmadi po zadatku). "Izmeni" je običan <Link>
// (otvara URL panel), "Obriši" je lokalno stanje (otvara DijalogObrisiDogadjaj, STANDALONE - bez
// zatvoriHref, ostaje na istom mesecu/Listi posle brisanja, revalidatePath već uklanja red).
"use client";

import { useState } from "react";
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { DijalogObrisiDogadjaj } from "./DijalogObrisiDogadjaj";
import styles from "./AkcijeMogDogadjaja.module.css";

export function AkcijeMogDogadjaja({
  id,
  naslov,
  hrefIzmeni,
  trigerId,
}: {
  id: string;
  naslov: string;
  hrefIzmeni: string;
  trigerId: string;
}) {
  const [obrisiOtvoreno, setObrisiOtvoreno] = useState(false);
  return (
    <>
      <Link
        id={trigerId}
        href={hrefIzmeni}
        className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugme} ${styles.linkDugme}`}
      >
        Izmeni
      </Link>
      <button type="button" className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugme} ${styles.obrisi}`} onClick={() => setObrisiOtvoreno(true)}>
        Obriši
      </button>
      {obrisiOtvoreno && (
        <DijalogObrisiDogadjaj id={id} naslov={naslov} onClose={() => setObrisiOtvoreno(false)} />
      )}
    </>
  );
}
