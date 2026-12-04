// "Otpiši fakturu" (ispravka 10f-2, Kl5) - PRAVA radnja (storniranje PODACI POSTOJI - voidInvoice/
// StornoDialog.tsx iz modula Fakture, isto kao "Pregledaj podsetnik" otvara postojeći dijalog). Stilizovan
// kao podvučen link (zadatak), ne dugme - zato sopstveni CSS, ne Button.module.css varijanta (ta nema
// "link" opciju). Posle uspešnog storna navigira na zatvoriHref (zatvara panel) - server-rendered stranica
// se tada iznova učitava i faktura (sad "stornirana") više ne pravi kalendarski događaj.
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { StornoDialog } from "@/components/fakture/StornoDialog";
import styles from "./DugmeOtpis.module.css";

export function DugmeOtpis({
  invoiceId,
  broj,
  nazivKlijenta,
  zatvoriHref,
}: {
  invoiceId: string;
  broj: string;
  nazivKlijenta: string;
  zatvoriHref: string;
}) {
  const router = useRouter();
  const [otvoreno, setOtvoreno] = useState(false);
  return (
    <>
      <button type="button" className={styles.link} onClick={() => setOtvoreno(true)}>
        Otpiši fakturu
      </button>
      {otvoreno && (
        <StornoDialog
          invoiceId={invoiceId}
          broj={broj}
          nazivKlijenta={nazivKlijenta}
          onClose={() => setOtvoreno(false)}
          onSacuvano={() => router.push(zatvoriHref)}
        />
      )}
    </>
  );
}
