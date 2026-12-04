// Dugme "Pošalji podsetnik" / "Pregledaj podsetnik" (ispravka 10f-2) - otvara POSTOJEĆI dijalog iz
// modula Fakture (PodsetnikDialog.tsx, frejm Fak23, šalje postojećom sendReminder). Lokalno useState
// JESTE opravdano ovde (sam dijalog je "use client" i tako već radi u Fakturama) - ne krši "bez
// nepotrebnog klijentskog stanja" (zadatak), jer otvoren/zatvoren dijalog nije deo URL-a nigde u
// aplikaciji, uključujući i originalni ekran fakture.
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Varijanta } from "@/components/ui/Button";
import { PodsetnikDialog } from "@/components/fakture/PodsetnikDialog";

export function DugmePodsetnik({
  invoiceId,
  broj,
  billingEmail,
  jezik,
  tekst,
  varijanta,
  id,
  className,
}: {
  invoiceId: string;
  broj: string;
  billingEmail: string | null;
  jezik: "sr" | "en";
  tekst: string;
  varijanta: Varijanta;
  id?: string;
  className?: string;
}) {
  const [otvoreno, setOtvoreno] = useState(false);
  return (
    <>
      <Button type="button" varijanta={varijanta} id={id} className={className} onClick={() => setOtvoreno(true)}>
        {tekst}
      </Button>
      {otvoreno && (
        <PodsetnikDialog
          invoiceId={invoiceId}
          broj={broj}
          billingEmail={billingEmail}
          jezik={jezik}
          onClose={() => setOtvoreno(false)}
        />
      )}
    </>
  );
}
