// "Označi kao plaćeno" (faktura, Korak 10f-3) - PRAVA radnja preko POSTOJEĆEG dijaloga/toka iz modula
// Fakture (OznaciPlacenomDialog.tsx/oznaciPlacenomAction, isto "markInvoicePaid" koje koristi /fakture) -
// isti obrazac kao DugmeOtpis.tsx (otvara postojeći dijalog, posle uspeha navigira na zatvoriHref da
// zatvori panel). Dijalog SAM nosi disable-dok-traje i prikaz greške (Polje.error) - ovo dugme-okidač
// zato ne treba sopstveno uToku/greska stanje (isto obrazloženje kao DugmeOtpis.tsx/DugmePodsetnik.tsx).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { Varijanta } from "@/components/ui/Button";
import { OznaciPlacenomDialog } from "@/components/fakture/OznaciPlacenomDialog";

export function DugmeOznaciFakturuPlacenom({
  invoiceId,
  broj,
  varijanta,
  className,
  zatvoriHref,
}: {
  invoiceId: string;
  broj: string;
  varijanta: Varijanta;
  className?: string;
  zatvoriHref: string;
}) {
  const router = useRouter();
  const [otvoreno, setOtvoreno] = useState(false);
  return (
    <>
      <Button type="button" varijanta={varijanta} className={className} onClick={() => setOtvoreno(true)}>
        Označi kao plaćeno
      </Button>
      {otvoreno && (
        <OznaciPlacenomDialog
          invoiceId={invoiceId}
          broj={broj}
          onClose={() => setOtvoreno(false)}
          onSacuvano={() => router.push(zatvoriHref)}
        />
      )}
    </>
  );
}
