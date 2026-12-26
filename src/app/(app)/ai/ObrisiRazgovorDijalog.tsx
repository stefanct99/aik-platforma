// AI knjigovođa, Korak 3 od 3 - potvrda trajnog brisanja razgovora (zadatak tačka 4), isti obrazac kao
// StornoDialog (fakture/StornoDialog.tsx): useActionState + Modal + Button "opasno".
"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { obrisiRazgovorAction, type ObrisiRazgovorStanje } from "./actions";

const POCETNO_STANJE: ObrisiRazgovorStanje = { greska: null, obrisano: false };

export function ObrisiRazgovorDijalog({
  razgovorId,
  naslov,
  onClose,
  onObrisano,
}: {
  razgovorId: string;
  naslov: string;
  onClose: () => void;
  onObrisano: () => void;
}) {
  const action = obrisiRazgovorAction.bind(null, razgovorId);
  const [stanje, formAction, uToku] = useActionState(action, POCETNO_STANJE);

  useEffect(() => {
    if (stanje.obrisano) {
      onObrisano();
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stanje.obrisano]);

  return (
    <Modal naslov={`Obrisati razgovor "${naslov}"?`} onClose={onClose}>
      <form action={formAction} style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        <span style={{ fontSize: "1rem", lineHeight: 1.5, color: "var(--color-text-muted)" }}>
          Razgovor i sve poruke u njemu se trajno brišu. Ovo ne može da se vrati.
        </span>
        {stanje.greska && (
          <span style={{ fontSize: "0.875rem", color: "var(--color-alert-danger-text)" }}>{stanje.greska}</span>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          <Button type="submit" varijanta="opasno" disabled={uToku}>
            {uToku ? "Brišem..." : "Obriši razgovor"}
          </Button>
          <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={onClose}>
            Odustani
          </Button>
        </div>
      </form>
    </Modal>
  );
}
