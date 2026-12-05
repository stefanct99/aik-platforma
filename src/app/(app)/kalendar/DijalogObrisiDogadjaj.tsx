// "Obriši događaj" (Korak 10f-6, zadatak D) - POSTOJEĆI dijalog potvrde (isti obrazac kao storniranje/
// brisanje, StornoDialog.tsx) - centriran Modal, useActionState, Button "opasno"/"sekundarno". Koristi se
// sa TRI mesta: kartica izabranog dana i red Liste (desktop, standalone - bez zatvoriHref, ostaje na
// istom mesecu) i link "Obriši događaj" unutar panela za izmenu (telefon - SA zatvoriHref, zatvara panel
// server-side redirektom, isti razlog kao PanelDogadjaj.tsx).
"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { obrisiDogadjajAction, type ObrisiDogadjajStanje } from "./actions";

const POCETNO_STANJE: ObrisiDogadjajStanje = { greska: null, obrisano: false };

export function DijalogObrisiDogadjaj({
  id,
  naslov,
  zatvoriHref,
  onClose,
}: {
  id: string;
  naslov: string;
  /** Kad postoji, akcija sama zatvara panel (redirect na serveru) - videti napomenu u actions.ts. Kad ne
   * postoji (standalone dugme, kartica dana/Lista), akcija vraća normalno i OVAJ efekat zatvara dijalog. */
  zatvoriHref?: string;
  onClose: () => void;
}) {
  const action = obrisiDogadjajAction.bind(null, id, zatvoriHref);
  const [stanje, formAction, uToku] = useActionState(action, POCETNO_STANJE);

  useEffect(() => {
    if (stanje.obrisano) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stanje.obrisano]);

  return (
    <Modal naslov="Obriši događaj" onClose={onClose}>
      <form action={formAction} style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        <span style={{ fontSize: "1rem", lineHeight: 1.5, color: "var(--color-text-muted)" }}>
          Događaj &quot;{naslov}&quot; biće trajno obrisan.
        </span>
        {stanje.greska && (
          <span style={{ fontSize: "0.875rem", color: "var(--color-alert-danger-text)" }}>{stanje.greska}</span>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          <Button type="submit" varijanta="opasno" disabled={uToku}>
            {uToku ? "Brišem..." : "Obriši"}
          </Button>
          <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={onClose}>
            Odustani
          </Button>
        </div>
      </form>
    </Modal>
  );
}
